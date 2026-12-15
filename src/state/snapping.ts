import {
  getComponentCatalogEntry,
  isBendableComponent,
  MAX_BENDABLE_SPAN,
  rotateOffset,
} from "../domain/components/catalog";
import {
  componentPinKey,
  getComponentPinsEntries,
  getNetForNode,
  type ConnectivityGraph,
} from "../domain/connectivity/analyze";
import type {
  BoardNode,
  BoardProfile,
  BreadboardComponentInstance,
  ComponentId,
  ComponentInstance,
  Endpoint,
  NodeId,
  PinAttachment,
  Point,
  Rotation,
  WireColor,
} from "../domain/types";

export const SNAP_RADIUS = 16;

export interface SnapCandidate {
  endpoint: Endpoint;
  x: number;
  y: number;
  displayName: string;
  occupied: boolean;
  kind: "board-node" | "terminal";
  nodeId?: NodeId;
  componentId?: ComponentId;
  pinKey?: string;
}

export interface SnapIgnore {
  componentId?: ComponentId;
  pinKey?: string;
  wireId?: string;
  wireEnd?: "from" | "to";
}

export function isNodeOccupied(
  graph: ConnectivityGraph,
  boardNode: BoardNode,
  ignore?: SnapIgnore,
): boolean {
  const occupants = graph.nodeOccupancy.get(boardNode.id) ?? [];
  const filtered = occupants.filter((occ) => {
    if (
      ignore?.componentId &&
      occ.kind === "component-pin" &&
      occ.componentId === ignore.componentId &&
      (!ignore.pinKey || occ.pinKey === ignore.pinKey)
    ) {
      return false;
    }
    if (
      ignore?.wireId &&
      occ.kind === "wire" &&
      occ.wireId === ignore.wireId &&
      (!ignore.wireEnd || occ.end === ignore.wireEnd)
    ) {
      return false;
    }
    return true;
  });
  return filtered.length >= boardNode.maxConnections;
}

export function isTerminalOccupied(
  graph: ConnectivityGraph,
  compId: ComponentId,
  pinKey: string,
  maxConnections: number,
  ignore?: SnapIgnore,
): boolean {
  if (!Number.isFinite(maxConnections)) return false;
  const term = graph.terminalOccupancy.get(componentPinKey(compId, pinKey));
  if (!term) return false;
  const filtered = term.occupants.filter((occ) => {
    if (
      ignore?.wireId &&
      occ.kind === "wire" &&
      occ.wireId === ignore.wireId &&
      (!ignore.wireEnd || occ.end === ignore.wireEnd)
    ) {
      return false;
    }
    return true;
  });
  return filtered.length >= maxConnections;
}

export function checkEndpointOccupancyError(
  board: BoardProfile,
  graph: ConnectivityGraph,
  endpoint: Endpoint,
  ignore?: SnapIgnore,
): string | null {
  if (endpoint.kind === "board-node") {
    const node = board.nodes.find((n) => n.id === endpoint.nodeId);
    if (!node) return "未知孔位";
    if (isNodeOccupied(graph, node, ignore)) {
      return `${node.displayName} 已被占用`;
    }
  } else if (endpoint.kind === "terminal") {
    const term = graph.terminalOccupancy.get(
      componentPinKey(endpoint.componentId, endpoint.pinKey),
    );
    if (
      term &&
      isTerminalOccupied(
        graph,
        endpoint.componentId,
        endpoint.pinKey,
        term.maxConnections,
        ignore,
      )
    ) {
      return "该接线端已达到最大连线数";
    }
  }
  return null;
}

