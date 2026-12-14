import {
  getComponentCatalogEntry,
  getLm35ElectricalPins,
  getRgbPinByRole,
} from "../components/catalog";
import {
  analyzeConnectivity,
  getComponentPinsEntries,
  getNetForEndpoint,
  getNetForNode,
  getNetForPin,
  getNetForTerminal,
  traceThroughResistors,
  type ConnectivityGraph,
  type NetInfo,
  type PowerIdentity,
  type ResistorTracePath,
} from "../connectivity/analyze";
import type {
  BoardNode,
  BoardProfile,
  CheckIssue,
  CheckReport,
  CircuitDocument,
  ComponentId,
  ComponentInstance,
  CourseId,
  LedComponent,
  NodeId,
  RgbLedComponent,
  RgbPinRole,
  RuleSeverity,
  ServoComponent,
  WireId,
} from "../types";
import { formatOhms, RULE_CATALOG, supplyTypeLabel } from "./messages";

export interface CourseRuleContext {
  id: CourseId;
  title: string;
  requiresPwmPins?: boolean;
  expectedPins?: {
    ledPins?: string[];
    rgbPins?: { R: string; G: string; B: string };
    buttonPins?: string[];
    buzzerPins?: string[];
    photodiodeAnalogPins?: string[];
    lm35AnalogPins?: string[];
    potentiometerAnalogPins?: string[];
    servoPins?: string[];
  };
}

export interface AnalyzeAndCheckResult {
  graph: ConnectivityGraph;
  report: CheckReport;
}

type GpioIdentity = Extract<PowerIdentity, { kind: "gpio" }>;
type ExtPosIdentity = Extract<PowerIdentity, { kind: "ext-pos" }>;
type ExtNegIdentity = Extract<PowerIdentity, { kind: "ext-neg" }>;

const PIN_LABELS: Readonly<Record<string, string>> = {
  anode: "长脚（+）",
  cathode: "短脚（-）",
  a: "A 脚",
  b: "B 脚",
  a1: "A1 脚",
  a2: "A2 脚",
  b1: "B1 脚",
  b2: "B2 脚",
  p1: "第 1 脚",
  p2: "第 2 脚",
  p3: "第 3 脚",
  p4: "第 4 脚",
  pos: "标 + 脚",
  neg: "负极脚",
  left: "左脚",
  mid: "中间脚",
  right: "右脚",
  wiper: "中间滑动脚",
  vcc: "红线（电源 +）",
  gnd: "棕/黑线（地）",
  signal: "黄/橙线（信号）",
};

function compDisplayName(comp: ComponentInstance): string {
  const base = getComponentCatalogEntry(comp.type).name;
  return comp.label ? `${base}「${comp.label}」` : base;
}

function hasKind(
  identities: readonly PowerIdentity[],
  kind: PowerIdentity["kind"],
): boolean {
  return identities.some((id) => id.kind === kind);
}

function getGpios(identities: readonly PowerIdentity[]): GpioIdentity[] {
  return identities.filter((id): id is GpioIdentity => id.kind === "gpio");
}

function getDigitalGpios(identities: readonly PowerIdentity[]): GpioIdentity[] {
  return identities.filter(
    (id): id is GpioIdentity => id.kind === "gpio" && id.digital,
  );
}

function getAnalogGpios(identities: readonly PowerIdentity[]): GpioIdentity[] {
  return identities.filter(
    (id): id is GpioIdentity => id.kind === "gpio" && id.analog,
  );
}

function getExtPos(identities: readonly PowerIdentity[]): ExtPosIdentity[] {
  return identities.filter((id): id is ExtPosIdentity => id.kind === "ext-pos");
}

function getExtNeg(identities: readonly PowerIdentity[]): ExtNegIdentity[] {
  return identities.filter((id): id is ExtNegIdentity => id.kind === "ext-neg");
}

function isPowerRail(id: PowerIdentity): boolean {
  return (
    id.kind === "board-5v" ||
    id.kind === "board-3v3" ||
    id.kind === "board-vin" ||
    id.kind === "ext-pos"
  );
}

function isGroundRail(id: PowerIdentity): boolean {
  return id.kind === "board-gnd" || id.kind === "ext-neg";
}

function isHighSourceForLed(id: PowerIdentity): boolean {
  return (
    id.kind === "gpio" ||
    id.kind === "board-5v" ||
    id.kind === "board-3v3" ||
    id.kind === "ext-pos"
  );
}

function pinShortLabel(gpio: GpioIdentity): string {
  return gpio.pinNumber ?? gpio.silkscreen;
}

function pinMatchesExpected(gpio: GpioIdentity, expected: string): boolean {
  const norm = expected.toUpperCase().replace(/^D/, "");
  const gNum = (gpio.pinNumber ?? gpio.silkscreen)
    .toUpperCase()
    .replace(/^D/, "");
  return gNum === norm || gpio.silkscreen.toUpperCase() === expected.toUpperCase();
}

function findBestPath(
  paths: readonly ResistorTracePath[],
  predicate: (id: PowerIdentity) => boolean,
): ResistorTracePath | undefined {
  let best: ResistorTracePath | undefined;
  for (const path of paths) {
    if (!path.identities.some(predicate)) continue;
    if (
      !best ||
      path.resistorIds.length < best.resistorIds.length ||
      (path.resistorIds.length === best.resistorIds.length &&
        path.totalOhms < best.totalOhms)
    ) {
      best = path;
    }
  }
  return best;
}

function findBestResistorPath(
  paths: readonly ResistorTracePath[],
  predicate: (id: PowerIdentity) => boolean,
): ResistorTracePath | undefined {
  let best: ResistorTracePath | undefined;
  for (const path of paths) {
    if (path.resistorIds.length === 0) continue;
    if (!path.identities.some(predicate)) continue;
    if (
      !best ||
      path.resistorIds.length < best.resistorIds.length ||
      (path.resistorIds.length === best.resistorIds.length &&
        path.totalOhms < best.totalOhms)
    ) {
      best = path;
    }
  }
  return best;
}

function collectNodesForComp(comp: ComponentInstance): NodeId[] {
  return getComponentPinsEntries(comp)
    .map(([, att]) => att.nodeId)
    .filter((id): id is NodeId => id !== null);
}

interface IssueCollector {
  issues: CheckIssue[];
  add: (
    ruleId: string,
    message: string,
    targets?: {
      severity?: RuleSeverity;
      suggestion?: string;
      componentIds?: ComponentId[];
      wireIds?: WireId[];
      nodeIds?: NodeId[];
    },
  ) => void;
}

function createCollector(): IssueCollector {
  const issues: CheckIssue[] = [];
  let seq = 1;
  return {
    issues,
    add(ruleId, message, targets) {
      const tpl = RULE_CATALOG[ruleId];
      const severity = targets?.severity ?? tpl?.severity ?? "info";
      const suggestion = targets?.suggestion ?? tpl?.suggestion;
      issues.push({
        id: `${ruleId}-${seq++}`,
        ruleId,
        severity,
        message,
        ...(suggestion ? { suggestion } : {}),
        targetComponentIds: Array.from(new Set(targets?.componentIds ?? [])),
        targetWireIds: Array.from(new Set(targets?.wireIds ?? [])),
        targetNodeIds: Array.from(new Set(targets?.nodeIds ?? [])),
      });
    },
  };
}

