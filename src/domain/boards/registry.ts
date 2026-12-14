import type { BoardId, BoardNode, BoardProfile, NodeId } from "../types";
import { DFR0100_BOARD_ID, DFR0100_UNO_SHIELD } from "./dfr0100UnoShield";

export { buildBreadboardNodes, type BreadboardNodesConfig, type BreadboardPowerRailY } from "./breadboardBuilder";
export { DFR0100_BOARD_ID, DFR0100_UNO_SHIELD } from "./dfr0100UnoShield";

export const DEFAULT_BOARD_ID: BoardId = DFR0100_BOARD_ID;

const BOARD_PROFILES: readonly BoardProfile[] = [DFR0100_UNO_SHIELD];

const BOARD_BY_ID = new Map<string, BoardProfile>(
  BOARD_PROFILES.map((profile) => [profile.id, profile]),
);

const NODE_INDEX_CACHE = new WeakMap<BoardProfile, Map<NodeId, BoardNode>>();

function getNodeMap(board: BoardProfile): Map<NodeId, BoardNode> {
  let map = NODE_INDEX_CACHE.get(board);
  if (!map) {
    map = new Map<NodeId, BoardNode>();
    for (const node of board.nodes) {
      map.set(node.id, node);
    }
    NODE_INDEX_CACHE.set(board, map);
  }
  return map;
}

export function getBoardProfile(id: BoardId | string): BoardProfile | undefined {
  return BOARD_BY_ID.get(id);
}

export function listBoardProfiles(): readonly BoardProfile[] {
  return BOARD_PROFILES;
}

export function getNodeById(
  board: BoardProfile,
  id: NodeId,
): BoardNode | undefined {
  return getNodeMap(board).get(id);
}

export function findNodesBySilkscreen(
  board: BoardProfile,
  silkscreen: string,
): BoardNode[] {
  const normalized = silkscreen.trim().toUpperCase();
  return board.nodes.filter(
    (node) => node.silkscreen.trim().toUpperCase() === normalized,
  );
}