export function findSnapTarget(
  board: BoardProfile,
  components: readonly ComponentInstance[],
  graph: ConnectivityGraph,
  x: number,
  y: number,
  options?: {
    radius?: number;
    breadboardOnly?: boolean;
    includeTerminals?: boolean;
    ignore?: SnapIgnore;
  },
): SnapCandidate | null {
  const radius = options?.radius ?? SNAP_RADIUS;
  const maxDistSq = radius * radius;
  let bestDistSq = maxDistSq;
  let best: SnapCandidate | null = null;

  for (const node of board.nodes) {
    if (options?.breadboardOnly && node.kind !== "breadboard-hole") continue;
    const dx = node.x - x;
    const dy = node.y - y;
    const distSq = dx * dx + dy * dy;
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      best = {
        endpoint: { kind: "board-node", nodeId: node.id },
        x: node.x,
        y: node.y,
        displayName: node.displayName,
        occupied: isNodeOccupied(graph, node, options?.ignore),
        kind: "board-node",
        nodeId: node.id,
      };
    }
  }

  if (options?.includeTerminals !== false && !options?.breadboardOnly) {
    for (const comp of components) {
      if (comp.type !== "servo" && comp.type !== "power-supply") continue;
      for (const [pinKey, spec] of Object.entries(comp.terminals)) {
        const dx = spec.x - x;
        const dy = spec.y - y;
        const distSq = dx * dx + dy * dy;
        if (distSq <= bestDistSq) {
          bestDistSq = distSq;
          const compName = getComponentCatalogEntry(comp.type).name;
          best = {
            endpoint: { kind: "terminal", componentId: comp.id, pinKey },
            x: spec.x,
            y: spec.y,
            displayName: `${compName} ${spec.label}`,
            occupied: isTerminalOccupied(
              graph,
              comp.id,
              pinKey,
              spec.maxConnections,
              options?.ignore,
            ),
            kind: "terminal",
            componentId: comp.id,
            pinKey,
          };
        }
      }
    }
  }

  return best;
}

export function resolveEndpointPosition(
  board: BoardProfile,
  components: readonly ComponentInstance[],
  endpoint: Endpoint,
): Point {
  switch (endpoint.kind) {
    case "floating":
      return { x: endpoint.x, y: endpoint.y };
    case "board-node": {
      const node = board.nodes.find((n) => n.id === endpoint.nodeId);
      return node ? { x: node.x, y: node.y } : { x: 0, y: 0 };
    }
    case "terminal": {
      const comp = components.find((c) => c.id === endpoint.componentId);
      if (comp && (comp.type === "servo" || comp.type === "power-supply")) {
        const spec = (
          comp.terminals as Record<string, { x: number; y: number } | undefined>
        )[endpoint.pinKey];
        if (spec) return { x: spec.x, y: spec.y };
      }
      return { x: 0, y: 0 };
    }
  }
}

export function suggestWireColor(
  board: BoardProfile,
  components: readonly ComponentInstance[],
  graph: ConnectivityGraph,
  endpoint: Endpoint,
): WireColor {
  if (endpoint.kind === "terminal") {
    const comp = components.find((c) => c.id === endpoint.componentId);
    if (comp?.type === "power-supply") {
      return endpoint.pinKey === "pos" ? "red" : "black";
    }
    if (comp?.type === "servo") {
      if (endpoint.pinKey === "vcc") return comp.props.wireColors.vcc;
      if (endpoint.pinKey === "gnd") return comp.props.wireColors.gnd;
      if (endpoint.pinKey === "signal") return comp.props.wireColors.signal;
    }
    return "green";
  }

  if (endpoint.kind === "board-node") {
    const node = board.nodes.find((n) => n.id === endpoint.nodeId);
    if (node?.capabilities) {
      const caps = node.capabilities;
      if (caps.power === "logic" || caps.power === "aux") return "red";
      if (caps.power === "gnd") return "black";
      if (caps.signals?.includes("analog")) return "blue";
      if (caps.signals?.includes("gpio") || caps.signals?.includes("pwm")) return "green";
    }
    const net = getNetForNode(graph, endpoint.nodeId);
    if (net) {
      if (net.identities.some((i) => i.kind === "board-power" && i.role === "gnd" || i.kind === "ext-neg")) {
        return "black";
      }
      if (net.identities.some((i) => i.kind === "board-power" || i.kind === "ext-pos")) {
        return "red";
      }
      if (net.identities.some((i) => i.kind === "signal" && i.signals.includes("analog"))) {
        return "blue";
      }
    }
  }

  return "green";
}