function checkGenericRules(
  board: BoardProfile,
  circuit: CircuitDocument,
  graph: ConnectivityGraph,
  nodeMap: ReadonlyMap<NodeId, BoardNode>,
  collector: IssueCollector,
): void {
  const servoVccNetIds = new Set<string>();
  const servoWithConnectedVcc = new Set<ComponentId>();
  for (const comp of circuit.components) {
    if (comp.type === "servo") {
      const vccNet = getNetForTerminal(graph, comp.id, "vcc");
      if (vccNet) {
        servoVccNetIds.add(vccNet.id);
        if (vccNet.wireIds.length > 0) {
          servoWithConnectedVcc.add(comp.id);
        }
      }
    }
  }

  // G01: floating pins or wire endpoints
  for (const comp of circuit.components) {
    for (const [pinKey, att] of getComponentPinsEntries(comp)) {
      if (att.nodeId === null) {
        const pinLabel = PIN_LABELS[pinKey] ?? pinKey;
        collector.add(
          "G01",
          `${compDisplayName(comp)}的${pinLabel}还没有插进孔里。`,
          { componentIds: [comp.id] },
        );
      }
    }
  }

  for (const wire of circuit.wires) {
    if (wire.from.kind === "floating" || wire.to.kind === "floating") {
      collector.add("G01", "这根导线还有一端悬空，没有插进孔里。", {
        wireIds: [wire.id],
      });
    }
  }

  // G02: component two pins in same breadboard half-row (skip 4-pin button, handled by B01)
  for (const comp of circuit.components) {
    if (
      comp.type === "button" ||
      comp.type === "servo" ||
      comp.type === "power-supply"
    ) {
      continue;
    }
    const seenRails = new Map<string, { pinKey: string; nodeId: NodeId }>();
    let reported = false;
    for (const [pinKey, att] of getComponentPinsEntries(comp)) {
      if (att.nodeId === null) continue;
      const bNode = nodeMap.get(att.nodeId);
      if (!bNode || bNode.kind !== "breadboard-hole") continue;
      const existing = seenRails.get(bNode.railGroupId);
      if (existing && !reported) {
        reported = true;
        collector.add(
          "G02",
          `${compDisplayName(comp)}的两只脚插在同一排相通的孔里，被面包板内部直接短接，元件不起作用。请把其中一脚换到另一排。`,
          {
            componentIds: [comp.id],
            nodeIds: [existing.nodeId, att.nodeId],
          },
        );
      } else {
        seenRails.set(bNode.railGroupId, { pinKey, nodeId: att.nodeId });
      }
    }
  }

  // G03: redundant wire
  for (const wId of graph.redundantWireIds) {
    const wire = circuit.wires.find((w) => w.id === wId);
    const nodeIds: NodeId[] = [];
    if (wire?.from.kind === "board-node") nodeIds.push(wire.from.nodeId);
    if (wire?.to.kind === "board-node") nodeIds.push(wire.to.nodeId);
    collector.add("G03", "这根导线两端原本就已经相通，可以去掉。", {
      wireIds: [wId],
      nodeIds,
    });
  }

  // G04: power-to-ground direct short & 5V-to-3.3V short
  for (const net of graph.nets.values()) {
    const powers = net.identities.filter(isPowerRail);
    const grounds = net.identities.filter(isGroundRail);
    if (powers.length > 0 && grounds.length > 0) {
      collector.add(
        "G04",
        "电源（5V/外接电源+）和 GND 被直接连在一起了（短路）。请先断电，检查这几根线。",
        {
          wireIds: net.wireIds,
          nodeIds: net.nodeIds,
          componentIds: net.componentPins.map((p) => p.componentId),
        },
      );
    } else if (
      hasKind(net.identities, "board-5v") &&
      hasKind(net.identities, "board-3v3")
    ) {
      collector.add(
        "G04",
        "5V 和 3.3V 电源被直接连在一起（电源冲突），请断开连接。",
        { wireIds: net.wireIds, nodeIds: net.nodeIds },
      );
    }

    // G05: two different GPIO pins shorted together directly
    const gpios = getGpios(net.identities);
    if (gpios.length >= 2) {
      const names = gpios.map((g) => g.silkscreen).join(" 和 ");
      collector.add(
        "G05",
        `控制引脚 ${names} 被直接连在一起，如果一个输出高、一个输出低会产生冲突。`,
        { wireIds: net.wireIds, nodeIds: net.nodeIds },
      );
    }
  }

  // G06: circuit has connected external components, but nothing connects to board GND
  let hasAnyConnectedComponent = false;
  let anyBoardGndUsed = false;

  for (const comp of circuit.components) {
    if (comp.type === "servo" || comp.type === "power-supply") {
      for (const pinKey of Object.keys(comp.terminals)) {
        const net = getNetForTerminal(graph, comp.id, pinKey);
        if (net && net.wireIds.length > 0) {
          hasAnyConnectedComponent = true;
          if (hasKind(net.identities, "board-gnd")) {
            anyBoardGndUsed = true;
          }
        }
      }
      continue;
    }
    for (const [pinKey, att] of getComponentPinsEntries(comp)) {
      if (att.nodeId !== null) {
        hasAnyConnectedComponent = true;
        const net = getNetForPin(graph, comp.id, pinKey);
        if (net && hasKind(net.identities, "board-gnd")) {
          anyBoardGndUsed = true;
        }
      }
    }
  }

  for (const wire of circuit.wires) {
    const netFrom = getNetForEndpoint(graph, wire.from);
    const netTo = getNetForEndpoint(graph, wire.to);
    if (
      (netFrom && hasKind(netFrom.identities, "board-gnd")) ||
      (netTo && hasKind(netTo.identities, "board-gnd"))
    ) {
      anyBoardGndUsed = true;
    }
  }

  const hasServoOrPsuOnly =
    circuit.components.length > 0 &&
    circuit.components.every(
      (c) => c.type === "servo" || c.type === "power-supply",
    );

  if (hasAnyConnectedComponent && !anyBoardGndUsed && !hasServoOrPsuOnly) {
    collector.add(
      "G06",
      "电路没有接到 GND。请把地线接到扩展板的 GND 排针上。",
      {
        componentIds: circuit.components.map((c) => c.id),
      },
    );
  }

  // G07: board logic-voltage mismatch (VIN/3.3V warning on 5V board; 5V-to-GPIO error on 3.3V board)
  for (const net of graph.nets.values()) {
    const hasActivity =
      net.wireIds.length > 0 ||
      net.componentPins.length > 0 ||
      net.terminalRefs.length > 0;
    if (!hasActivity) continue;

    if (board.logicVoltage === 5) {
      const hasVin = hasKind(net.identities, "board-vin");
      const has3v3 = hasKind(net.identities, "board-3v3");
      const isServoVin = hasVin && servoVccNetIds.has(net.id);
      if ((hasVin && !isServoVin) || has3v3) {
        const railName = hasVin && has3v3 ? "VIN 和 3.3V" : hasVin ? "VIN" : "3.3V";
        collector.add(
          "G07",
          `这里接到了 ${railName}，课程在 UNO 上使用的是 5V 和 GND，请确认是否有意这样做。`,
          {
            wireIds: net.wireIds,
            nodeIds: net.nodeIds,
            componentIds: net.componentPins.map((p) => p.componentId),
          },
        );
      }
    } else if (board.logicVoltage === 3.3) {
      const has5vSource =
        hasKind(net.identities, "board-5v") ||
        getExtPos(net.identities).some((e) => e.supplyType === "regulated-5v");
      const gpios = getGpios(net.identities);
      if (has5vSource && gpios.length > 0) {
        const names = gpios.map((g) => g.silkscreen).join("、");
        collector.add(
          "G07",
          `当前开发板逻辑电平为 3.3V，5V 电源不能直接接入控制引脚 ${names}，存在烧毁芯片风险。`,
          {
            severity: "error",
            suggestion: "请改接 3.3V 电源，或使用电平转换模块后再接入 3.3V 引脚。",
            wireIds: net.wireIds,
            nodeIds: net.nodeIds,
          },
        );
      }
    }
  }

  // G08: occupancy overflow on single-connection nodes / terminals
  for (const [nId, occupants] of graph.nodeOccupancy.entries()) {
    const bNode = nodeMap.get(nId);
    if (!bNode) continue;
    if (occupants.length > bNode.maxConnections) {
      const compIds = occupants
        .filter((o): o is Extract<typeof o, { kind: "component-pin" }> => o.kind === "component-pin")
        .map((o) => o.componentId);
      const wireIds = occupants
        .filter((o): o is Extract<typeof o, { kind: "wire" }> => o.kind === "wire")
        .map((o) => o.wireId);
      collector.add(
        "G08",
        `${bNode.displayName} 里同时插了 ${occupants.length} 个对象（每个孔只能插 1 个）。`,
        { nodeIds: [nId], componentIds: compIds, wireIds },
      );
    }
  }

  for (const term of graph.terminalOccupancy.values()) {
    if (term.occupants.length > term.maxConnections) {
      const wireIds = term.occupants
        .filter((o): o is Extract<typeof o, { kind: "wire" }> => o.kind === "wire")
        .map((o) => o.wireId);
      collector.add(
        "G08",
        `接线端 ${term.pinKey} 超过允许接入数量（最多 ${term.maxConnections} 根）。`,
        { componentIds: [term.componentId], wireIds },
      );
    }
  }

  // G09: wire color convention (info only, skip servo signal/gnd matching wires & neutral intermediate wires)
  for (const wire of circuit.wires) {
    if (wire.from.kind === "floating" || wire.to.kind === "floating") continue;
    const net = getNetForEndpoint(graph, wire.from);
    if (!net) continue;
    const hasPower = net.identities.some(isPowerRail);
    const hasGnd = net.identities.some(isGroundRail);
    const gpios = getGpios(net.identities);
    if (hasPower && hasGnd) continue; // short circuit already reported

    const touchesServoSignal =
      (wire.from.kind === "terminal" && wire.from.pinKey === "signal") ||
      (wire.to.kind === "terminal" && wire.to.pinKey === "signal");
    const touchesServoGnd =
      (wire.from.kind === "terminal" && wire.from.pinKey === "gnd") ||
      (wire.to.kind === "terminal" && wire.to.pinKey === "gnd");

    if (hasGnd && !hasPower && gpios.length === 0) {
      const acceptable =
        wire.color === "black" || (touchesServoGnd && wire.color === "brown");
      if (!acceptable) {
        collector.add(
          "G09",
          "这根地线不是黑色。能用，但按课程颜色约定用黑色更容易检查。",
          { wireIds: [wire.id] },
        );
      }
    } else if (hasPower && !hasGnd && gpios.length === 0) {
      if (wire.color !== "red") {
        collector.add(
          "G09",
          "这根电源线不是红色。能用，但按课程颜色约定用红色更容易检查。",
          { wireIds: [wire.id] },
        );
      }
    } else if (!hasPower && !hasGnd && gpios.length === 1) {
      const g = gpios[0]!;
      if (g.analog && !touchesServoSignal) {
        if (wire.color !== "blue" && wire.color !== "white") {
          collector.add(
            "G09",
            `这根模拟口 ${g.silkscreen} 连线不是蓝色。按课程颜色约定用蓝色更容易区分模拟信号。`,
            { wireIds: [wire.id] },
          );
        }
      } else if (g.digital && !touchesServoSignal) {
        if (
          wire.color !== "green" &&
          wire.color !== "yellow" &&
          wire.color !== "white" &&
          wire.color !== "orange"
        ) {
          collector.add(
            "G09",
            `这根数字口 ${g.silkscreen} 连线不是绿色。按课程颜色约定数字口推荐用绿色。`,
            { wireIds: [wire.id] },
          );
        }
      }
    }
  }

  // U01: USB serial pins D0 / D1 occupied
  for (const net of graph.nets.values()) {
    const hasActivity =
      net.wireIds.length > 0 || net.componentPins.length > 0;
    if (!hasActivity) continue;
    const serialGpios = getGpios(net.identities).filter((g) => g.usbSerial);
    if (serialGpios.length > 0) {
      const names = serialGpios.map((g) => g.silkscreen).join("、");
      collector.add(
        "U01",
        `电路接到了 ${names}。数字脚 0（RX）和 1（TX）用于 USB 通信，插线可能影响 Mind+ 程序上传。`,
        {
          wireIds: net.wireIds,
          nodeIds: net.nodeIds,
          componentIds: net.componentPins.map((p) => p.componentId),
        },
      );
    }
  }

  void servoWithConnectedVcc;
}

