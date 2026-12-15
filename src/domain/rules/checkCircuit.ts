import {
  getComponentCatalogEntry,
  getLm35ElectricalPins,
  getRgbPinByRole,
} from "../components/catalog";
import {
  analyzeConnectivity,
  componentPinKey,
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
  LedComponent,
  NodeId,
  RgbLedComponent,
  RuleSeverity,
  ServoComponent,
  Wire,
  WireColor,
} from "../types";
import { CORE_RULE_TEXT as T, supplyTypeLabel } from "./coreRuleText";
import { formatOhms } from "./messages";
import { createPowerView } from "./powerView";
import type { PowerView } from "./powerView";
import type {
  BoardRule,
  BoardRuleContext,
  CheckOptions,
  CourseRuleContext,
  IssueTarget,
  RuleIssueAdder,
} from "./types";

export { formatOhms } from "./messages";
export type {
  BoardRule,
  BoardRuleContext,
  CheckOptions,
  CoursePinExpectations,
  CourseRuleContext,
} from "./types";

const PIN_LABELS: Readonly<Record<string, string>> = {
  anode: "长脚（+）",
  cathode: "短脚（-）",
  a: "A 脚",
  b: "B 脚",
  a1: "A1 脚",
  a2: "A2 脚",
  b1: "B1 脚",
  b2: "B2 脚",
  pos: "标 + 脚",
  neg: "负极脚",
  left: "左脚",
  mid: "中间脚",
  right: "右脚",
  wiper: "中间滑动脚",
};

export function compDisplayName(comp: ComponentInstance): string {
  const base = getComponentCatalogEntry(comp.type).name;
  return comp.label ? `${base}「${comp.label}」` : base;
}

export function pinShortLabel(sig: { pinNumber?: string; silkscreen: string }): string {
  return sig.pinNumber ?? sig.silkscreen;
}

export function pinMatchesExpected(
  sig: { pinNumber?: string; silkscreen: string },
  expected: string,
): boolean {
  const norm = expected.toUpperCase().replace(/^D/, "");
  const num = (sig.pinNumber ?? sig.silkscreen).toUpperCase().replace(/^D/, "");
  return num === norm || sig.silkscreen.toUpperCase() === expected.toUpperCase();
}