function findHoleAt(
  board: BoardProfile,
  x: number,
  y: number,
  radius: number,
  usedInSelf: Set<NodeId>,
): BoardNode | null {
  let best: BoardNode | null = null;
  let bestDistSq = radius * radius;
  for (const node of board.nodes) {
    if (node.kind !== "breadboard-hole") continue;
    if (usedInSelf.has(node.id)) continue;
    const dx = node.x - x;
    const dy = node.y - y;
    const distSq = dx * dx + dy * dy;
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      best = node;
    }
  }
  return best;
}

export interface MoveComponentResult {
  component: ComponentInstance;
  blocked: boolean;
  blockedNodeName?: string;
}

function snapPinGroupToBreadboard(
  board: BoardProfile,
  graph: ConnectivityGraph,
  compId: ComponentId,
  rawPoints: readonly { key: string; x: number; y: number }[],
  options: { snap: boolean; anchorRadius: number; pinRadius: number },
): {
  pins: Record<string, PinAttachment>;
  blocked: boolean;
  blockedNodeName?: string;
  anchor: PinAttachment | undefined;
} {
  let snapShiftX = 0;
  let snapShiftY = 0;
  if (options.snap && rawPoints.length > 0) {
    let closestDistSq = options.anchorRadius * options.anchorRadius;
    for (const p of rawPoints) {
      const hole = findHoleAt(board, p.x, p.y, options.anchorRadius, new Set());
      if (hole) {
        const dSq = (hole.x - p.x) ** 2 + (hole.y - p.y) ** 2;
        if (dSq < closestDistSq) {
          closestDistSq = dSq;
          snapShiftX = hole.x - p.x;
          snapShiftY = hole.y - p.y;
        }
      }
    }
  }

  const usedInSelf = new Set<NodeId>();
  const pins: Record<string, PinAttachment> = {};
  let blocked = false;
  let blockedNodeName: string | undefined;

  for (const p of rawPoints) {
    const tx = p.x + snapShiftX;
    const ty = p.y + snapShiftY;
    const hole = options.snap
      ? findHoleAt(board, tx, ty, options.pinRadius, usedInSelf)
      : null;
    if (hole) {
      if (isNodeOccupied(graph, hole, { componentId: compId })) {
        blocked = true;
        blockedNodeName = hole.displayName;
      }
      usedInSelf.add(hole.id);
      pins[p.key] = { nodeId: hole.id, x: hole.x, y: hole.y };
    } else {
      pins[p.key] = { nodeId: null, x: tx, y: ty };
    }
  }

  const firstKey = rawPoints[0]?.key;
  const anchor = firstKey ? pins[firstKey] : undefined;
  return {
    pins,
    blocked,
    ...(blockedNodeName ? { blockedNodeName } : {}),
    anchor,
  };
}

export function validateComponentPlacement(
  board: BoardProfile,
  graph: ConnectivityGraph,
  comp: ComponentInstance,
): MoveComponentResult {
  if (comp.type === "servo" || comp.type === "power-supply") {
    return { blocked: false, component: comp };
  }
  const entries = getComponentPinsEntries(comp);
  const rawPoints = entries.map(([key, att]) => ({ key, x: att.x, y: att.y }));
  const snapped = snapPinGroupToBreadboard(board, graph, comp.id, rawPoints, {
    snap: true,
    anchorRadius: SNAP_RADIUS,
    pinRadius: 12,
  });
  return {
    blocked: snapped.blocked,
    ...(snapped.blockedNodeName ? { blockedNodeName: snapped.blockedNodeName } : {}),
    component: {
      ...comp,
      x: snapped.anchor ? snapped.anchor.x : comp.x,
      y: snapped.anchor ? snapped.anchor.y : comp.y,
      pins: snapped.pins,
    } as BreadboardComponentInstance,
  };
}