interface LedResistorUsage {
  resistorId: ComponentId;
  consumerId: ComponentId;
  consumerLabel: string;
}

function checkLedAndRgbRules(
  circuit: CircuitDocument,
  graph: ConnectivityGraph,
  course: CourseRuleContext | undefined,
  collector: IssueCollector,
): void {
  const resistorUsages: LedResistorUsage[] = [];

  for (const comp of circuit.components) {
    if (comp.type === "led") {
      checkSingleLed(comp, graph, course, collector, resistorUsages);
    } else if (comp.type === "rgb-led") {
      checkRgbLed(comp, graph, course, collector, resistorUsages);
    }
  }

  // L07: multiple LEDs / RGB channels sharing one resistor
  const byResistor = new Map<ComponentId, LedResistorUsage[]>();
  for (const usage of resistorUsages) {
    const list = byResistor.get(usage.resistorId);
    if (list) list.push(usage);
    else byResistor.set(usage.resistorId, [usage]);
  }
  for (const [resId, usages] of byResistor.entries()) {
    if (usages.length >= 2) {
      const uniqueConsumers = Array.from(
        new Set(usages.map((u) => u.consumerId)),
      );
      collector.add(
        "L07",
        `有 ${usages.length} 路发光二极管共用了同一只限流电阻，多灯同时点亮时亮度会明显变暗或不均。`,
        { componentIds: [resId, ...uniqueConsumers] },
      );
    }
  }
}