export function findBestPath(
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

export function findBestResistorPath(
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

export function collectNodesForComp(comp: ComponentInstance): NodeId[] {
  return getComponentPinsEntries(comp)
    .map(([, att]) => att.nodeId)
    .filter((id): id is NodeId => id !== null);
}

function isHighSourceForLed(p: PowerView) {
  return (id: PowerIdentity) => p.isSignal(id) || p.isAnyPower(id);
}

function createCollector(
  text: PowerView["text"],
  extraCatalog: Readonly<Record<string, { severity: RuleSeverity; title: string; suggestion?: string }>>,
): RuleIssueAdder & { issues: CheckIssue[] } {
  const issues: CheckIssue[] = [];
  let seq = 1;
  return {
    issues,
    add(ruleId, message, targets) {
      const own = T[ruleId as keyof typeof T];
      const tpl = own ?? extraCatalog[ruleId];
      const fn = typeof tpl === "function" ? (tpl as (t: PowerView["text"]) => { severity: RuleSeverity; suggestion?: string })(text) : undefined;
      const resolved = fn ?? (typeof tpl === "function" ? undefined : (tpl as { severity: RuleSeverity; suggestion?: string } | undefined));
      const severity = targets?.severity ?? resolved?.severity ?? "info";
      const suggestion = targets?.suggestion ?? resolved?.suggestion;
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

const SEVERITY_ORDER: Readonly<Record<RuleSeverity, number>> = {
  error: 0,
  warning: 1,
  info: 2,
  pass: 3,
};

export function analyzeAndCheck(
  board: BoardProfile,
  circuit: CircuitDocument,
  options: CheckOptions | CourseRuleContext | undefined,
): { graph: ConnectivityGraph; report: CheckReport } {
  const opts: CheckOptions =
    options && "course" in (options as object) && !("id" in (options as object))
      ? (options as CheckOptions)
      : { course: options as CourseRuleContext | undefined };
  const graph = analyzeConnectivity(board, circuit);
  const nodeMap = new Map<NodeId, BoardNode>();
  for (const node of board.nodes) nodeMap.set(node.id, node);

  const power = createPowerView(board);
  const collector = createCollector(power.text, opts.ruleCatalog ?? {});
  const ctx: BoardRuleContext = {
    board,
    circuit,
    graph,
    nodeMap,
    power,
    course: opts.course,
  };

  checkGenericRules(ctx, collector);
  checkLedAndRgbRules(ctx, collector);
  checkButtonRules(ctx, collector);
  checkBuzzerRules(ctx, collector);
  checkPhotodiodeRules(ctx, collector);
  checkLm35Rules(ctx, collector);
  checkPotentiometerRules(ctx, collector);
  checkServoAndPowerSupplyRules(ctx, collector);
  for (const rule of opts.boardRules ?? []) rule(ctx, collector);

  collector.issues.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.ruleId.localeCompare(b.ruleId),
  );
  const counts = { error: 0, warning: 0, info: 0, pass: 0 };
  for (const issue of collector.issues) counts[issue.severity] += 1;

  return { graph, report: { issues: collector.issues, counts } };
}

export function checkCircuit(
  board: BoardProfile,
  circuit: CircuitDocument,
  options?: CheckOptions | CourseRuleContext,
): CheckReport {
  return analyzeAndCheck(board, circuit, options).report;
}

function checkGenericRules(ctx: BoardRuleContext, c: RuleIssueAdder): void {
  const { circuit, graph, nodeMap, power } = ctx;
  const t = power.text;

  for (const comp of circuit.components) {
    for (const [pinKey, att] of getComponentPinsEntries(comp)) {
      if (att.nodeId === null) {
        collectorPinFloating(c, comp, pinKey);
      }
    }
  }
  for (const wire of circuit.wires) {
    if (wire.from.kind === "floating" || wire.to.kind === "floating") {
      c.add("G01", "这根导线还有一端悬空，没有插进孔里。", { wireIds: [wire.id] });
    }
  }

  for (const comp of circuit.components) {
    if (comp.type === "button" || comp.type === "servo" || comp.type === "power-supply") continue;
    const seenRails = new Map<string, { nodeId: NodeId }>();
    let reported = false;
    for (const [, att] of getComponentPinsEntries(comp)) {
      if (att.nodeId === null) continue;
      const bNode = nodeMap.get(att.nodeId);
      if (!bNode || bNode.kind !== "breadboard-hole") continue;
      const existing = seenRails.get(bNode.railGroupId);
      if (existing && !reported) {
        reported = true;
        c.add(
          "G02",
          `${compDisplayName(comp)}的两只脚插在同一排相通的孔里，被面包板内部直接短接，元件不起作用。请把其中一脚换到另一排。`,
          { componentIds: [comp.id], nodeIds: [existing.nodeId, att.nodeId] },
        );
      } else {
        seenRails.set(bNode.railGroupId, { nodeId: att.nodeId });
      }
    }
  }

  for (const wId of graph.redundantWireIds) {
    const wire = circuit.wires.find((w) => w.id === wId);
    const nodeIds: NodeId[] = [];
    if (wire?.from.kind === "board-node") nodeIds.push(wire.from.nodeId);
    if (wire?.to.kind === "board-node") nodeIds.push(wire.to.nodeId);
    c.add("G03", "这根导线两端原本就已经相通，可以去掉。", { wireIds: [wId], nodeIds });
  }

  for (const net of graph.nets.values()) {
    const powers = net.identities.filter(power.isAnyPower);
    const grounds = net.identities.filter(power.isGround);
    if (powers.length > 0 && grounds.length > 0) {
      const names = Array.from(new Set(powers.map((p) => describePower(p, power)))).join("、");
      c.add("G04", T.G04(t).message(names), {
        wireIds: net.wireIds,
        nodeIds: net.nodeIds,
        componentIds: net.componentPins.map((p) => p.componentId),
      });
    } else {
      const logic = power.boardPower(net.identities, "logic");
      const aux = power.boardPower(net.identities, "aux");
      if (logic && aux) {
        c.add("G04", `${logic.name} 和 ${aux.name} 电源被直接连在一起（电源冲突），请断开连接。`, {
          wireIds: net.wireIds,
          nodeIds: net.nodeIds,
        });
      }
    }

    const signals = power.signals(net.identities);
    if (signals.length >= 2) {
      const names = signals.map((s) => s.silkscreen).join(" 和 ");
      c.add("G05", `控制引脚 ${names} 被直接连在一起，如果一个输出高、一个输出低会产生冲突。`, {
        wireIds: net.wireIds,
        nodeIds: net.nodeIds,
      });
    }
  }

  if (circuitUsesBoardButNotGnd(circuit, graph, power) && !isServoOrPsuOnly(circuit)) {
    c.add("G06", T.G06(t).message(), { componentIds: circuit.components.map((x) => x.id) });
  }

  for (const [nId, occupants] of graph.nodeOccupancy.entries()) {
    const bNode = nodeMap.get(nId);
    if (!bNode || occupants.length <= bNode.maxConnections) continue;
    c.add(
      "G08",
      `${bNode.displayName} 里同时插了 ${occupants.length} 个对象（每个孔只能插 1 个）。`,
      {
        nodeIds: [nId],
        componentIds: occupants.filter((o) => o.kind === "component-pin").map((o) => (o as { componentId: ComponentId }).componentId),
        wireIds: occupants.filter((o) => o.kind === "wire").map((o) => (o as { wireId: Wire["id"] }).wireId),
      },
    );
  }
  for (const term of graph.terminalOccupancy.values()) {
    if (term.occupants.length > term.maxConnections) {
      c.add("G08", `接线端 ${term.pinKey} 超过允许接入数量（最多 ${term.maxConnections} 根）。`, {
        componentIds: [term.componentId],
        wireIds: term.occupants.filter((o) => o.kind === "wire").map((o) => (o as { wireId: Wire["id"] }).wireId),
      });
    }
  }

  checkWireColors(circuit, graph, power, c);
}

function collectorPinFloating(c: RuleIssueAdder, comp: ComponentInstance, pinKey: string): void {
  c.add("G01", `${compDisplayName(comp)}的${PIN_LABELS[pinKey] ?? pinKey}还没有插进孔里。`, {
    componentIds: [comp.id],
  });
}

function describePower(id: PowerIdentity, p: PowerView): string {
  if (id.kind === "board-power") return id.name;
  if (id.kind === "ext-pos") return "外接电源 +";
  return "";
}

function circuitUsesBoardButNotGnd(
  circuit: CircuitDocument,
  graph: ConnectivityGraph,
  power: PowerView,
): boolean {
  let anyConnected = false;
  let anyGnd = false;
  const touch = (net: NetInfo | undefined) => {
    if (net && net.identities.some(power.isBoardGnd)) anyGnd = true;
  };
  for (const comp of circuit.components) {
    if (comp.type === "servo" || comp.type === "power-supply") {
      for (const pinKey of Object.keys(comp.terminals)) {
        const net = getNetForTerminal(graph, comp.id, pinKey);
        if (net && net.wireIds.length > 0) {
          anyConnected = true;
          touch(net);
        }
      }
      continue;
    }
    for (const [pinKey, att] of getComponentPinsEntries(comp)) {
      if (att.nodeId !== null) {
        anyConnected = true;
        touch(getNetForPin(graph, comp.id, pinKey));
      }
    }
  }
  for (const wire of circuit.wires) {
    touch(getNetForEndpoint(graph, wire.from));
    touch(getNetForEndpoint(graph, wire.to));
  }
  return anyConnected && !anyGnd;
}

function isServoOrPsuOnly(circuit: CircuitDocument): boolean {
  return (
    circuit.components.length > 0 &&
    circuit.components.every((c) => c.type === "servo" || c.type === "power-supply")
  );
}

function checkWireColors(
  circuit: CircuitDocument,
  graph: ConnectivityGraph,
  power: PowerView,
  c: RuleIssueAdder,
): void {
  for (const wire of circuit.wires) {
    if (wire.from.kind === "floating" || wire.to.kind === "floating") continue;
    const net = getNetForEndpoint(graph, wire.from);
    if (!net) continue;
    const hasPower = net.identities.some(power.isAnyPower);
    const hasGnd = net.identities.some(power.isGround);
    const signals = power.signals(net.identities);
    if (hasPower && hasGnd) continue;
    const servoEnd = (k: string) =>
      (wire.from.kind === "terminal" && wire.from.pinKey === k) ||
      (wire.to.kind === "terminal" && wire.to.pinKey === k);

    if (hasGnd && !hasPower && signals.length === 0) {
      const ok = wire.color === "black" || (servoEnd("gnd") && wire.color === "brown");
      if (!ok) c.add("G09", "这根地线不是黑色。能用，但按课程颜色约定用黑色更容易检查。", { wireIds: [wire.id] });
    } else if (hasPower && !hasGnd && signals.length === 0) {
      if (wire.color !== "red") {
        c.add("G09", "这根电源线不是红色。能用，但按课程颜色约定用红色更容易检查。", { wireIds: [wire.id] });
      }
    } else if (!hasPower && !hasGnd && signals.length === 1 && !servoEnd("signal")) {
      const s = signals[0]!;
      const analog = s.signals.includes("analog");
      const ok = analog
        ? wire.color === "blue" || wire.color === "white"
        : wire.color === "green" || wire.color === "yellow" || wire.color === "white" || wire.color === "orange";
      if (!ok) {
        c.add(
          "G09",
          analog
            ? `这根模拟口 ${s.silkscreen} 连线不是蓝色。按课程颜色约定用蓝色更容易区分模拟信号。`
            : `这根控制脚 ${s.silkscreen} 连线不是绿色。按课程颜色约定控制脚推荐用绿色。`,
          { wireIds: [wire.id] },
        );
      }
    }
  }
}

interface LedResistorUsage {
  resistorId: ComponentId;
  consumerId: ComponentId;
}

function checkLedAndRgbRules(ctx: BoardRuleContext, c: RuleIssueAdder): void {
  const { circuit, graph, power } = ctx;
  const usages: LedResistorUsage[] = [];
  for (const comp of circuit.components) {
    if (comp.type === "led") checkSingleLed(ctx, comp, c, usages);
    else if (comp.type === "rgb-led") checkRgbLed(ctx, comp, c, usages);
  }
  const byResistor = new Map<ComponentId, LedResistorUsage[]>();
  for (const u of usages) byResistor.set(u.resistorId, [...(byResistor.get(u.resistorId) ?? []), u]);
  for (const [resId, list] of byResistor.entries()) {
    if (list.length >= 2) {
      const consumers = Array.from(new Set(list.map((u) => u.consumerId)));
      c.add("L07", `有 ${list.length} 路发光二极管共用了同一只限流电阻，多灯同时点亮时亮度会明显变暗或不均。`, {
        componentIds: [resId, ...consumers],
      });
    }
  }
}

function checkSingleLed(
  ctx: BoardRuleContext,
  comp: LedComponent,
  c: RuleIssueAdder,
  usages: LedResistorUsage[],
): void {
  const { graph, power, course } = ctx;
  const t = power.text;
  if (comp.pins.anode.nodeId === null || comp.pins.cathode.nodeId === null) return;
  const anodeNet = getNetForPin(graph, comp.id, "anode");
  const cathodeNet = getNetForPin(graph, comp.id, "cathode");
  if (!anodeNet || !cathodeNet || anodeNet.id === cathodeNet.id) return;

  const high = isHighSourceForLed(power);
  const anodePaths = traceThroughResistors(graph, anodeNet.id);
  const cathodePaths = traceThroughResistors(graph, cathodeNet.id);
  const anodeHigh = findBestPath(anodePaths, high);
  const anodeGnd = findBestPath(anodePaths, power.isGround);
  const cathodeHigh = findBestPath(cathodePaths, high);
  const cathodeGnd = findBestPath(cathodePaths, power.isGround);
  const nodes = collectNodesForComp(comp);

  const isNormal = Boolean(anodeHigh && cathodeGnd);
  if (!isNormal && anodeGnd && cathodeHigh) {
    c.add("L04", `${compDisplayName(comp)}接反了，接反就不亮。长脚（+）应经 220Ω 接控制脚，短脚（-）接 ${t.gnd}。`, {
      componentIds: [comp.id],
      nodeIds: nodes,
    });
    return;
  }
  if (!isNormal) {
    if (!anodeHigh && !cathodeHigh && !anodeGnd && !cathodeGnd) {
      c.add("L08", `无法判断${compDisplayName(comp)}方向，请检查两端是否已分别接到控制脚与 ${t.gnd}。`, {
        componentIds: [comp.id],
        nodeIds: nodes,
      });
    }
    return;
  }

  const totalOhms = anodeHigh!.totalOhms + cathodeGnd!.totalOhms;
  const used = [...anodeHigh!.resistorIds, ...cathodeGnd!.resistorIds];
  if (totalOhms === 0) {
    c.add("L01", `${compDisplayName(comp)}没有串联限流电阻，电流过大可能烧坏 LED。课程用 220Ω。`, { componentIds: [comp.id], nodeIds: nodes });
  } else if (totalOhms < 100) {
    c.add("L02", `${compDisplayName(comp)}串联的限流电阻太小（${formatOhms(totalOhms)}，小于 100Ω）。官方教程说明 LED 限流电阻不能小于 100Ω，课程用 220Ω。`, { componentIds: [comp.id, ...used], nodeIds: nodes });
  } else if (totalOhms !== 220) {
    c.add("L03", `${compDisplayName(comp)}这里串联了 ${formatOhms(totalOhms)} 电阻，课程里 LED 用 220Ω。电阻偏大时 LED 会偏暗。`, { componentIds: [comp.id, ...used], nodeIds: nodes });
  }
  for (const r of used) usages.push({ resistorId: r, consumerId: comp.id });

  const highSignals = power.signals(anodeHigh!.identities);
  const highPowerName = anodeHigh!.identities.find(power.isAnyPower);
  if (highPowerName && highSignals.length === 0 && totalOhms >= 100) {
    c.add("L05", `${compDisplayName(comp)}直接接在 ${describePower(highPowerName, power)} 和 ${t.gnd} 之间，会一直亮，不能由程序控制。课程里 LED 由控制脚控制。`, {
      componentIds: [comp.id],
      nodeIds: nodes,
    });
  }
  if (highSignals.length > 0 && course) {
    const primary = highSignals[0]!;
    const expected = course.expectedPins?.ledPins;
    if (expected && expected.length > 0 && !highSignals.some((s) => expected.some((e) => pinMatchesExpected(s, e)))) {
      c.add("L06", `${compDisplayName(comp)}接在控制脚 ${pinShortLabel(primary)}，本实验课程用的是脚 ${expected.join(" / ")}。`, {
        componentIds: [comp.id],
        nodeIds: nodes,
        severity: "warning",
        suggestion: "如按课程程序运行，请把 LED 接到实验脚号表指定的控制脚。",
      });
    }
  }
}

function checkRgbLed(
  ctx: BoardRuleContext,
  comp: RgbLedComponent,
  c: RuleIssueAdder,
  usages: LedResistorUsage[],
): void {
  const { graph, power, course } = ctx;
  const gndPin = getRgbPinByRole(comp, "GND");
  const nodes = collectNodesForComp(comp);
  if (gndPin && gndPin.attachment.nodeId !== null) {
    const gndNet = getNetForPin(graph, comp.id, gndPin.pinKey);
    if (gndNet) {
      const onPowerOrSignal = gndNet.identities.some(power.isAnyPower) || power.signals(gndNet.identities).length > 0;
      const onGnd = gndNet.identities.some(power.isGround);
      if (onPowerOrSignal) {
        c.add("R03", "RGB 公共脚接到了电源或控制脚。课程用的是共阴 RGB，公共脚应接 GND。若手上是共阳 RGB，需要换元件或另行处理。", {
          componentIds: [comp.id],
          nodeIds: [gndPin.attachment.nodeId],
        });
      } else if (!onGnd) {
        c.add("R01", "RGB 的公共脚（共阴）应接 GND。", { componentIds: [comp.id], nodeIds: [gndPin.attachment.nodeId] });
      }
    }
  }
  for (const ch of ["R", "G", "B"] as const) {
    const resolved = getRgbPinByRole(comp, ch);
    if (!resolved || resolved.attachment.nodeId === null) continue;
    const chNet = getNetForPin(graph, comp.id, resolved.pinKey);
    if (!chNet) continue;
    const highPath = findBestPath(traceThroughResistors(graph, chNet.id), isHighSourceForLed(power));
    if (!highPath) continue;
    if (highPath.totalOhms < 100) {
      c.add("R02", highPath.totalOhms === 0 ? `RGB 的 ${ch} 脚没有串联 220Ω 限流电阻。` : `RGB 的 ${ch} 脚限流电阻过小（${formatOhms(highPath.totalOhms)}），不能小于 100Ω。`, {
        componentIds: [comp.id, ...highPath.resistorIds],
        nodeIds: [resolved.attachment.nodeId],
      });
    }
    for (const r of highPath.resistorIds) usages.push({ resistorId: r, consumerId: comp.id });
    const signals = power.signals(highPath.identities);
    if (signals.length > 0 && course) {
      const expectedPin = course.expectedPins?.rgbPins?.[ch];
      if (expectedPin && !pinMatchesExpected(signals[0]!, expectedPin)) {
        c.add("R04", `RGB 的 ${ch} 脚接在控制脚 ${pinShortLabel(signals[0]!)}，课程用脚 ${expectedPin}。`, {
          componentIds: [comp.id],
          nodeIds: [resolved.attachment.nodeId],
          severity: "warning",
          suggestion: "如按课程程序运行，请按实验脚号表接线。",
        });
      }
    }
  }
}

function checkButtonRules(ctx: BoardRuleContext, c: RuleIssueAdder): void {
  const { circuit, graph, nodeMap, power } = ctx;
  for (const sw of graph.buttonSwitches) {
    const comp = circuit.components.find((x) => x.id === sw.componentId);
    if (!comp || comp.type !== "button") continue;
    const nodes = collectNodesForComp(comp);
    if (nodes.length === 0) continue;
    const positions = nodes.map((id) => nodeMap.get(id)?.breadboardPos).filter((p): p is NonNullable<typeof p> => p !== undefined);
    const allSameHalf = positions.length === 4 && positions.every((p) => p.half === positions[0]!.half);
    if (sw.sameHalfRowShort || allSameHalf) {
      c.add("B01", "按钮方向不对：它应该横跨面包板中间的凹槽，否则按下前后状态不变或被短接。", { componentIds: [comp.id], nodeIds: nodes });
      continue;
    }
    if (!sw.netA || !sw.netB) continue;
    const netA = graph.nets.get(sw.netA);
    const netB = graph.nets.get(sw.netB);
    if (!netA || !netB) continue;
    const aPower = netA.identities.some(power.isAnyPower);
    const bPower = netB.identities.some(power.isAnyPower);
    const aGnd = netA.identities.some(power.isGround);
    const bGnd = netB.identities.some(power.isGround);
    if ((aPower && bGnd) || (bPower && aGnd)) {
      c.add("B03", `按下按钮时电源会直接接到 ${power.text.gnd}（短路）。请检查按钮两侧和下拉电阻。`, { componentIds: [comp.id], nodeIds: nodes });
      continue;
    }
    let signalSide: NetInfo | null = null;
    if (aPower && power.signals(netB.identities).length > 0) signalSide = netB;
    else if (bPower && power.signals(netA.identities).length > 0) signalSide = netA;
    if (!signalSide) continue;
    const signals = power.signals(signalSide.identities);
    const name = signals[0] ? pinShortLabel(signals[0]) : "输入脚";
    const pullDown = findBestResistorPath(traceThroughResistors(graph, signalSide.id), power.isGround);
    if (!pullDown) {
      c.add("B02", `按钮读取的脚 ${name} 没有下拉电阻到 ${power.text.gnd}，没按时读数可能乱跳。课程用 220Ω 下拉。`, {
        componentIds: [comp.id],
        nodeIds: nodes,
        severity: "warning",
        suggestion: "在按钮读入的脚与 GND 之间加一只 220Ω 下拉电阻。",
      });
    } else if (pullDown.totalOhms !== 220) {
      c.add("B04", `按钮下拉电阻是 ${formatOhms(pullDown.totalOhms)}，课程用 220Ω。`, {
        componentIds: [comp.id, ...pullDown.resistorIds],
        nodeIds: nodes,
        severity: "info",
        suggestion: "第 5 周课程使用 220Ω 下拉电阻。",
      });
    }
    const expected = ctx.course?.expectedPins?.buttonPins;
    if (expected && expected.length > 0 && !signals.some((s) => expected.some((e) => pinMatchesExpected(s, e)))) {
      c.add("C01", `按钮接在控制脚 ${name}，本实验课程用的是脚 ${expected.join(" / ")}。`, {
        componentIds: [comp.id],
        nodeIds: nodes,
        severity: "warning",
        suggestion: "若打算直接运行课程积木程序，请按实验脚号表接线。",
      });
    }
  }
}

function checkBuzzerRules(ctx: BoardRuleContext, c: RuleIssueAdder): void {
  const { circuit, graph, power, course } = ctx;
  for (const comp of circuit.components) {
    if (comp.type !== "buzzer") continue;
    if (comp.pins.pos.nodeId === null || comp.pins.neg.nodeId === null) continue;
    const posNet = getNetForPin(graph, comp.id, "pos");
    const negNet = getNetForPin(graph, comp.id, "neg");
    if (!posNet || !negNet || posNet.id === negNet.id) continue;
    const posPaths = traceThroughResistors(graph, posNet.id);
    const negPaths = traceThroughResistors(graph, negNet.id);
    const hasSignal = (p: ResistorTracePath | undefined) => Boolean(p && power.signals(p.identities).length > 0);
    const posSignal = hasSignal(findBestPath(posPaths, power.isSignal));
    const posGnd = Boolean(findBestPath(posPaths, power.isGround));
    const negSignal = hasSignal(findBestPath(negPaths, power.isSignal));
    const negGnd = Boolean(findBestPath(negPaths, power.isGround));
    const nodes = collectNodesForComp(comp);
    if (posGnd && negSignal && !posSignal && !negGnd) {
      c.add("Z03", "蜂鸣器可能接反了：标 + 的脚应接控制脚，另一脚接 GND。", { componentIds: [comp.id], nodeIds: nodes });
      continue;
    }
    if (!posSignal) c.add("Z01", "蜂鸣器标 + 的脚应接控制脚。", { componentIds: [comp.id], nodeIds: [comp.pins.pos.nodeId] });
    if (!negGnd) c.add("Z02", "蜂鸣器另一脚应接 GND。", { componentIds: [comp.id], nodeIds: [comp.pins.neg.nodeId] });
    const expected = course?.expectedPins?.buzzerPins;
    const sig = power.signals(posPaths.flatMap((p) => p.identities));
    if (expected && sig.length > 0 && !sig.some((s) => expected.some((e) => pinMatchesExpected(s, e)))) {
      c.add("C01", `蜂鸣器接在控制脚 ${pinShortLabel(sig[0]!)}，本实验课程用的是脚 ${expected.join(" / ")}。`, {
        componentIds: [comp.id],
        nodeIds: nodes,
        severity: "warning",
        suggestion: "若打算直接运行课程积木程序，请按实验脚号表接线。",
      });
    }
  }
}

function checkPhotodiodeRules(ctx: BoardRuleContext, c: RuleIssueAdder): void {
  const { circuit, graph, power, course } = ctx;
  for (const comp of circuit.components) {
    if (comp.type !== "photodiode") continue;
    if (comp.pins.anode.nodeId === null || comp.pins.cathode.nodeId === null) continue;
    const anodeNet = getNetForPin(graph, comp.id, "anode");
    const cathodeNet = getNetForPin(graph, comp.id, "cathode");
    if (!anodeNet || !cathodeNet || anodeNet.id === cathodeNet.id) continue;
    const nodes = collectNodesForComp(comp);
    const analog = (ids: readonly PowerIdentity[]) => power.signalsOf(ids, "analog");
    const anodeAnalog = analog(anodeNet.identities);
    const cathodeAnalog = analog(cathodeNet.identities);
    const anodeOnGnd = anodeNet.identities.some(power.isGround);
    const cathodeOnGnd = cathodeNet.identities.some(power.isGround);
    const anodePaths = traceThroughResistors(graph, anodeNet.id);
    const cathodePaths = traceThroughResistors(graph, cathodeNet.id);
    const toPower = (id: PowerIdentity) => power.isBoardPower(id) || power.isExtPos(id);
    const anodeResToPower = findBestResistorPath(anodePaths, toPower);
    const cathodeResToPower = findBestResistorPath(cathodePaths, toPower);
    if (anodeOnGnd && (cathodeAnalog.length > 0 || cathodeResToPower)) {
      c.add("P03", "光敏二极管接反了（长脚 +、短脚 - 与课程方向相反）。请对照课程图：长脚接分压点，短脚接 GND。", { componentIds: [comp.id], nodeIds: nodes });
    }
    const activeAnalog = anodeAnalog.length > 0 ? anodeAnalog : cathodeAnalog;
    if (activeAnalog.length === 0) {
      c.add("P01", "光敏分压的中间点应接到模拟口。", { componentIds: [comp.id], nodeIds: nodes });
    } else if (course?.expectedPins?.photodiodeAnalogPins) {
      const expected = course.expectedPins.photodiodeAnalogPins;
      if (!activeAnalog.some((s) => expected.some((e) => pinMatchesExpected(s, e)))) {
        c.add("C01", `光敏分压点接在 ${activeAnalog[0]!.silkscreen}，本实验课程用的是 ${expected.join(" / ")}。`, {
          componentIds: [comp.id],
          nodeIds: nodes,
          severity: "warning",
          suggestion: "若打算直接运行课程积木程序，请按实验脚号表接线。",
        });
      }
    }
    const resToPower = anodeResToPower ?? cathodeResToPower;
    if (!resToPower || !(cathodeOnGnd || anodeOnGnd)) {
      c.add("P04", `光敏分压电路缺少电源（经电阻）或 ${power.text.gnd}。`, {
        componentIds: [comp.id],
        nodeIds: nodes,
        severity: "error",
        suggestion: `确认分压回路完整：电源经 10kΩ 电阻到分压点（模拟口与光敏长脚），光敏短脚接 ${power.text.gnd}。`,
      });
    } else if (resToPower.totalOhms !== 10000) {
      c.add("P02", resToPower.totalOhms === 220
        ? "这里用了 220Ω。课程提醒：与光敏二极管相连的分压电阻是 10kΩ（棕黑橙金），不是 220Ω。"
        : `光敏分压电阻当前为 ${formatOhms(resToPower.totalOhms)}，课程推荐使用 10kΩ。`, {
        componentIds: [comp.id, ...resToPower.resistorIds],
        nodeIds: nodes,
        severity: "warning",
        suggestion: "改用 10kΩ（棕黑橙金）电阻做分压。",
      });
    }
  }
}

function checkLm35Rules(ctx: BoardRuleContext, c: RuleIssueAdder): void {
  const { circuit, graph, power, course } = ctx;
  for (const comp of circuit.components) {
    if (comp.type !== "lm35") continue;
    const r = getLm35ElectricalPins(comp);
    const nodes = collectNodesForComp(comp);
    if (nodes.length === 0) continue;
    const netOf = (nodeId: NodeId | null, key: string) =>
      nodeId !== null ? getNetForPin(graph, comp.id, key) : undefined;
    const vccNet = netOf(r.vcc.nodeId, r.vccKey);
    const voutNet = netOf(r.vout.nodeId, r.voutKey);
    const gndNet = netOf(r.gnd.nodeId, r.gndKey);
    const vccOk = Boolean(vccNet && vccNet.identities.some(power.isLogic));
    const gndOk = Boolean(gndNet && gndNet.identities.some(power.isBoardGnd));
    if ((r.vcc.nodeId !== null && !vccOk) || (r.gnd.nodeId !== null && !gndOk)) {
      c.add("T01", `LM35 引脚不对。字样面朝自己时，从左到右应是 ${power.text.logic}、模拟口、${power.text.gnd}。电源和地接反可能发烫，通电前请再看一次。`, {
        componentIds: [comp.id],
        nodeIds: nodes,
        severity: "error",
        suggestion: `核对 LM35 方向：左 ${power.text.logic}、中 模拟口、右 ${power.text.gnd}。`,
      });
    }
    if (r.vout.nodeId !== null) {
      const analogs = voutNet ? power.signalsOf(voutNet.identities, "analog") : [];
      if (analogs.length === 0) {
        c.add("T02", "LM35 中间脚应接到模拟口。", { componentIds: [comp.id], nodeIds: [r.vout.nodeId] });
      } else if (course?.expectedPins?.lm35AnalogPins) {
        const expected = course.expectedPins.lm35AnalogPins;
        if (!analogs.some((s) => expected.some((e) => pinMatchesExpected(s, e)))) {
          c.add("C01", `LM35 中间脚接在 ${analogs[0]!.silkscreen}，课程用的是 ${expected.join(" / ")}。`, {
            componentIds: [comp.id],
            nodeIds: [r.vout.nodeId],
            severity: "warning",
            suggestion: "若打算直接运行课程积木程序，请按实验脚号表接线。",
          });
        }
      }
    }
  }
}

function checkPotentiometerRules(ctx: BoardRuleContext, c: RuleIssueAdder): void {
  const { circuit, graph, power, course } = ctx;
  for (const comp of circuit.components) {
    if (comp.type !== "potentiometer") continue;
    const nodes = collectNodesForComp(comp);
    if (nodes.length === 0) continue;
    const netOf = (nodeId: NodeId | null, key: string) =>
      nodeId !== null ? getNetForPin(graph, comp.id, key) : undefined;
    const leftNet = netOf(comp.pins.left.nodeId, "left");
    const rightNet = netOf(comp.pins.right.nodeId, "right");
    const wiperNet = netOf(comp.pins.wiper.nodeId, "wiper");
    const isPos = (n?: NetInfo) => Boolean(n && n.identities.some((id) => power.isAnyPower(id)));
    const isGnd = (n?: NetInfo) => Boolean(n && n.identities.some(power.isGround));
    const outerOk = (isPos(leftNet) && isGnd(rightNet)) || (isGnd(leftNet) && isPos(rightNet));
    if ((comp.pins.left.nodeId !== null || comp.pins.right.nodeId !== null) && !outerOk) {
      c.add("K01", `电位器两端应分别接电源和 ${power.text.gnd}。`, {
        componentIds: [comp.id],
        nodeIds: nodes,
        severity: "error",
        suggestion: `把电位器左右两端分别接到 ${power.text.logic} 和 ${power.text.gnd}。`,
      });
    }
    if (comp.pins.wiper.nodeId !== null) {
      const analogs = wiperNet ? power.signalsOf(wiperNet.identities, "analog") : [];
      if (analogs.length === 0) {
        c.add("K02", "电位器中间脚应接到模拟口。", { componentIds: [comp.id], nodeIds: [comp.pins.wiper.nodeId] });
      } else if (course?.expectedPins?.potentiometerAnalogPins) {
        const expected = course.expectedPins.potentiometerAnalogPins;
        if (!analogs.some((s) => expected.some((e) => pinMatchesExpected(s, e)))) {
          c.add("C01", `电位器中间脚接在 ${analogs[0]!.silkscreen}，课程用的是 ${expected.join(" / ")}。`, {
            componentIds: [comp.id],
            nodeIds: [comp.pins.wiper.nodeId],
            severity: "warning",
            suggestion: "若打算直接运行课程积木程序，请按实验脚号表接线。",
          });
        }
      }
    }
  }
}

function checkServoAndPowerSupplyRules(ctx: BoardRuleContext, c: RuleIssueAdder): void {
  const { circuit, graph, power } = ctx;
  const t = power.text;
  const psuTiedToBoard = new Set<ComponentId>();

  for (const comp of circuit.components) {
    if (comp.type !== "power-supply") continue;
    const posNet = getNetForTerminal(graph, comp.id, "pos");
    const negNet = getNetForTerminal(graph, comp.id, "neg");
    const boardPowerNames = posNet
      ? posNet.identities.filter(power.isBoardPower).map((id) => (id as { name: string }).name)
      : [];
    if (boardPowerNames.length > 0) {
      psuTiedToBoard.add(comp.id);
      c.add("S07", `外接电源正极和板上的 ${Array.from(new Set(boardPowerNames)).join(" 或 ")} 连在了一起。两路电源只应共地，绝不能把正极连在一起。`, {
        componentIds: [comp.id],
        wireIds: posNet!.wireIds,
      });
    }
    const active = Boolean((negNet && negNet.wireIds.length > 0) || (posNet && posNet.wireIds.length > 0));
    if (active && negNet && !negNet.identities.some(power.isBoardGnd)) {
      c.add("S06", `外接电源和主控板没有共地。请把外接电源的负极（-）接到 ${t.shieldGnd}。`, {
        componentIds: [comp.id],
        wireIds: negNet.wireIds,
      });
    }
  }

  for (const comp of circuit.components) {
    if (comp.type === "servo") checkSingleServo(ctx, comp, psuTiedToBoard, c);
  }
}

function checkSingleServo(
  ctx: BoardRuleContext,
  comp: ServoComponent,
  psuTiedToBoard: ReadonlySet<ComponentId>,
  c: RuleIssueAdder,
): void {
  const { graph, power, course } = ctx;
  const t = power.text;
  const vccNet = getNetForTerminal(graph, comp.id, "vcc");
  const gndNet = getNetForTerminal(graph, comp.id, "gnd");
  const sigNet = getNetForTerminal(graph, comp.id, "signal");
  const vccWired = Boolean(vccNet && vccNet.wireIds.length > 0);
  const gndWired = Boolean(gndNet && gndNet.wireIds.length > 0);
  const sigWired = Boolean(sigNet && sigNet.wireIds.length > 0);
  const vccIds = vccNet?.identities ?? [];
  const gndIds = gndNet?.identities ?? [];
  const sigIds = sigNet?.identities ?? [];
  const vccBoard = power.boardPower(vccIds, "logic") ?? power.boardPower(vccIds, "aux") ?? power.boardPower(vccIds, "gnd");
  const vccOnSignal = power.signals(vccIds).length > 0;
  const vccExtPos = power.extPos(vccIds);
  const gndOnBoardGnd = gndIds.some(power.isBoardGnd);
  const gndExtNeg = power.extNeg(gndIds);
  const gndOnPower = gndIds.some(power.isAnyPower);
  const sigSignals = power.signals(sigIds);
  const sigOnPowerOrGnd = sigIds.some(power.isAnyPower) || sigIds.some(power.isGround);
  let hasPowerError = false;

  if ((sigOnPowerOrGnd && vccOnSignal) || (vccBoard?.role === "gnd" && gndOnPower)) {
    hasPowerError = true;
    c.add("S10", "舵机三根线顺序接错了：红 = 外接稳压约 5V 正极，棕/黑 = 地，黄/橙 = 信号脚。若实物线色不同，请看舵机标注。", {
      componentIds: [comp.id],
      wireIds: [...(vccNet?.wireIds ?? []), ...(gndNet?.wireIds ?? []), ...(sigNet?.wireIds ?? [])],
    });
  }

  if (!vccWired) {
    c.add("S11", "舵机红线还没接。没有合格的独立稳压约 5V 电源时，课程允许舵机先不接电练习。", { componentIds: [comp.id] });
  } else {
    if (vccBoard && vccBoard.role === "logic") {
      hasPowerError = true;
      c.add("S01", `舵机红线接到了板上的 ${vccBoard.name}。课程要求舵机用独立稳压约 5V 电源供电，不要用板上的电源。`, {
        componentIds: [comp.id],
        wireIds: vccNet!.wireIds,
        suggestion: `改接到独立稳压约 5V 电源的正极，并把外接电源负极与 ${t.controllerGnd} 共地。`,
      });
    }
    if (vccBoard && vccBoard.role === "aux") {
      hasPowerError = true;
      c.add("S02", `舵机红线接到了 ${vccBoard.name}。课程禁止把舵机电源接到 ${vccBoard.name}，请改用独立稳压约 5V 电源并与主控板共地。`, {
        componentIds: [comp.id],
        wireIds: vccNet!.wireIds,
        suggestion: `改接到独立稳压约 5V 电源的正极，并把外接电源负极与 ${t.controllerGnd} 共地。`,
      });
    }
    if (vccOnSignal) {
      hasPowerError = true;
      c.add("S03", "舵机电源接到了信号脚。舵机不能由信号脚供电，请把红线接到独立稳压约 5V 电源的正极，并与主控板共地。", {
        componentIds: [comp.id],
        wireIds: vccNet!.wireIds,
      });
    }
    for (const ext of vccExtPos) {
      if (ext.supplyType !== "regulated-5v") {
        hasPowerError = true;
        c.add("S04", `外接电源类型是“${supplyTypeLabel(ext.supplyType)}”，不是稳压约 5V。课程禁止用套件 6xAA 电池盒和 9V 方块电池给舵机供电，请改用成品稳压约 5V 电源并与主控板共地。`, {
          componentIds: [comp.id, ext.componentId],
          wireIds: vccNet!.wireIds,
        });
      }
    }
  }

  if (!gndOnBoardGnd) {
    hasPowerError = true;
    c.add("S05", `舵机的地（棕/黑线）没有和主控板的 ${t.gnd} 连在一起（缺共地）。请把外接电源的负极接到 ${t.shieldGnd}。`, {
      componentIds: [comp.id],
      wireIds: gndNet?.wireIds ?? [],
    });
  }

  let sigOk = false;
  if (!sigWired || sigSignals.length === 0) {
    c.add("S08", "舵机信号线（黄/橙）应接到控制脚。", { componentIds: [comp.id], wireIds: sigNet?.wireIds ?? [] });
  } else {
    sigOk = true;
    const expected = course?.expectedPins?.servoPins;
    if (expected && expected.length > 0 && !sigSignals.some((s) => expected.some((e) => pinMatchesExpected(s, e)))) {
      c.add("S09", `舵机信号线接在控制脚 ${pinShortLabel(sigSignals[0]!)}，课程用脚 ${expected.join(" / ")}。`, {
        componentIds: [comp.id],
        wireIds: sigNet?.wireIds ?? [],
        severity: "warning",
        suggestion: "如按课程程序运行，请把舵机信号线接到实验脚号表指定的控制脚。",
      });
    }
  }

  const regSupply = vccExtPos.find((e) => e.supplyType === "regulated-5v");
  const gndMatches = regSupply !== undefined && gndExtNeg.some((e) => e.componentId === regSupply.componentId);
  const tiedToBoard = regSupply !== undefined && psuTiedToBoard.has(regSupply.componentId);
  if (vccWired && gndWired && sigOk && !hasPowerError && regSupply && gndMatches && gndOnBoardGnd && !tiedToBoard) {
    c.add("S12", "舵机供电符合课程规则：独立稳压约 5V，与主控板只共地。", { componentIds: [comp.id, regSupply.componentId] });
  }
}

export function getRelatedHighlightNodeIds(
  board: BoardProfile,
  graph: ConnectivityGraph,
  targetNodeId: NodeId,
): { halfRowNodeIds: Set<NodeId>; netNodeIds: Set<NodeId>; netWireIds: Set<import("../types").WireId> } {
  const halfRowNodeIds = new Set<NodeId>();
  const netNodeIds = new Set<NodeId>();
  const netWireIds = new Set<import("../types").WireId>();
  const target = board.nodes.find((n) => n.id === targetNodeId);
  if (target) for (const node of board.nodes) if (node.railGroupId === target.railGroupId) halfRowNodeIds.add(node.id);
  const net = getNetForNode(graph, targetNodeId);
  if (net) {
    for (const nId of net.nodeIds) netNodeIds.add(nId);
    for (const wId of net.wireIds) netWireIds.add(wId);
  }
  return { halfRowNodeIds, netNodeIds, netWireIds };
}

export type { IssueTarget };
export { componentPinKey };