export function translateComponent(
  board: BoardProfile,
  graph: ConnectivityGraph,
  comp: ComponentInstance,
  dx: number,
  dy: number,
  snap = true,
): MoveComponentResult {
  if (comp.type === "servo") {
    return {
      blocked: false,
      component: {
        ...comp,
        x: comp.x + dx,
        y: comp.y + dy,
        terminals: {
          vcc: { ...comp.terminals.vcc, x: comp.terminals.vcc.x + dx, y: comp.terminals.vcc.y + dy },
          gnd: { ...comp.terminals.gnd, x: comp.terminals.gnd.x + dx, y: comp.terminals.gnd.y + dy },
          signal: { ...comp.terminals.signal, x: comp.terminals.signal.x + dx, y: comp.terminals.signal.y + dy },
        },
      },
    };
  }

  if (comp.type === "power-supply") {
    return {
      blocked: false,
      component: {
        ...comp,
        x: comp.x + dx,
        y: comp.y + dy,
        terminals: {
          pos: { ...comp.terminals.pos, x: comp.terminals.pos.x + dx, y: comp.terminals.pos.y + dy },
          neg: { ...comp.terminals.neg, x: comp.terminals.neg.x + dx, y: comp.terminals.neg.y + dy },
        },
      },
    };
  }

  const entries = getComponentPinsEntries(comp);
  const movedRaw = entries.map(([key, att]) => ({
    key,
    x: att.x + dx,
    y: att.y + dy,
  }));

  const snapped = snapPinGroupToBreadboard(board, graph, comp.id, movedRaw, {
    snap,
    anchorRadius: SNAP_RADIUS,
    pinRadius: 12,
  });

  return {
    blocked: snapped.blocked,
    ...(snapped.blockedNodeName ? { blockedNodeName: snapped.blockedNodeName } : {}),
    component: {
      ...comp,
      x: snapped.anchor ? snapped.anchor.x : comp.x + dx,
      y: snapped.anchor ? snapped.anchor.y : comp.y + dy,
      pins: snapped.pins,
    } as BreadboardComponentInstance,
  };
}

export function rotateComponent90(
  board: BoardProfile,
  graph: ConnectivityGraph,
  comp: ComponentInstance,
): MoveComponentResult {
  const nextRot = ((comp.rotation + 90) % 360) as Rotation;
  if (comp.type === "servo" || comp.type === "power-supply") {
    return {
      blocked: false,
      component: { ...comp, rotation: nextRot },
    };
  }

  const entries = getComponentPinsEntries(comp);
  const catalog = getComponentCatalogEntry(comp.type);

  let anchorX = comp.x;
  let anchorY = comp.y;
  const offsetValues = Object.values(catalog.defaultPinOffsets);
  const baseCenterX =
    comp.type === "button" && offsetValues.length > 0
      ? offsetValues.reduce((sum, p) => sum + p.x, 0) / offsetValues.length
      : 0;
  const baseCenterY =
    comp.type === "button" && offsetValues.length > 0
      ? offsetValues.reduce((sum, p) => sum + p.y, 0) / offsetValues.length
      : 0;

  if (comp.type === "button") {
    anchorX =
      entries.reduce((sum, [, a]) => sum + a.x, 0) / entries.length;
    anchorY =
      entries.reduce((sum, [, a]) => sum + a.y, 0) / entries.length;
  }

  const rawPoints = entries.map(([key]) => {
    const baseOff = catalog.defaultPinOffsets[key] ?? { x: 0, y: 0 };
    const rel = { x: baseOff.x - baseCenterX, y: baseOff.y - baseCenterY };
    const rot = rotateOffset(rel, nextRot);
    return { key, x: anchorX + rot.x, y: anchorY + rot.y };
  });

  const snapped = snapPinGroupToBreadboard(board, graph, comp.id, rawPoints, {
    snap: true,
    anchorRadius: 24,
    pinRadius: 14,
  });

  return {
    blocked: snapped.blocked,
    ...(snapped.blockedNodeName ? { blockedNodeName: snapped.blockedNodeName } : {}),
    component: {
      ...comp,
      x: snapped.anchor ? snapped.anchor.x : comp.x,
      y: snapped.anchor ? snapped.anchor.y : comp.y,
      rotation: nextRot,
      pins: snapped.pins,
    } as BreadboardComponentInstance,
  };
}