function checkSingleLed(
  comp: LedComponent,
  graph: ConnectivityGraph,
  course: CourseRuleContext | undefined,
  collector: IssueCollector,
  resistorUsages: LedResistorUsage[],
): void {
  if (comp.pins.anode.nodeId === null || comp.pins.cathode.nodeId === null) {
    return;
  }
  const anodeNet = getNetForPin(graph, comp.id, "anode");
  const cathodeNet = getNetForPin(graph, comp.id, "cathode");
  if (!anodeNet || !cathodeNet || anodeNet.id === cathodeNet.id) {
    return;
  }

  const anodePaths = traceThroughResistors(graph, anodeNet.id);
  const cathodePaths = traceThroughResistors(graph, cathodeNet.id);

  const anodeHigh = findBestPath(anodePaths, isHighSourceForLed);
  const anodeGnd = findBestPath(anodePaths, isGroundRail);
  const cathodeHigh = findBestPath(cathodePaths, isHighSourceForLed);
  const cathodeGnd = findBestPath(cathodePaths, isGroundRail);

  const compNodes = collectNodesForComp(comp);

  // Reversed polarity: anode reaches GND & cathode reaches high potential
  const isNormal = Boolean(anodeHigh && cathodeGnd);
  const isReversed = !isNormal && Boolean(anodeGnd && cathodeHigh);

  if (isReversed) {
    collector.add(
      "L04",
      `${compDisplayName(comp)}接反了，接反就不亮。长脚（+）应经 220Ω 接数字脚，短脚（-）接 GND。`,
      { componentIds: [comp.id], nodeIds: compNodes },
    );
    return;
  }

  if (!isNormal) {
    // Only emit unjudgeable info when both ends are plugged in and neither reaches GND/high properly
    // If anode reaches high and cathode has nothing (e.g. TC05 missing GND), G06 covers missing GND cleanly
    if (!anodeHigh && !cathodeHigh && !anodeGnd && !cathodeGnd) {
      collector.add(
        "L08",
        `无法判断${compDisplayName(comp)}方向，请检查两端是否已分别接到控制脚与 GND。`,
        { componentIds: [comp.id], nodeIds: compNodes },
      );
    }
    return;
  }

  // Normal orientation: check combined series resistance (valid on anode side, cathode side, or both!)
  const totalOhms = anodeHigh!.totalOhms + cathodeGnd!.totalOhms;
  const usedResistors = [
    ...anodeHigh!.resistorIds,
    ...cathodeGnd!.resistorIds,
  ];

  if (totalOhms === 0) {
    collector.add(
      "L01",
      `${compDisplayName(comp)}没有串联限流电阻，电流过大可能烧坏 LED。课程用 220Ω。`,
      { componentIds: [comp.id], nodeIds: compNodes },
    );
  } else if (totalOhms < 100) {
    collector.add(
      "L02",
      `${compDisplayName(comp)}串联的限流电阻太小（${formatOhms(totalOhms)}，小于 100Ω）。官方教程说明 LED 限流电阻不能小于 100Ω，课程用 220Ω。`,
      { componentIds: [comp.id, ...usedResistors], nodeIds: compNodes },
    );
  } else if (totalOhms !== 220) {
    collector.add(
      "L03",
      `${compDisplayName(comp)}这里串联了 ${formatOhms(totalOhms)} 电阻，课程里 LED 用 220Ω。电阻偏大时 LED 会偏暗。`,
      { componentIds: [comp.id, ...usedResistors], nodeIds: compNodes },
    );
  }

  for (const rId of usedResistors) {
    resistorUsages.push({
      resistorId: rId,
      consumerId: comp.id,
      consumerLabel: compDisplayName(comp),
    });
  }

  // L05: LED wired directly across 5V and GND without GPIO
  const highGpios = getDigitalGpios(anodeHigh!.identities);
  const highHasPowerRail = anodeHigh!.identities.some(isPowerRail);
  if (highHasPowerRail && highGpios.length === 0 && totalOhms >= 100) {
    collector.add(
      "L05",
      `${compDisplayName(comp)}直接接在 5V 和 GND 之间，会一直亮，不能由程序控制。课程里 LED 由数字脚控制。`,
      { componentIds: [comp.id], nodeIds: compNodes },
    );
  }

  // Course pin & PWM checks
  if (highGpios.length > 0 && course) {
    const primaryGpio = highGpios[0]!;
    if (course.requiresPwmPins && !primaryGpio.pwm) {
      collector.add(
        "U02",
        `${compDisplayName(comp)}接在数字脚 ${pinShortLabel(primaryGpio)}，它不是带 ~ 标记的 PWM 脚，呼吸灯/调光无法正常生效。`,
        { componentIds: [comp.id], nodeIds: compNodes },
      );
    }
    const expected = course.expectedPins?.ledPins;
    if (
      expected &&
      expected.length > 0 &&
      !highGpios.some((g) => expected.some((ep) => pinMatchesExpected(g, ep)))
    ) {
      collector.add(
        "L06",
        `${compDisplayName(comp)}接在数字脚 ${pinShortLabel(primaryGpio)}，本实验课程用的是脚 ${expected.join(" / ")}。`,
        { componentIds: [comp.id], nodeIds: compNodes },
      );
    }
  }
}

