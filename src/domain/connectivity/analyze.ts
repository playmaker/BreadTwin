import {
  netId,
  type BoardNode,
  type BoardProfile,
  type CircuitDocument,
  type ComponentId,
  type ComponentInstance,
  type Endpoint,
  type ExternalSupplyType,
  type PinCapabilities,
  type SignalKind,
  type NetId,
  type NodeId,
  type WireId,
} from "../types";

export type BoardPowerIdentity =
  | { kind: "board-power"; role: "logic"; name: string; voltage: 5 | 3.3 }
  | { kind: "board-power"; role: "aux"; name: string; voltage: 5 | 3.3 }
  | { kind: "board-power"; role: "gnd"; name: string };

export type SignalIdentity = {
  kind: "signal";
  silkscreen: string;
  pinNumber?: string;
  signals: readonly SignalKind[];
};

export type PowerIdentity =
  | BoardPowerIdentity
  | SignalIdentity
  | {
      kind: "ext-pos";
      componentId: ComponentId;
      supplyType: ExternalSupplyType;
    }
  | {
      kind: "ext-neg";
      componentId: ComponentId;
      supplyType: ExternalSupplyType;
    };

export interface ComponentPinRef {
  componentId: ComponentId;
  pinKey: string;
}

export type OccupantRef =
  | { kind: "component-pin"; componentId: ComponentId; pinKey: string }
  | { kind: "wire"; wireId: WireId; end: "from" | "to" };

export interface TerminalOccupancy {
  componentId: ComponentId;
  pinKey: string;
  maxConnections: number;
  occupants: OccupantRef[];
}

export interface NetInfo {
  id: NetId;
  nodeIds: NodeId[];
  terminalRefs: ComponentPinRef[];
  componentPins: ComponentPinRef[];
  wireIds: WireId[];
  identities: PowerIdentity[];
}

export interface ResistorEdge {
  componentId: ComponentId;
  ohms: number;
  netA: NetId;
  netB: NetId;
}

export interface ButtonSwitchInfo {
  componentId: ComponentId;
  netA: NetId | null;
  netB: NetId | null;
  sameHalfRowShort: boolean;
  sameNetDirectShort: boolean;
}

export interface ResistorTracePath {
  targetNetId: NetId;
  totalOhms: number;
  resistorIds: ComponentId[];
  identities: PowerIdentity[];
}

export interface ConnectivityGraph {
  nets: ReadonlyMap<NetId, NetInfo>;
  netByNode: ReadonlyMap<NodeId, NetId>;
  netByTerminal: ReadonlyMap<string, NetId>;
  netByComponentPin: ReadonlyMap<string, NetId>;
  nodeOccupancy: ReadonlyMap<NodeId, OccupantRef[]>;
  terminalOccupancy: ReadonlyMap<string, TerminalOccupancy>;
  redundantWireIds: ReadonlySet<WireId>;
  resistorEdges: readonly ResistorEdge[];
  buttonSwitches: readonly ButtonSwitchInfo[];
}

class DisjointSet {
  private readonly parent = new Map<string, string>();
  private readonly rank = new Map<string, number>();

  add(key: string): void {
    if (!this.parent.has(key)) {
      this.parent.set(key, key);
      this.rank.set(key, 0);
    }
  }