export function flipComponentEnds(comp: ComponentInstance): ComponentInstance {
  switch (comp.type) {
    case "led":
    case "photodiode":
      return {
        ...comp,
        x: comp.pins.cathode.x,
        y: comp.pins.cathode.y,
        pins: {
          anode: { ...comp.pins.cathode },
          cathode: { ...comp.pins.anode },
        },
      };
    case "resistor":
      return {
        ...comp,
        x: comp.pins.b.x,
        y: comp.pins.b.y,
        pins: {
          a: { ...comp.pins.b },
          b: { ...comp.pins.a },
        },
      };
    case "buzzer":
      return {
        ...comp,
        x: comp.pins.neg.x,
        y: comp.pins.neg.y,
        pins: {
          pos: { ...comp.pins.neg },
          neg: { ...comp.pins.pos },
        },
      };
    case "lm35":
      return {
        ...comp,
        props: {
          ...comp.props,
          facing: comp.props.facing === "front" ? "back" : "front",
        },
      };
    default:
      return comp;
  }
}

export function moveBendablePin(
  board: BoardProfile,
  graph: ConnectivityGraph,
  comp: ComponentInstance,
  pinKey: string,
  targetX: number,
  targetY: number,
): MoveComponentResult {
  if (!isBendableComponent(comp.type)) {
    return { blocked: false, component: comp };
  }
  const entries = getComponentPinsEntries(comp);
  const otherEntry = entries.find(([k]) => k !== pinKey);
  if (!otherEntry) return { blocked: false, component: comp };
  const [, otherPin] = otherEntry;

  const snap = findSnapTarget(board, [], graph, targetX, targetY, {
    breadboardOnly: true,
    ignore: { componentId: comp.id, pinKey },
  });

  const finalX = snap ? snap.x : targetX;
  const finalY = snap ? snap.y : targetY;
  const dist = Math.hypot(finalX - otherPin.x, finalY - otherPin.y);
  if (dist > MAX_BENDABLE_SPAN) {
    return {
      blocked: true,
      blockedNodeName: "引脚跨距超出元件最大腿长",
      component: comp,
    };
  }
  if (snap && snap.nodeId === otherPin.nodeId) {
    return {
      blocked: true,
      blockedNodeName: "两只脚不能插在同一个孔里",
      component: comp,
    };
  }
  if (snap?.occupied) {
    return {
      blocked: true,
      blockedNodeName: snap.displayName,
      component: comp,
    };
  }

  const nextPin: PinAttachment = {
    nodeId: snap?.nodeId ?? null,
    x: finalX,
    y: finalY,
  };

  const nextPins = {
    ...(comp.pins as Record<string, PinAttachment>),
    [pinKey]: nextPin,
  };

  const firstKey = entries[0]![0];
  const anchor = nextPins[firstKey]!;

  return {
    blocked: false,
    component: {
      ...comp,
      x: anchor.x,
      y: anchor.y,
      pins: nextPins,
    } as BreadboardComponentInstance,
  };
}

export function buildWirePathD(
  start: Point,
  end: Point,
  controlPoints: readonly Point[],
): string {
  if (controlPoints.length === 0) {
    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const dist = Math.hypot(dx, dy);
    const lift = Math.min(42, Math.max(12, dist * 0.14));
    const nx = dist > 1 ? -dy / dist : 0;
    const ny = dist > 1 ? dx / dist : -1;
    const cx = midX + nx * lift * 0.55;
    const cy = midY + ny * lift * 0.55;
    return `M ${start.x} ${start.y} Q ${cx} ${cy} ${end.x} ${end.y}`;
  }

  const pts: Point[] = [start, ...controlPoints, end];
  if (pts.length === 3) {
    const p0 = pts[0]!;
    const p1 = pts[1]!;
    const p2 = pts[2]!;
    return `M ${p0.x} ${p0.y} Q ${p1.x} ${p1.y} ${p2.x} ${p2.y}`;
  }

  let d = `M ${pts[0]!.x} ${pts[0]!.y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const cur = pts[i]!;
    const next = pts[i + 1]!;
    const midX = (cur.x + next.x) / 2;
    const midY = (cur.y + next.y) / 2;
    d += ` Q ${cur.x} ${cur.y} ${midX} ${midY}`;
  }
  const last = pts[pts.length - 1]!;
  d += ` L ${last.x} ${last.y}`;
  return d;
}