function checkRgbLed(
  comp: RgbLedComponent,
  graph: ConnectivityGraph,
  course: CourseRuleContext | undefined,
  collector: IssueCollector,
  resistorUsages: LedResistorUsage[],
): void {
  const gndPin = getRgbPinByRole(comp, "GND");
  const compNodes = collectNodesForComp(comp);

  if (gndPin && gndPin.attachment.nodeId !== null) {
    const gndNet = getNetForPin(graph, comp.id, gndPin.pinKey);
    if (gndNet) {
      const onPowerOrGpio =
        gndNet.identities.some(isPowerRail) ||
        getGpios(gndNet.identities).length > 0;
      const onGnd = gndNet.identities.some(isGroundRail);
      if (onPowerOrGpio) {
        collector.add(
          "R03",
          "RGB 公共脚接到了 5V 或数字脚。第 6 周课程用的是共阴 RGB，公共脚应接 GND。若手上是共阳 RGB，需要换元件或另行处理。",
          { componentIds: [comp.id], nodeIds: [gndPin.attachment.nodeId] },
        );
      } else if (!onGnd) {
        collector.add("R01", "RGB 的公共脚（共阴）应接 GND。", {
          componentIds: [comp.id],
          nodeIds: [gndPin.attachment.nodeId],
        });
      }
    }
  }

  const channels: readonly Exclude<RgbPinRole, "GND">[] = ["R", "G", "B"];
  for (const ch of channels) {
    const resolved = getRgbPinByRole(comp, ch);
    if (!resolved || resolved.attachment.nodeId === null) continue;
    const chNet = getNetForPin(graph, comp.id, resolved.pinKey);
    if (!chNet) continue;

    const paths = traceThroughResistors(graph, chNet.id);
    const highPath = findBestPath(paths, isHighSourceForLed);
    if (!highPath) continue;

    if (highPath.totalOhms === 0 || highPath.totalOhms < 100) {
      collector.add(
        "R02",
        highPath.totalOhms === 0
          ? `RGB 的 ${ch} 脚没有串联 220Ω 限流电阻。`
          : `RGB 的 ${ch} 脚限流电阻过小（${formatOhms(highPath.totalOhms)}），不能小于 100Ω。`,
        {
          componentIds: [comp.id, ...highPath.resistorIds],
          nodeIds: [resolved.attachment.nodeId],
        },
      );
    }

    for (const rId of highPath.resistorIds) {
      resistorUsages.push({
        resistorId: rId,
        consumerId: comp.id,
        consumerLabel: `RGB ${ch}`,
      });
    }

    const gpios = getDigitalGpios(highPath.identities);
    if (gpios.length > 0 && course) {
      const g = gpios[0]!;
      if (course.requiresPwmPins && !g.pwm) {
        collector.add(
          "U02",
          `RGB 的 ${ch} 脚接在数字脚 ${pinShortLabel(g)}，不是带 ~ 标记的 PWM 脚，混色渐变效果受限。`,
          { componentIds: [comp.id], nodeIds: compNodes },
        );
      }
      const expectedPin = course.expectedPins?.rgbPins?.[ch];
      if (expectedPin && !pinMatchesExpected(g, expectedPin)) {
        collector.add(
          "R04",
          `RGB 的 ${ch} 脚接在数字脚 ${pinShortLabel(g)}，第 6 周课程用脚 ${expectedPin}。`,
          { componentIds: [comp.id], nodeIds: [resolved.attachment.nodeId] },
        );
      }
    }
  }
}

function checkButtonRules(
  circuit: CircuitDocument,
  graph: ConnectivityGraph,
  nodeMap: ReadonlyMap<NodeId, BoardNode>,
  course: CourseRuleContext | undefined,
  collector: IssueCollector,
): void {
  for (const sw of graph.buttonSwitches) {
    const comp = circuit.components.find((c) => c.id === sw.componentId);
    if (!comp || comp.type !== "button") continue;
    const compNodes = collectNodesForComp(comp);
    if (compNodes.length === 0) continue;

    // B01: same half-row short OR all 4 pins on same side of trench without straddling
    const bbPositions = compNodes
      .map((id) => nodeMap.get(id)?.breadboardPos)
      .filter((p): p is NonNullable<typeof p> => p !== undefined);
    const allSameHalf =
      bbPositions.length === 4 &&
      bbPositions.every((p) => p.half === bbPositions[0]!.half);

    if (sw.sameHalfRowShort || allSameHalf) {
      collector.add(
        "B01",
        "按钮方向不对：它应该横跨面包板中间的凹槽，否则按下前后状态不变或被短接。",
        { componentIds: [comp.id], nodeIds: compNodes },
      );
      continue;
    }

    if (!sw.netA || !sw.netB) continue;
    const netA = graph.nets.get(sw.netA);
    const netB = graph.nets.get(sw.netB);
    if (!netA || !netB) continue;

    // B03: pressing button shorts power directly to ground
    const aHasPower = netA.identities.some(isPowerRail);
    const bHasPower = netB.identities.some(isPowerRail);
    const aHasGnd = netA.identities.some(isGroundRail);
    const bHasGnd = netB.identities.some(isGroundRail);

    if ((aHasPower && bHasGnd) || (bHasPower && aHasGnd)) {
      collector.add(
        "B03",
        "按下按钮时 5V 会直接接到 GND（短路）。请检查按钮两侧和下拉电阻。",
        { componentIds: [comp.id], nodeIds: compNodes },
      );
      continue;
    }

    // B02 / B04: power on one side, GPIO on the other -> check pull-down resistor to GND
    let gpioSide: NetInfo | null = null;
    if (aHasPower && getDigitalGpios(netB.identities).length > 0) {
      gpioSide = netB;
    } else if (bHasPower && getDigitalGpios(netA.identities).length > 0) {
      gpioSide = netA;
    }

    if (gpioSide) {
      const gpios = getDigitalGpios(gpioSide.identities);
      const gpioName = gpios[0] ? pinShortLabel(gpios[0]) : "输入脚";
      const pullDownPaths = traceThroughResistors(graph, gpioSide.id);
      const pullDown = findBestResistorPath(pullDownPaths, isGroundRail);

      if (!pullDown) {
        collector.add(
          "B02",
          `按钮读取的数字脚 ${gpioName} 没有下拉电阻到 GND，没按时读数可能乱跳（第 5 周课程说的“乱触发”）。课程用 220Ω 下拉。`,
          { componentIds: [comp.id], nodeIds: compNodes },
        );
      } else if (pullDown.totalOhms !== 220) {
        collector.add(
          "B04",
          `按钮下拉电阻是 ${formatOhms(pullDown.totalOhms)}，第 5 周课程用 220Ω。`,
          {
            componentIds: [comp.id, ...pullDown.resistorIds],
            nodeIds: compNodes,
          },
        );
      }

      const expected = course?.expectedPins?.buttonPins;
      if (
        expected &&
        expected.length > 0 &&
        !gpios.some((g) => expected.some((ep) => pinMatchesExpected(g, ep)))
      ) {
        collector.add(
          "C01",
          `按钮接在数字脚 ${gpioName}，本实验课程用的是脚 ${expected.join(" / ")}。`,
          { componentIds: [comp.id], nodeIds: compNodes },
        );
      }
    }
  }
}

