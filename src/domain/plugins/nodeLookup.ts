import type { BoardNode, BoardProfile, NodeId } from "../types";

const NODE_INDEX_CACHE = new WeakMap<BoardProfile, Map<NodeId, BoardNode>>();

function getNodeMap(board: BoardProfile): Map<NodeId, BoardNode> {
  let map = NODE_INDEX_CACHE.get(board);
  if (!map) {
    map = new Map<NodeId, BoardNode>();
    for (const node of board.nodes) map.set(node.id, node);
    NODE_INDEX_CACHE.set(board, map);
  }
  return map;
}

export function getNodeById(board: BoardProfile, id: NodeId): BoardNode | undefined {
  return getNodeMap(board).get(id);
}

export function findNodesBySilkscreen(board: BoardProfile, silkscreen: string): BoardNode[] {
  const normalized = silkscreen.trim().toUpperCase();
  return board.nodes.filter((n) => n.silkscreen.trim().toUpperCase() === normalized);
}