  find(key: string): string {
    this.add(key);
    let root = key;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let cur = key;
    while (cur !== root) {
      const next = this.parent.get(cur)!;
      this.parent.set(cur, root);
      cur = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return;
    const rankA = this.rank.get(ra) ?? 0;
    const rankB = this.rank.get(rb) ?? 0;
    if (rankA < rankB) {
      this.parent.set(ra, rb);
    } else if (rankA > rankB) {
      this.parent.set(rb, ra);
    } else {
      this.parent.set(rb, ra);
      this.rank.set(ra, rankA + 1);
    }
  }
}

export function componentPinKey(
  componentId: ComponentId,
  pinKey: string,
): string {
  return `${componentId}:${pinKey}`;
}

function nodePointKey(id: NodeId): string {
  return `node:${id}`;
}

function terminalPointKey(componentId: ComponentId, pinKey: string): string {
  return `term:${componentId}:${pinKey}`;
}

function pinPointKey(componentId: ComponentId, pinKey: string): string {
  return `pin:${componentId}:${pinKey}`;
}

function endpointToPointKey(endpoint: Endpoint): string | null {
  switch (endpoint.kind) {
    case "board-node":
      return nodePointKey(endpoint.nodeId);
    case "terminal":
      return terminalPointKey(endpoint.componentId, endpoint.pinKey);
    case "floating":
      return null;
  }
}

export function getComponentPinsEntries(
  comp: ComponentInstance,
): [string, { nodeId: NodeId | null; x: number; y: number }][] {
  if (comp.type === "servo" || comp.type === "power-supply") {
    return [];
  }
  return Object.entries(comp.pins);
}

function buildDsu(
  board: BoardProfile,
  circuit: CircuitDocument,
  skipWireId?: WireId,
): DisjointSet {
  const dsu = new DisjointSet();
  const railLeaders = new Map<string, string>();

  for (const node of board.nodes) {
    const key = nodePointKey(node.id);
    dsu.add(key);
    const leader = railLeaders.get(node.railGroupId);
    if (leader) {
      dsu.union(leader, key);
    } else {
      railLeaders.set(node.railGroupId, key);
    }
  }

  for (const comp of circuit.components) {
    if (comp.type === "servo" || comp.type === "power-supply") {
      for (const pinKey of Object.keys(comp.terminals)) {
        dsu.add(terminalPointKey(comp.id, pinKey));
      }
      continue;
    }

    for (const [pinKey, att] of getComponentPinsEntries(comp)) {
      const pKey = pinPointKey(comp.id, pinKey);
      dsu.add(pKey);
      if (att.nodeId !== null) {
        dsu.union(pKey, nodePointKey(att.nodeId));
      }
    }

    if (comp.type === "button") {
      dsu.union(pinPointKey(comp.id, "a1"), pinPointKey(comp.id, "a2"));
      dsu.union(pinPointKey(comp.id, "b1"), pinPointKey(comp.id, "b2"));
    }
  }

  for (const wire of circuit.wires) {
    if (skipWireId && wire.id === skipWireId) continue;
    const fromKey = endpointToPointKey(wire.from);
    const toKey = endpointToPointKey(wire.to);
    if (fromKey && toKey) {
      dsu.union(fromKey, toKey);
    }
  }

  return dsu;
}

function identityKey(id: PowerIdentity): string {
  switch (id.kind) {
    case "board-power":
      return `board-power:${id.role}`;
    case "signal":
      return `signal:${id.silkscreen}`;
    case "ext-pos":
      return `ext-pos:${id.componentId}`;
    case "ext-neg":
      return `ext-neg:${id.componentId}`;
  }
}

function extractNodeIdentities(
  node: BoardNode,
  board: BoardProfile,
): PowerIdentity[] {
  const caps = node.capabilities;
  if (!caps) return [];
  const result: PowerIdentity[] = [];
  if (caps.power) {
    const name = node.silkscreen;
    if (caps.power === "gnd") {
      result.push({ kind: "board-power", role: "gnd", name });
    } else {
      result.push({
        kind: "board-power",
        role: caps.power,
        name,
        voltage: caps.power === "logic" ? board.logicVoltage : board.auxVoltage ?? 5,
      });
    }
  }
  if (caps.signals && caps.signals.length > 0) {
    result.push({
      kind: "signal",
      silkscreen: node.silkscreen,
      ...(caps.pinNumber !== undefined ? { pinNumber: caps.pinNumber } : {}),
      signals: caps.signals,
    });
  }
  return result;
}

export function analyzeConnectivity(
  board: BoardProfile,
  circuit: CircuitDocument,
): ConnectivityGraph {
  const dsu = buildDsu(board, circuit);
  const nodeMap = new Map<NodeId, BoardNode>();
  for (const node of board.nodes) {
    nodeMap.set(node.id, node);
  }

  const rootToNetId = new Map<string, NetId>();
  let nextNetIndex = 1;
  const resolveNetId = (pointKey: string): NetId => {
    const root = dsu.find(pointKey);
    const existing = rootToNetId.get(root);
    if (existing) return existing;
    const assigned = netId(`net-${nextNetIndex++}`);
    rootToNetId.set(root, assigned);
    return assigned;
  };

  const nets = new Map<NetId, NetInfo>();
  const identitySeen = new Map<NetId, Set<string>>();

  const ensureNet = (id: NetId): NetInfo => {
    let info = nets.get(id);
    if (!info) {
      info = {
        id,
        nodeIds: [],
        terminalRefs: [],
        componentPins: [],
        wireIds: [],
        identities: [],
      };
      nets.set(id, info);
      identitySeen.set(id, new Set());
    }
    return info;
  };

  const addIdentity = (id: NetId, identity: PowerIdentity): void => {
    const seen = identitySeen.get(id)!;
    const k = identityKey(identity);
    if (!seen.has(k)) {
      seen.add(k);
      ensureNet(id).identities.push(identity);
    }
  };

  const netByNode = new Map<NodeId, NetId>();
  const netByTerminal = new Map<string, NetId>();
  const netByComponentPin = new Map<string, NetId>();
  const nodeOccupancy = new Map<NodeId, OccupantRef[]>();
  const terminalOccupancy = new Map<string, TerminalOccupancy>();

  for (const node of board.nodes) {
    const nId = resolveNetId(nodePointKey(node.id));
    netByNode.set(node.id, nId);
    const info = ensureNet(nId);
    info.nodeIds.push(node.id);
    for (const ident of extractNodeIdentities(node, board)) {
      addIdentity(nId, ident);
    }
  }

  const addNodeOccupant = (id: NodeId, ref: OccupantRef): void => {
    const list = nodeOccupancy.get(id);
    if (list) {
      list.push(ref);
    } else {
      nodeOccupancy.set(id, [ref]);
    }
  };

  for (const comp of circuit.components) {
    if (comp.type === "servo" || comp.type === "power-supply") {
      for (const [pinKey, spec] of Object.entries(comp.terminals)) {
        const tKey = componentPinKey(comp.id, pinKey);
        const nId = resolveNetId(terminalPointKey(comp.id, pinKey));
        netByTerminal.set(tKey, nId);
        ensureNet(nId).terminalRefs.push({ componentId: comp.id, pinKey });
        terminalOccupancy.set(tKey, {
          componentId: comp.id,
          pinKey,
          maxConnections: spec.maxConnections,
          occupants: [],
        });

        if (comp.type === "power-supply") {
          if (pinKey === "pos") {
            addIdentity(nId, {
              kind: "ext-pos",
              componentId: comp.id,
              supplyType: comp.props.supplyType,
            });
          } else if (pinKey === "neg") {
            addIdentity(nId, {
              kind: "ext-neg",
              componentId: comp.id,
              supplyType: comp.props.supplyType,
            });
          }
        }
      }
      continue;
    }

    for (const [pinKey, att] of getComponentPinsEntries(comp)) {
      const pKey = componentPinKey(comp.id, pinKey);
      const nId = resolveNetId(pinPointKey(comp.id, pinKey));
      netByComponentPin.set(pKey, nId);
      ensureNet(nId).componentPins.push({ componentId: comp.id, pinKey });
      if (att.nodeId !== null) {
        addNodeOccupant(att.nodeId, {
          kind: "component-pin",
          componentId: comp.id,
          pinKey,
        });
      }
    }
  }

  for (const wire of circuit.wires) {
    const recordEndpoint = (ep: Endpoint, end: "from" | "to"): NetId | null => {
      if (ep.kind === "board-node") {
        addNodeOccupant(ep.nodeId, { kind: "wire", wireId: wire.id, end });
        return netByNode.get(ep.nodeId) ?? null;
      }
      if (ep.kind === "terminal") {
        const tKey = componentPinKey(ep.componentId, ep.pinKey);
        const occ = terminalOccupancy.get(tKey);
        if (occ) {
          occ.occupants.push({ kind: "wire", wireId: wire.id, end });
        }
        return netByTerminal.get(tKey) ?? null;
      }
      return null;
    };

    const fromNet = recordEndpoint(wire.from, "from");
    const toNet = recordEndpoint(wire.to, "to");
    if (fromNet) {
      ensureNet(fromNet).wireIds.push(wire.id);
    }
    if (toNet && toNet !== fromNet) {
      ensureNet(toNet).wireIds.push(wire.id);
    }
  }

  const redundantWireIds = new Set<WireId>();
  for (const wire of circuit.wires) {
    const fromKey = endpointToPointKey(wire.from);
    const toKey = endpointToPointKey(wire.to);
    if (!fromKey || !toKey) continue;
    if (fromKey === toKey) {
      redundantWireIds.add(wire.id);
      continue;
    }
    const withoutWire = buildDsu(board, circuit, wire.id);
    if (withoutWire.find(fromKey) === withoutWire.find(toKey)) {
      redundantWireIds.add(wire.id);
    }
  }

  const resistorEdges: ResistorEdge[] = [];
  const buttonSwitches: ButtonSwitchInfo[] = [];

  for (const comp of circuit.components) {
    if (comp.type === "resistor") {
      if (comp.pins.a.nodeId !== null && comp.pins.b.nodeId !== null) {
        const netA = netByComponentPin.get(componentPinKey(comp.id, "a"));
        const netB = netByComponentPin.get(componentPinKey(comp.id, "b"));
        if (netA && netB && netA !== netB) {
          resistorEdges.push({
            componentId: comp.id,
            ohms: comp.props.ohms,
            netA,
            netB,
          });
        }
      }
    } else if (comp.type === "button") {
      const aNodes = [comp.pins.a1.nodeId, comp.pins.a2.nodeId]
        .filter((id): id is NodeId => id !== null)
        .map((id) => nodeMap.get(id))
        .filter((n): n is BoardNode => n !== undefined);
      const bNodes = [comp.pins.b1.nodeId, comp.pins.b2.nodeId]
        .filter((id): id is NodeId => id !== null)
        .map((id) => nodeMap.get(id))
        .filter((n): n is BoardNode => n !== undefined);

      const aRails = new Set(aNodes.map((n) => n.railGroupId));
      const sameHalfRowShort = bNodes.some((n) => aRails.has(n.railGroupId));

      const netA =
        comp.pins.a1.nodeId !== null || comp.pins.a2.nodeId !== null
          ? (netByComponentPin.get(componentPinKey(comp.id, "a1")) ?? null)
          : null;
      const netB =
        comp.pins.b1.nodeId !== null || comp.pins.b2.nodeId !== null
          ? (netByComponentPin.get(componentPinKey(comp.id, "b1")) ?? null)
          : null;

      buttonSwitches.push({
        componentId: comp.id,
        netA,
        netB,
        sameHalfRowShort,
        sameNetDirectShort: netA !== null && netB !== null && netA === netB,
      });
    }
  }

  return {
    nets,
    netByNode,
    netByTerminal,
    netByComponentPin,
    nodeOccupancy,
    terminalOccupancy,
    redundantWireIds,
    resistorEdges,
    buttonSwitches,
  };
}

export function getNetForNode(
  graph: ConnectivityGraph,
  id: NodeId,
): NetInfo | undefined {
  const nId = graph.netByNode.get(id);
  return nId ? graph.nets.get(nId) : undefined;
}

export function getNetForPin(
  graph: ConnectivityGraph,
  compId: ComponentId,
  pinKey: string,
): NetInfo | undefined {
  const nId = graph.netByComponentPin.get(componentPinKey(compId, pinKey));
  return nId ? graph.nets.get(nId) : undefined;
}

export function getNetForTerminal(
  graph: ConnectivityGraph,
  compId: ComponentId,
  pinKey: string,
): NetInfo | undefined {
  const nId = graph.netByTerminal.get(componentPinKey(compId, pinKey));
  return nId ? graph.nets.get(nId) : undefined;
}

export function getNetForEndpoint(
  graph: ConnectivityGraph,
  endpoint: Endpoint,
): NetInfo | undefined {
  switch (endpoint.kind) {
    case "board-node":
      return getNetForNode(graph, endpoint.nodeId);
    case "terminal":
      return getNetForTerminal(graph, endpoint.componentId, endpoint.pinKey);
    case "floating":
      return undefined;
  }
}

export function traceThroughResistors(
  graph: ConnectivityGraph,
  startNetId: NetId,
  maxDepth = 4,
): ResistorTracePath[] {
  const startNet = graph.nets.get(startNetId);
  if (!startNet) return [];

  const results: ResistorTracePath[] = [
    {
      targetNetId: startNetId,
      totalOhms: 0,
      resistorIds: [],
      identities: startNet.identities,
    },
  ];

  const adjacency = new Map<NetId, ResistorEdge[]>();
  for (const edge of graph.resistorEdges) {
    const listA = adjacency.get(edge.netA);
    if (listA) listA.push(edge);
    else adjacency.set(edge.netA, [edge]);

    const listB = adjacency.get(edge.netB);
    if (listB) listB.push(edge);
    else adjacency.set(edge.netB, [edge]);
  }

  const dfs = (
    currentNet: NetId,
    visited: Set<NetId>,
    totalOhms: number,
    resistorIds: ComponentId[],
  ): void => {
    if (resistorIds.length >= maxDepth) return;
    const edges = adjacency.get(currentNet);
    if (!edges) return;

    for (const edge of edges) {
      const nextNet = edge.netA === currentNet ? edge.netB : edge.netA;
      if (visited.has(nextNet)) continue;
      const nextInfo = graph.nets.get(nextNet);
      if (!nextInfo) continue;

      const nextOhms = totalOhms + edge.ohms;
      const nextResistors = [...resistorIds, edge.componentId];
      results.push({
        targetNetId: nextNet,
        totalOhms: nextOhms,
        resistorIds: nextResistors,
        identities: nextInfo.identities,
      });

      visited.add(nextNet);
      dfs(nextNet, visited, nextOhms, nextResistors);
      visited.delete(nextNet);
    }
  };

  dfs(startNetId, new Set([startNetId]), 0, []);
  return results;
}