function checkBuzzerRules(
  circuit: CircuitDocument,
  graph: ConnectivityGraph,
  course: CourseRuleContext | undefined,
  collector: IssueCollector,
): void {
  for (const comp of circuit.components) {
    if (comp.type !== "buzzer") continue;
    if (comp.pins.pos.nodeId === null || comp.pins.neg.nodeId === null) continue;
    const posNet = getNetForPin(graph, comp.id, "pos");
    const negNet = getNetForPin(graph, comp.id, "neg");
    if (!posNet || !negNet || posNet.id === negNet.id) continue;

    const posPaths = traceThroughResistors(graph, posNet.id);
    const negPaths = traceThroughResistors(graph, negNet.id);

    const posDigital = findBestPath(
      posPaths,
      (id) => id.kind === "gpio" && id.digital,
    );
    const posGnd = findBestPath(posPaths, isGroundRail);
    const negDigital = findBestPath(
      negPaths,
      (id) => id.kind === "gpio" && id.digital,
    );
    const negGnd = findBestPath(negPaths, isGroundRail);

    const compNodes = collectNodesForComp(comp);

    if (posGnd && negDigital && !posDigital && !negGnd) {
      collector.add(
        "Z03",
        "蜂鸣器可能接反了：标 + 的脚应接数字脚（课程用 8），另一脚接 GND。",
        { componentIds: [comp.id], nodeIds: compNodes },
      );
      continue;
    }

    if (!posDigital) {
      collector.add("Z01", "蜂鸣器标 + 的脚应接数字脚（课程用 8）。", {
        componentIds: [comp.id],
        nodeIds: [comp.pins.pos.nodeId],
      });
    }
    if (!negGnd) {
      collector.add("Z02", "蜂鸣器另一脚应接 GND。", {
        componentIds: [comp.id],
        nodeIds: [comp.pins.neg.nodeId],
      });
    }

    if (posDigital && course?.expectedPins?.buzzerPins) {
      const gpios = getDigitalGpios(posDigital.identities);
      const expected = course.expectedPins.buzzerPins;
      if (
        gpios[0] &&
        !gpios.some((g) => expected.some((ep) => pinMatchesExpected(g, ep)))
      ) {
        collector.add(
          "C01",
          `蜂鸣器接在数字脚 ${pinShortLabel(gpios[0])}，本实验课程用的是脚 ${expected.join(" / ")}。`,
          { componentIds: [comp.id], nodeIds: compNodes },
        );
      }
    }
  }
}

function checkPhotodiodeRules(
  circuit: CircuitDocument,
  graph: ConnectivityGraph,
  course: CourseRuleContext | undefined,
  collector: IssueCollector,
): void {
  for (const comp of circuit.components) {
    if (comp.type !== "photodiode") continue;
    if (comp.pins.anode.nodeId === null || comp.pins.cathode.nodeId === null) {
      continue;
    }
    const anodeNet = getNetForPin(graph, comp.id, "anode");
    const cathodeNet = getNetForPin(graph, comp.id, "cathode");
    if (!anodeNet || !cathodeNet || anodeNet.id === cathodeNet.id) continue;

    const compNodes = collectNodesForComp(comp);
    const anodeAnalog = getAnalogGpios(anodeNet.identities);
    const cathodeAnalog = getAnalogGpios(cathodeNet.identities);
    const anodeOnGnd = anodeNet.identities.some(isGroundRail);
    const cathodeOnGnd = cathodeNet.identities.some(isGroundRail);

    const anodePaths = traceThroughResistors(graph, anodeNet.id);
    const cathodePaths = traceThroughResistors(graph, cathodeNet.id);
    const anodeResTo5v = findBestResistorPath(
      anodePaths,
      (id) => id.kind === "board-5v" || id.kind === "board-3v3",
    );
    const cathodeResTo5v = findBestResistorPath(
      cathodePaths,
      (id) => id.kind === "board-5v" || id.kind === "board-3v3",
    );

    const isReversed =
      anodeOnGnd && (cathodeAnalog.length > 0 || Boolean(cathodeResTo5v));

    if (isReversed) {
      collector.add(
        "P03",
        "光敏二极管接反了（长脚 +、短脚 - 与课程方向相反）。请对照课程图 9-1：长脚接 A0 分压点，短脚接 GND。",
        { componentIds: [comp.id], nodeIds: compNodes },
      );
    }

    const activeAnalog =
      anodeAnalog.length > 0 ? anodeAnalog : cathodeAnalog;
    if (activeAnalog.length === 0) {
      collector.add("P01", "光敏分压的中间点应接到模拟口 A0。", {
        componentIds: [comp.id],
        nodeIds: compNodes,
      });
    } else if (course?.expectedPins?.photodiodeAnalogPins) {
      const expected = course.expectedPins.photodiodeAnalogPins;
      if (
        !activeAnalog.some((g) =>
          expected.some((ep) => pinMatchesExpected(g, ep)),
        )
      ) {
        collector.add(
          "C01",
          `光敏分压点接在 ${activeAnalog[0]!.silkscreen}，本实验课程用的是 ${expected.join(" / ")}。`,
          { componentIds: [comp.id], nodeIds: compNodes },
        );
      }
    }

    const activeResTo5v = anodeResTo5v ?? cathodeResTo5v;
    const hasGnd = cathodeOnGnd || anodeOnGnd;
    if (!activeResTo5v || !hasGnd) {
      collector.add(
        "P04",
        "光敏分压电路缺少 5V（经电阻）或 GND。",
        { componentIds: [comp.id], nodeIds: compNodes },
      );
    } else if (activeResTo5v.totalOhms !== 10000) {
      collector.add(
        "P02",
        activeResTo5v.totalOhms === 220
          ? "这里用了 220Ω。第 7 周课程提醒：与光敏二极管相连的分压电阻是 10kΩ（棕黑橙金），不是 220Ω。"
          : `光敏分压电阻当前为 ${formatOhms(activeResTo5v.totalOhms)}，第 7 周课程推荐使用 10kΩ。`,
        {
          componentIds: [comp.id, ...activeResTo5v.resistorIds],
          nodeIds: compNodes,
        },
      );
    }
  }
}

function checkLm35Rules(
  circuit: CircuitDocument,
  graph: ConnectivityGraph,
  course: CourseRuleContext | undefined,
  collector: IssueCollector,
): void {
  for (const comp of circuit.components) {
    if (comp.type !== "lm35") continue;
    const resolved = getLm35ElectricalPins(comp);
    const compNodes = collectNodesForComp(comp);
    if (compNodes.length === 0) continue;

    const vccNet =
      resolved.vcc.nodeId !== null
        ? getNetForPin(graph, comp.id, resolved.vccKey)
        : undefined;
    const voutNet =
      resolved.vout.nodeId !== null
        ? getNetForPin(graph, comp.id, resolved.voutKey)
        : undefined;
    const gndNet =
      resolved.gnd.nodeId !== null
        ? getNetForPin(graph, comp.id, resolved.gndKey)
        : undefined;

    const vccOk = Boolean(vccNet && hasKind(vccNet.identities, "board-5v"));
    const gndOk = Boolean(gndNet && hasKind(gndNet.identities, "board-gnd"));

    if (
      (resolved.vcc.nodeId !== null && !vccOk) ||
      (resolved.gnd.nodeId !== null && !gndOk)
    ) {
      collector.add(
        "T01",
        "LM35 引脚不对。字样面朝自己时，从左到右应是 5V、A0、GND。5V 和 GND 接反可能发烫，通电前请再看一次。",
        { componentIds: [comp.id], nodeIds: compNodes },
      );
    }

    if (resolved.vout.nodeId !== null) {
      const analogs = voutNet ? getAnalogGpios(voutNet.identities) : [];
      if (analogs.length === 0) {
        collector.add("T02", "LM35 中间脚应接到模拟口 A0。", {
          componentIds: [comp.id],
          nodeIds: [resolved.vout.nodeId],
        });
      } else if (course?.expectedPins?.lm35AnalogPins) {
        const expected = course.expectedPins.lm35AnalogPins;
        if (
          !analogs.some((g) => expected.some((ep) => pinMatchesExpected(g, ep)))
        ) {
          collector.add(
            "C01",
            `LM35 中间脚接在 ${analogs[0]!.silkscreen}，第 8 周课程用的是 ${expected.join(" / ")}。`,
            { componentIds: [comp.id], nodeIds: [resolved.vout.nodeId] },
          );
        }
      }
    }
  }
}

function checkPotentiometerRules(
  circuit: CircuitDocument,
  graph: ConnectivityGraph,
  course: CourseRuleContext | undefined,
  collector: IssueCollector,
): void {
  for (const comp of circuit.components) {
    if (comp.type !== "potentiometer") continue;
    const compNodes = collectNodesForComp(comp);
    if (compNodes.length === 0) continue;

    const leftNet =
      comp.pins.left.nodeId !== null
        ? getNetForPin(graph, comp.id, "left")
        : undefined;
    const rightNet =
      comp.pins.right.nodeId !== null
        ? getNetForPin(graph, comp.id, "right")
        : undefined;
    const wiperNet =
      comp.pins.wiper.nodeId !== null
        ? getNetForPin(graph, comp.id, "wiper")
        : undefined;

    const is5v = (n?: NetInfo): boolean =>
      Boolean(
        n &&
          (hasKind(n.identities, "board-5v") ||
            getExtPos(n.identities).length > 0),
      );
    const isGnd = (n?: NetInfo): boolean =>
      Boolean(n && n.identities.some(isGroundRail));

    const outerOk =
      (is5v(leftNet) && isGnd(rightNet)) ||
      (isGnd(leftNet) && is5v(rightNet));

    // K03: UNO 5V & GND is explicitly valid for potentiometer — emit nothing when outerOk
    if (
      (comp.pins.left.nodeId !== null || comp.pins.right.nodeId !== null) &&
      !outerOk
    ) {
      collector.add("K01", "电位器两端应分别接 5V 和 GND。", {
        componentIds: [comp.id],
        nodeIds: compNodes,
      });
    }

    if (comp.pins.wiper.nodeId !== null) {
      const analogs = wiperNet ? getAnalogGpios(wiperNet.identities) : [];
      if (analogs.length === 0) {
        collector.add("K02", "电位器中间脚应接到模拟口 A0。", {
          componentIds: [comp.id],
          nodeIds: [comp.pins.wiper.nodeId],
        });
      } else if (course?.expectedPins?.potentiometerAnalogPins) {
        const expected = course.expectedPins.potentiometerAnalogPins;
        if (
          !analogs.some((g) => expected.some((ep) => pinMatchesExpected(g, ep)))
        ) {
          collector.add(
            "C01",
            `电位器中间脚接在 ${analogs[0]!.silkscreen}，第 9 周课程用的是 ${expected.join(" / ")}。`,
            { componentIds: [comp.id], nodeIds: [comp.pins.wiper.nodeId] },
          );
        }
      }
    }
  }
}

function checkServoAndPowerSupplyRules(
  circuit: CircuitDocument,
  graph: ConnectivityGraph,
  course: CourseRuleContext | undefined,
  collector: IssueCollector,
): void {
  const psuWithS07 = new Set<ComponentId>();
  const psuWithS06 = new Set<ComponentId>();

  // S07 & S06 at external power-supply level
  for (const comp of circuit.components) {
    if (comp.type !== "power-supply") continue;
    const posNet = getNetForTerminal(graph, comp.id, "pos");
    const negNet = getNetForTerminal(graph, comp.id, "neg");

    if (
      posNet &&
      (hasKind(posNet.identities, "board-5v") ||
        hasKind(posNet.identities, "board-vin"))
    ) {
      psuWithS07.add(comp.id);
      collector.add(
        "S07",
        "外接电源正极和板子的 5V 或 VIN 连在了一起。两路电源只应共地，绝不能把正极连在一起。",
        { componentIds: [comp.id], wireIds: posNet.wireIds },
      );
    }

    const negHasActivity = Boolean(negNet && negNet.wireIds.length > 0);
    const posHasActivity = Boolean(posNet && posNet.wireIds.length > 0);
    if (
      (negHasActivity || posHasActivity) &&
      negNet &&
      !hasKind(negNet.identities, "board-gnd")
    ) {
      psuWithS06.add(comp.id);
      collector.add(
        "S06",
        "外接电源和 UNO 没有共地。请把外接电源的负极（-）接到扩展板 GND。",
        { componentIds: [comp.id], wireIds: negNet.wireIds },
      );
    }
  }

  for (const comp of circuit.components) {
    if (comp.type !== "servo") continue;
    checkSingleServo(comp, graph, course, psuWithS07, psuWithS06, collector);
  }
}

function checkSingleServo(
  comp: ServoComponent,
  graph: ConnectivityGraph,
  course: CourseRuleContext | undefined,
  psuWithS07: ReadonlySet<ComponentId>,
  _psuWithS06: ReadonlySet<ComponentId>,
  collector: IssueCollector,
): void {
  const vccNet = getNetForTerminal(graph, comp.id, "vcc");
  const gndNet = getNetForTerminal(graph, comp.id, "gnd");
  const sigNet = getNetForTerminal(graph, comp.id, "signal");

  const vccWired = Boolean(vccNet && vccNet.wireIds.length > 0);
  const gndWired = Boolean(gndNet && gndNet.wireIds.length > 0);
  const sigWired = Boolean(sigNet && sigNet.wireIds.length > 0);

  const vccIds = vccNet?.identities ?? [];
  const gndIds = gndNet?.identities ?? [];
  const sigIds = sigNet?.identities ?? [];

  const vccOnBoard5v = hasKind(vccIds, "board-5v");
  const vccOnVin = hasKind(vccIds, "board-vin");
  const vccOnGpio = getGpios(vccIds).length > 0;
  const vccOnGnd = vccIds.some(isGroundRail);
  const vccExtPos = getExtPos(vccIds);

  const gndOnBoardGnd = hasKind(gndIds, "board-gnd");
  const gndExtNeg = getExtNeg(gndIds);
  const gndOnPower = gndIds.some(isPowerRail);

  const sigDigitalGpios = getDigitalGpios(sigIds);
  const sigOnPowerOrGnd =
    sigIds.some(isPowerRail) || sigIds.some(isGroundRail);

  let hasPowerError = false;

  // S10: obvious wire-order swap (e.g. signal on power/gnd while vcc on GPIO, or vcc/gnd swapped)
  if ((sigOnPowerOrGnd && vccOnGpio) || (vccOnGnd && gndOnPower)) {
    hasPowerError = true;
    collector.add(
      "S10",
      "舵机三根线顺序接错了：红 = 外接稳压约 5V 正极，棕/黑 = 地，黄/橙 = 数字信号脚。若实物线色不同，请看舵机标注。",
      {
        componentIds: [comp.id],
        wireIds: [
          ...(vccNet?.wireIds ?? []),
          ...(gndNet?.wireIds ?? []),
          ...(sigNet?.wireIds ?? []),
        ],
      },
    );
  }

  // Power wire (vcc) checks
  if (!vccWired) {
    collector.add(
      "S11",
      "舵机红线还没接。没有合格的独立稳压约 5V 电源时，课程允许舵机先不接电练习。",
      { componentIds: [comp.id] },
    );
  } else {
    if (vccOnBoard5v) {
      hasPowerError = true;
      collector.add(
        "S01",
        "舵机红线接到了板子的 5V。第 9 周课程要求舵机用独立稳压约 5V 电源供电，不要用板子的 5V。官方图把红线画在板载 +5V，本课不按这个供电。",
        { componentIds: [comp.id], wireIds: vccNet!.wireIds },
      );
    }
    if (vccOnVin) {
      hasPowerError = true;
      collector.add(
        "S02",
        "舵机红线接到了 VIN。课程禁止把舵机电源接到 VIN，请改用独立稳压约 5V 电源并与 UNO 共地。",
        { componentIds: [comp.id], wireIds: vccNet!.wireIds },
      );
    }
    if (vccOnGpio) {
      hasPowerError = true;
      collector.add(
        "S03",
        "舵机电源接到了信号脚。舵机不能由 GPIO 供电，请把红线接到独立稳压约 5V 电源的正极，并与 UNO 共地。",
        { componentIds: [comp.id], wireIds: vccNet!.wireIds },
      );
    }
    for (const ext of vccExtPos) {
      if (ext.supplyType !== "regulated-5v") {
        hasPowerError = true;
        collector.add(
          "S04",
          `外接电源类型是“${supplyTypeLabel(ext.supplyType)}”，不是稳压约 5V。课程禁止用套件 6xAA 电池盒和 9V 方块电池给舵机供电，请改用成品稳压约 5V 电源并与 UNO 共地。`,
          { componentIds: [comp.id, ext.componentId], wireIds: vccNet!.wireIds },
        );
      }
    }
  }

  // S05: servo ground must connect to UNO GND
  if (!gndOnBoardGnd) {
    hasPowerError = true;
    collector.add(
      "S05",
      "舵机的地（棕/黑线）没有和 UNO 的 GND 连在一起（缺共地）。请把外接电源的负极接到扩展板 GND。",
      { componentIds: [comp.id], wireIds: gndNet?.wireIds ?? [] },
    );
  }

  // S08 & S09: signal wire checks
  let sigOk = false;
  if (!sigWired || sigDigitalGpios.length === 0) {
    collector.add(
      "S08",
      "舵机信号线（黄/橙）应接到数字脚，第 9 周课程用数字脚 9。",
      { componentIds: [comp.id], wireIds: sigNet?.wireIds ?? [] },
    );
  } else {
    sigOk = true;
    const expected = course?.expectedPins?.servoPins;
    if (
      expected &&
      expected.length > 0 &&
      !sigDigitalGpios.some((g) =>
        expected.some((ep) => pinMatchesExpected(g, ep)),
      )
    ) {
      collector.add(
        "S09",
        `舵机信号线接在数字脚 ${pinShortLabel(sigDigitalGpios[0]!)}，第 9 周课程用脚 ${expected.join(" / ")}。`,
        { componentIds: [comp.id], wireIds: sigNet?.wireIds ?? [] },
      );
    }
  }

  // S12: compliant regulated-5v + common GND + digital signal
  const regSupply = vccExtPos.find((e) => e.supplyType === "regulated-5v");
  const gndMatchesSupply =
    regSupply !== undefined &&
    gndExtNeg.some((e) => e.componentId === regSupply.componentId);
  const supplyHasS07 =
    regSupply !== undefined && psuWithS07.has(regSupply.componentId);

  if (
    vccWired &&
    gndWired &&
    sigOk &&
    !hasPowerError &&
    regSupply !== undefined &&
    gndMatchesSupply &&
    gndOnBoardGnd &&
    !supplyHasS07
  ) {
    collector.add(
      "S12",
      "舵机供电符合第 9 周课程规则：独立稳压约 5V，与 UNO 只共地。",
      { componentIds: [comp.id, regSupply.componentId] },
    );
  }
}

const SEVERITY_ORDER: Readonly<Record<RuleSeverity, number>> = {
  error: 0,
  warning: 1,
  info: 2,
  pass: 3,
};

export function analyzeAndCheck(
  board: BoardProfile,
  circuit: CircuitDocument,
  course?: CourseRuleContext,
): AnalyzeAndCheckResult {
  const graph = analyzeConnectivity(board, circuit);
  const nodeMap = new Map<NodeId, BoardNode>();
  for (const node of board.nodes) {
    nodeMap.set(node.id, node);
  }

  const collector = createCollector();

  checkGenericRules(board, circuit, graph, nodeMap, collector);
  checkLedAndRgbRules(circuit, graph, course, collector);
  checkButtonRules(circuit, graph, nodeMap, course, collector);
  checkBuzzerRules(circuit, graph, course, collector);
  checkPhotodiodeRules(circuit, graph, course, collector);
  checkLm35Rules(circuit, graph, course, collector);
  checkPotentiometerRules(circuit, graph, course, collector);
  checkServoAndPowerSupplyRules(circuit, graph, course, collector);

  collector.issues.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.ruleId.localeCompare(b.ruleId),
  );

  const counts = { error: 0, warning: 0, info: 0, pass: 0 };
  for (const issue of collector.issues) {
    counts[issue.severity] += 1;
  }

  return {
    graph,
    report: {
      issues: collector.issues,
      counts,
    },
  };
}

export function checkCircuit(
  board: BoardProfile,
  circuit: CircuitDocument,
  course?: CourseRuleContext,
): CheckReport {
  return analyzeAndCheck(board, circuit, course).report;
}

export function getRelatedHighlightNodeIds(
  board: BoardProfile,
  graph: ConnectivityGraph,
  targetNodeId: NodeId,
): { halfRowNodeIds: Set<NodeId>; netNodeIds: Set<NodeId>; netWireIds: Set<WireId> } {
  const halfRowNodeIds = new Set<NodeId>();
  const netNodeIds = new Set<NodeId>();
  const netWireIds = new Set<WireId>();

  const target = board.nodes.find((n) => n.id === targetNodeId);
  if (target) {
    for (const node of board.nodes) {
      if (node.railGroupId === target.railGroupId) {
        halfRowNodeIds.add(node.id);
      }
    }
  }

  const net = getNetForNode(graph, targetNodeId);
  if (net) {
    for (const nId of net.nodeIds) netNodeIds.add(nId);
    for (const wId of net.wireIds) netWireIds.add(wId);
  }

  return { halfRowNodeIds, netNodeIds, netWireIds };
}
