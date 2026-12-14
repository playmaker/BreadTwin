import { useCallback, useMemo, useRef, useState } from "react";
import { createComponentInstance } from "../../domain/components/catalog";
import type { ConnectivityGraph } from "../../domain/connectivity/analyze";
import { getRelatedHighlightNodeIds } from "../../domain/rules/checkCircuit";
import {
  componentId,
  type BoardNode,
  type BoardProfile,
  type CheckIssue,
  type CircuitDocument,
  type ComponentId,
  type ComponentInstance,
  type ComponentType,
  type Endpoint,
  type NodeId,
  type Point,
  type Wire,
  type WireId,
} from "../../domain/types";
import type { ActiveTool, EditorAction, EditorView } from "../../state/editorReducer";
import {
  buildWirePathD,
  findSnapTarget,
  moveBendablePin,
  resolveEndpointPosition,
  suggestWireColor,
  translateComponent,
  validateComponentPlacement,
  type SnapCandidate,
} from "../../state/snapping";
import { BoardSvg } from "./BoardSvg";
import { WIRE_COLOR_MAP } from "./colors";
import { ComponentSvg } from "./ComponentSvg";
import { WireSvg } from "./WireSvg";

export interface CircuitCanvasProps {
  svgRef?: React.RefObject<SVGSVGElement | null>;
  board: BoardProfile;
  circuit: CircuitDocument;
  graph: ConnectivityGraph;
  activeTool: ActiveTool;
  view: EditorView;
  selectedComponentIds: readonly ComponentId[];
  selectedWireIds: readonly WireId[];
  hoveredNodeId: NodeId | null;
  focusedNodeId: NodeId | null;
  focusedIssue: CheckIssue | null;
  overlayCircuit?: CircuitDocument | null;
  readonly?: boolean;
  dispatch?: React.Dispatch<EditorAction>;
}

type DragSession =
  | {
      kind: "pan";
      startClient: Point;
      originPan: Point;
    }
  | {
      kind: "move-component";
      component: ComponentInstance;
      startWorld: Point;
      currentWorld: Point;
    }
  | {
      kind: "bend-pin";
      component: ComponentInstance;
      pinKey: string;
      currentWorld: Point;
    }
  | {
      kind: "draw-wire";
      startEndpoint: Endpoint;
      startPos: Point;
      currentWorld: Point;
      moved: boolean;
      clickNodeId?: NodeId;
    }
  | {
      kind: "move-wire-end";
      wire: Wire;
      end: "from" | "to";
      startPos: Point;
      currentWorld: Point;
      moved: boolean;
    }
  | {
      kind: "move-wire-cp";
      wire: Wire;
      cpIndex: number;
      currentWorld: Point;
    };

export function CircuitCanvas({
  svgRef: externalSvgRef,
  board,
  circuit,
  graph,
  activeTool,
  view,
  selectedComponentIds,
  selectedWireIds,
  hoveredNodeId,
  focusedNodeId,
  focusedIssue,
  overlayCircuit,
  readonly = false,
  dispatch,
}: CircuitCanvasProps) {
  const internalRef = useRef<SVGSVGElement | null>(null);
  const svgRef = externalSvgRef ?? internalRef;

  const [drag, setDrag] = useState<DragSession | null>(null);
  const [cursorWorld, setCursorWorld] = useState<Point | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      const vbW = board.viewport.width / view.zoom;
      const vbH = board.viewport.height / view.zoom;
      const vbX = view.panX;
      const vbY = view.panY;
      const scale = Math.min(rect.width / vbW, rect.height / vbH);
      const renderedW = vbW * scale;
      const renderedH = vbH * scale;
      const offsetX = rect.left + (rect.width - renderedW) / 2;
      const offsetY = rect.top + (rect.height - renderedH) / 2;
      return {
        x: vbX + (clientX - offsetX) / scale,
        y: vbY + (clientY - offsetY) / scale,
      };
    },
    [board.viewport.height, board.viewport.width, svgRef, view.panX, view.panY, view.zoom],
  );

  const issueNodeSet = useMemo(
    () => new Set<NodeId>(focusedIssue?.targetNodeIds ?? []),
    [focusedIssue],
  );
  const issueCompSet = useMemo(
    () => new Set<ComponentId>(focusedIssue?.targetComponentIds ?? []),
    [focusedIssue],
  );
  const issueWireSet = useMemo(
    () => new Set<WireId>(focusedIssue?.targetWireIds ?? []),
    [focusedIssue],
  );

  const snapCandidate: SnapCandidate | null = useMemo(() => {
    if (readonly || !cursorWorld) return null;
    if (drag?.kind === "draw-wire") {
      return findSnapTarget(board, circuit.components, graph, drag.currentWorld.x, drag.currentWorld.y);
    }
    if (drag?.kind === "move-wire-end") {
      return findSnapTarget(board, circuit.components, graph, drag.currentWorld.x, drag.currentWorld.y, {
        ignore: { wireId: drag.wire.id, wireEnd: drag.end },
      });
    }
    if (drag?.kind === "bend-pin") {
      return findSnapTarget(board, [], graph, drag.currentWorld.x, drag.currentWorld.y, {
        breadboardOnly: true,
        ignore: { componentId: drag.component.id, pinKey: drag.pinKey },
      });
    }
    if (activeTool.kind === "place") {
      const isOffboard =
        activeTool.componentType === "servo" ||
        activeTool.componentType === "power-supply";
      if (isOffboard) return null;
    }
    return findSnapTarget(board, circuit.components, graph, cursorWorld.x, cursorWorld.y);
  }, [activeTool, board, circuit.components, cursorWorld, drag, graph, readonly]);
  const activeInspectNodeId =
    hoveredNodeId ??
    (snapCandidate?.kind === "board-node" ? snapCandidate.nodeId ?? null : null) ??
    focusedNodeId;
  const netHighlights = useMemo(() => {
    if (!activeInspectNodeId) {
      return {
        halfRowNodeIds: new Set<NodeId>(),
        netNodeIds: new Set<NodeId>(),
        netWireIds: new Set<WireId>(),
      };
    }
    return getRelatedHighlightNodeIds(board, graph, activeInspectNodeId);
  }, [activeInspectNodeId, board, graph]);

  const draggedComponentPreview = useMemo(() => {
    if (drag?.kind === "move-component") {
      return translateComponent(
        board,
        graph,
        drag.component,
        drag.currentWorld.x - drag.startWorld.x,
        drag.currentWorld.y - drag.startWorld.y,
        true,
      );
    }
    if (drag?.kind === "bend-pin") {
      return moveBendablePin(
        board,
        graph,
        drag.component,
        drag.pinKey,
        drag.currentWorld.x,
        drag.currentWorld.y,
      );
    }
    return null;
  }, [board, drag, graph]);

  const placeGhostPreview = useMemo(() => {
    if (readonly || activeTool.kind !== "place" || !cursorWorld) return null;
    const raw = createComponentInstance(
      activeTool.componentType,
      componentId("__preview"),
      cursorWorld.x,
      cursorWorld.y,
      board,
    );
    return validateComponentPlacement(board, graph, raw);
  }, [activeTool, board, cursorWorld, graph, readonly]);

  const handleBackgroundPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (readonly || !dispatch) return;
    const world = clientToWorld(e.clientX, e.clientY);

    if (e.button === 1 || spacePressed) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({
        kind: "pan",
        startClient: { x: e.clientX, y: e.clientY },
        originPan: { x: view.panX, y: view.panY },
      });
      return;
    }

    if (activeTool.kind === "place") {
      dispatch({
        type: "PLACE_COMPONENT",
        componentType: activeTool.componentType,
        x: world.x,
        y: world.y,
      });
      return;
    }

    if (activeTool.kind === "wire") {
      if (activeTool.startEndpoint) {
        dispatch({
          type: "SET_TOOL",
          tool: { ...activeTool, startEndpoint: null },
        });
      }
      return;
    }

    dispatch({ type: "CLEAR_SELECTION" });
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      kind: "pan",
      startClient: { x: e.clientX, y: e.clientY },
      originPan: { x: view.panX, y: view.panY },
    });
  };

  const handleNodePointerDown = (node: BoardNode, e: React.PointerEvent) => {
    if (readonly || !dispatch) return;
    e.stopPropagation();
    const world = clientToWorld(e.clientX, e.clientY);

    if (activeTool.kind === "place") {
      dispatch({
        type: "PLACE_COMPONENT",
        componentType: activeTool.componentType,
        x: node.x,
        y: node.y,
      });
      return;
    }

    const ep: Endpoint = { kind: "board-node", nodeId: node.id };

    if (activeTool.kind === "wire" && activeTool.startEndpoint) {
      dispatch({
        type: "ADD_WIRE",
        from: activeTool.startEndpoint,
        to: ep,
      });
      dispatch({
        type: "SET_TOOL",
        tool: { ...activeTool, startEndpoint: null },
      });
      return;
    }

    svgRef.current?.setPointerCapture(e.pointerId);
    setDrag({
      kind: "draw-wire",
      startEndpoint: ep,
      startPos: { x: node.x, y: node.y },
      currentWorld: world,
      moved: false,
      clickNodeId: node.id,
    });
  };

  const handleTerminalPointerDown = (
    compId: ComponentId,
    pinKey: string,
    e: React.PointerEvent,
  ) => {
    if (readonly || !dispatch) return;
    e.stopPropagation();
    const ep: Endpoint = { kind: "terminal", componentId: compId, pinKey };
    const startPos = resolveEndpointPosition(board, circuit.components, ep);

    if (activeTool.kind === "wire" && activeTool.startEndpoint) {
      dispatch({
        type: "ADD_WIRE",
        from: activeTool.startEndpoint,
        to: ep,
      });
      dispatch({
        type: "SET_TOOL",
        tool: { ...activeTool, startEndpoint: null },
      });
      return;
    }

    svgRef.current?.setPointerCapture(e.pointerId);
    setDrag({
      kind: "draw-wire",
      startEndpoint: ep,
      startPos,
      currentWorld: startPos,
      moved: false,
    });
  };

  const findUnoccupiedBoardNodeUnderCursor = useCallback(
    (world: Point, radius = 8.5): BoardNode | null => {
      let best: BoardNode | null = null;
      let bestDistSq = radius * radius;
      for (const node of board.nodes) {
        const dx = node.x - world.x;
        const dy = node.y - world.y;
        const distSq = dx * dx + dy * dy;
        if (distSq <= bestDistSq) {
          const occupants = graph.nodeOccupancy.get(node.id) ?? [];
          if (occupants.length < node.maxConnections) {
            bestDistSq = distSq;
            best = node;
          }
        }
      }
      return best;
    },
    [board.nodes, graph.nodeOccupancy],
  );

  const handleComponentBodyPointerDown = (
    comp: ComponentInstance,
    e: React.PointerEvent,
  ) => {
    if (readonly || !dispatch) return;
    e.stopPropagation();
    const world = clientToWorld(e.clientX, e.clientY);
    if (activeTool.kind === "place") {
      dispatch({
        type: "PLACE_COMPONENT",
        componentType: activeTool.componentType,
        x: world.x,
        y: world.y,
      });
      return;
    }
    const holeUnderClick = findUnoccupiedBoardNodeUnderCursor(world, 8.5);
    if (holeUnderClick) {
      if (e.shiftKey) {
        dispatch({
          type: "SELECT",
          componentIds: [comp.id],
          wireIds: [],
          additive: true,
        });
      } else {
        handleNodePointerDown(holeUnderClick, e);
      }
      return;
    }
    dispatch({
      type: "SELECT",
      componentIds: [comp.id],
      wireIds: [],
      additive: e.shiftKey,
    });
    svgRef.current?.setPointerCapture(e.pointerId);
    setDrag({
      kind: "move-component",
      component: comp,
      startWorld: world,
      currentWorld: world,
    });
  };

  const handleBendPinPointerDown = (
    comp: ComponentInstance,
    pinKey: string,
    e: React.PointerEvent,
  ) => {
    if (readonly || !dispatch) return;
    e.stopPropagation();
    const world = clientToWorld(e.clientX, e.clientY);
    svgRef.current?.setPointerCapture(e.pointerId);
    setDrag({
      kind: "bend-pin",
      component: comp,
      pinKey,
      currentWorld: world,
    });
  };

  const handleWireEndpointPointerDown = (
    wire: Wire,
    end: "from" | "to",
    e: React.PointerEvent,
  ) => {
    if (readonly || !dispatch) return;
    e.stopPropagation();
    const world = clientToWorld(e.clientX, e.clientY);
    svgRef.current?.setPointerCapture(e.pointerId);
    setDrag({
      kind: "move-wire-end",
      wire,
      end,
      startPos: world,
      currentWorld: world,
      moved: false,
    });
  };

  const handleWireCpPointerDown = (
    wire: Wire,
    cpIndex: number,
    e: React.PointerEvent,
  ) => {
    if (readonly || !dispatch) return;
    e.stopPropagation();
    const world = clientToWorld(e.clientX, e.clientY);
    svgRef.current?.setPointerCapture(e.pointerId);
    setDrag({ kind: "move-wire-cp", wire, cpIndex, currentWorld: world });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const world = clientToWorld(e.clientX, e.clientY);
    setCursorWorld(world);
    if (!drag && !readonly && dispatch) {
      const emptyHole = findUnoccupiedBoardNodeUnderCursor(world, 8.5);
      if (emptyHole && emptyHole.id !== hoveredNodeId) {
        dispatch({ type: "SET_HOVERED_NODE", nodeId: emptyHole.id });
      }
    }
    if (!drag || !dispatch) return;

    if (drag.kind === "pan") {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const vbW = board.viewport.width / view.zoom;
      const vbH = board.viewport.height / view.zoom;
      const scale = Math.min(rect.width / vbW, rect.height / vbH);
      const dx = (e.clientX - drag.startClient.x) / scale;
      const dy = (e.clientY - drag.startClient.y) / scale;
      dispatch({
        type: "SET_VIEW",
        patch: {
          panX: drag.originPan.x - dx,
          panY: drag.originPan.y - dy,
        },
      });
      return;
    }

    if (drag.kind === "draw-wire") {
      const dist = Math.hypot(world.x - drag.startPos.x, world.y - drag.startPos.y);
      setDrag({
        ...drag,
        currentWorld: world,
        moved: drag.moved || dist > 6,
      });
      return;
    }

    if (drag.kind === "move-wire-end") {
      const dist = Math.hypot(world.x - drag.startPos.x, world.y - drag.startPos.y);
      setDrag({
        ...drag,
        currentWorld: world,
        moved: drag.moved || dist > 4,
      });
      return;
    }

    setDrag({ ...drag, currentWorld: world });
  };

  const handlePointerUp = () => {
    if (!drag || !dispatch) return;

    if (drag.kind === "move-wire-end" && !drag.moved) {
      setDrag(null);
      return;
    }

    if (drag.kind === "move-component") {
      const dx = drag.currentWorld.x - drag.startWorld.x;
      const dy = drag.currentWorld.y - drag.startWorld.y;
      if (Math.hypot(dx, dy) > 2) {
        dispatch({
          type: "COMMIT_COMPONENT_MOVE",
          componentId: drag.component.id,
          dx,
          dy,
        });
      }
    } else if (drag.kind === "bend-pin") {
      dispatch({
        type: "MOVE_BENDABLE_PIN",
        componentId: drag.component.id,
        pinKey: drag.pinKey,
        x: drag.currentWorld.x,
        y: drag.currentWorld.y,
      });
    } else if (drag.kind === "draw-wire") {
      if (drag.moved) {
        const snap = findSnapTarget(
          board,
          circuit.components,
          graph,
          drag.currentWorld.x,
          drag.currentWorld.y,
        );
        const endEp: Endpoint = snap
          ? snap.endpoint
          : { kind: "floating", x: drag.currentWorld.x, y: drag.currentWorld.y };
        const sameTarget =
          endEp.kind === drag.startEndpoint.kind &&
          ((endEp.kind === "board-node" &&
            drag.startEndpoint.kind === "board-node" &&
            endEp.nodeId === drag.startEndpoint.nodeId) ||
            (endEp.kind === "terminal" &&
              drag.startEndpoint.kind === "terminal" &&
              endEp.componentId === drag.startEndpoint.componentId &&
              endEp.pinKey === drag.startEndpoint.pinKey));
        if (!sameTarget) {
          dispatch({
            type: "ADD_WIRE",
            from: drag.startEndpoint,
            to: endEp,
          });
        }
      } else {
        if (activeTool.kind === "wire") {
          dispatch({
            type: "SET_TOOL",
            tool: { ...activeTool, startEndpoint: drag.startEndpoint },
          });
        } else if (drag.clickNodeId) {
          dispatch({ type: "SET_FOCUSED_NODE", nodeId: drag.clickNodeId });
        }
      }
    } else if (drag.kind === "move-wire-end") {
      const snap = findSnapTarget(
        board,
        circuit.components,
        graph,
        drag.currentWorld.x,
        drag.currentWorld.y,
        { ignore: { wireId: drag.wire.id, wireEnd: drag.end } },
      );
      const nextEp: Endpoint = snap
        ? snap.endpoint
        : { kind: "floating", x: drag.currentWorld.x, y: drag.currentWorld.y };
      dispatch({
        type: "MOVE_WIRE_ENDPOINT",
        wireId: drag.wire.id,
        end: drag.end,
        endpoint: nextEp,
      });
    } else if (drag.kind === "move-wire-cp") {
      const nextCps = drag.wire.controlPoints.map((cp, idx) =>
        idx === drag.cpIndex ? drag.currentWorld : cp,
      );
      dispatch({
        type: "SET_WIRE_CONTROL_POINTS",
        wireId: drag.wire.id,
        controlPoints: nextCps,
      });
    }

    setDrag(null);
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    if (readonly || !dispatch) return;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const nextZoom = Math.min(2.6, Math.max(0.55, view.zoom * factor));
      dispatch({ type: "SET_VIEW", patch: { zoom: nextZoom } });
    } else {
      dispatch({
        type: "SET_VIEW",
        patch: {
          panX: view.panX + e.deltaX / view.zoom,
          panY: view.panY + e.deltaY / view.zoom,
        },
      });
    }
  };

  const handleDrop = (e: React.DragEvent<SVGSVGElement>) => {
    if (readonly || !dispatch) return;
    e.preventDefault();
    const type = e.dataTransfer.getData("application/x-breadtwin-component") as
      | ComponentType
      | "";
    if (!type) return;
    const world = clientToWorld(e.clientX, e.clientY);
    dispatch({
      type: "PLACE_COMPONENT",
      componentType: type,
      x: world.x,
      y: world.y,
    });
  };

  const previewWire = useMemo(() => {
    if (readonly) return null;
    if (drag?.kind === "draw-wire" && drag.moved) {
      const target = snapCandidate
        ? { x: snapCandidate.x, y: snapCandidate.y }
        : drag.currentWorld;
      const color =
        activeTool.kind === "wire" && !activeTool.autoColor
          ? activeTool.color
          : suggestWireColor(board, circuit.components, graph, drag.startEndpoint);
      return { start: drag.startPos, end: target, color };
    }
    if (activeTool.kind === "wire" && activeTool.startEndpoint && cursorWorld) {
      const start = resolveEndpointPosition(
        board,
        circuit.components,
        activeTool.startEndpoint,
      );
      const target = snapCandidate
        ? { x: snapCandidate.x, y: snapCandidate.y }
        : cursorWorld;
      const color = !activeTool.autoColor
        ? activeTool.color
        : suggestWireColor(
            board,
            circuit.components,
            graph,
            activeTool.startEndpoint,
          );
      return { start, end: target, color };
    }
    return null;
  }, [activeTool, board, circuit.components, cursorWorld, drag, graph, readonly, snapCandidate]);

  const tooltipInfo = useMemo(() => {
    if (readonly) return null;
    if (draggedComponentPreview?.blocked && cursorWorld) {
      return {
        x: cursorWorld.x + 14,
        y: cursorWorld.y - 14,
        text: `已占用：${draggedComponentPreview.blockedNodeName ?? "此孔位已有对象"}`,
        danger: true,
      };
    }
    if (snapCandidate) {
      const attemptingInsert =
        drag?.kind === "draw-wire" ||
        drag?.kind === "move-wire-end" ||
        drag?.kind === "bend-pin" ||
        activeTool.kind === "place" ||
        (activeTool.kind === "wire" && activeTool.startEndpoint !== null);

      const hasWireEndHere =
        snapCandidate.kind === "board-node" &&
        snapCandidate.nodeId !== undefined &&
        (graph.nodeOccupancy.get(snapCandidate.nodeId) ?? []).some(
          (o) => o.kind === "wire",
        );

      const showOccupiedDanger = snapCandidate.occupied && attemptingInsert;
      return {
        x: snapCandidate.x + 14,
        y: snapCandidate.y - 16,
        text: showOccupiedDanger
          ? `不可插入（已占用）：${snapCandidate.displayName}`
          : !attemptingInsert && hasWireEndHere
            ? `${snapCandidate.displayName}（拖动线头可改孔）`
            : snapCandidate.displayName,
        danger: showOccupiedDanger,
      };
    }
    if (hoveredNodeId) {
      const node = board.nodes.find((n) => n.id === hoveredNodeId);
      if (node) {
        return {
          x: node.x + 14,
          y: node.y - 16,
          text: node.displayName,
          danger: false,
        };
      }
    }
    return null;
  }, [board.nodes, cursorWorld, draggedComponentPreview, hoveredNodeId, readonly, snapCandidate]);
  const vbW = board.viewport.width / view.zoom;
  const vbH = board.viewport.height / view.zoom;
  const viewBox = `${view.panX} ${view.panY} ${vbW} ${vbH}`;

  return (
    <svg
      ref={svgRef}
      className="breadtwin-svg-canvas"
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.code === "Space") setSpacePressed(true);
      }}
      onKeyUp={(e) => {
        if (e.code === "Space") setSpacePressed(false);
      }}
      onPointerDown={handleBackgroundPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        setCursorWorld(null);
        dispatch?.({ type: "SET_HOVERED_NODE", nodeId: null });
      }}
      onWheel={handleWheel}
      onDragOver={(e) => {
        if (!readonly) e.preventDefault();
      }}
      onDrop={handleDrop}
      style={{
        cursor: spacePressed
          ? "grab"
          : activeTool.kind === "wire"
            ? "crosshair"
            : activeTool.kind === "place"
              ? "copy"
              : "default",
      }}
    >
      <rect
        x={-600}
        y={-400}
        width={board.viewport.width + 1200}
        height={board.viewport.height + 800}
        fill="#f1f5f9"
      />

      <BoardSvg
        board={board}
        graph={graph}
        showLabels={view.showLabels}
        showAllNets={view.showAllNets}
        halfRowHighlightIds={netHighlights.halfRowNodeIds}
        netHighlightIds={netHighlights.netNodeIds}
        issueNodeIds={issueNodeSet}
        hoveredNodeId={hoveredNodeId}
        focusedNodeId={focusedNodeId}
        readonly={readonly}
        onNodePointerDown={handleNodePointerDown}
        onNodePointerEnter={(node) =>
          dispatch?.({ type: "SET_HOVERED_NODE", nodeId: node.id })
        }
        onNodePointerLeave={() =>
          dispatch?.({ type: "SET_HOVERED_NODE", nodeId: null })
        }
      />

      {overlayCircuit && (
        <g className="overlay-reference-layer" pointerEvents="none">
          {overlayCircuit.wires.map((w) => (
            <WireSvg
              key={`ov-w-${w.id}`}
              wire={w}
              board={board}
              components={overlayCircuit.components}
              selected={false}
              netHighlighted={false}
              issueHighlighted={false}
              ghost
              readonly
            />
          ))}
          {overlayCircuit.components.map((c) => (
            <ComponentSvg
              key={`ov-c-${c.id}`}
              component={c}
              selected={false}
              issueHighlighted={false}
              ghost
              readonly
            />
          ))}
        </g>
      )}

      {circuit.components.map((comp) => {
        const displayComp =
          (drag?.kind === "move-component" || drag?.kind === "bend-pin") &&
          drag.component.id === comp.id &&
          draggedComponentPreview
            ? draggedComponentPreview.component
            : comp;

        return (
          <ComponentSvg
            key={comp.id}
            component={displayComp}
            selected={!readonly && selectedComponentIds.includes(comp.id)}
            issueHighlighted={issueCompSet.has(comp.id)}
            readonly={readonly}
            wireMode={activeTool.kind === "wire"}
            onBodyPointerDown={handleComponentBodyPointerDown}
            onPinPointerDown={handleBendPinPointerDown}
            onTerminalPointerDown={handleTerminalPointerDown}
          />
        );
      })}

      {circuit.wires.map((wire) => {
        let displayWire = wire;
        if (drag?.kind === "move-wire-end" && drag.wire.id === wire.id) {
          const ep: Endpoint = snapCandidate
            ? snapCandidate.endpoint
            : { kind: "floating", x: drag.currentWorld.x, y: drag.currentWorld.y };
          displayWire = { ...wire, [drag.end]: ep };
        } else if (drag?.kind === "move-wire-cp" && drag.wire.id === wire.id) {
          displayWire = {
            ...wire,
            controlPoints: wire.controlPoints.map((cp, idx) =>
              idx === drag.cpIndex ? drag.currentWorld : cp,
            ),
          };
        }

        return (
          <WireSvg
            key={wire.id}
            wire={displayWire}
            board={board}
            components={circuit.components}
            selected={!readonly && selectedWireIds.includes(wire.id)}
            netHighlighted={netHighlights.netWireIds.has(wire.id)}
            issueHighlighted={issueWireSet.has(wire.id)}
            readonly={readonly}
            wireMode={activeTool.kind === "wire"}
            allowEndpointDrag={
              !readonly &&
              !(activeTool.kind === "wire" && activeTool.startEndpoint !== null)
            }
            onSelect={(id, e) =>
              dispatch?.({
                type: "SELECT",
                componentIds: [],
                wireIds: [id],
                additive: e.shiftKey,
              })
            }
            onDoubleClickWire={(w, e) => {
              if (!dispatch) return;
              const pt = clientToWorld(e.clientX, e.clientY);
              dispatch({
                type: "SET_WIRE_CONTROL_POINTS",
                wireId: w.id,
                controlPoints: [...w.controlPoints, pt],
              });
            }}
            onEndpointPointerDown={handleWireEndpointPointerDown}
            onControlPointPointerDown={handleWireCpPointerDown}
            onControlPointDoubleClick={(w, idx) => {
              dispatch?.({
                type: "SET_WIRE_CONTROL_POINTS",
                wireId: w.id,
                controlPoints: w.controlPoints.filter((_, i) => i !== idx),
              });
            }}
          />
        );
      })}

      {placeGhostPreview && (
        <ComponentSvg
          component={placeGhostPreview.component}
          selected={false}
          issueHighlighted={placeGhostPreview.blocked}
          ghost
          readonly
        />
      )}

      {previewWire && (
        <path
          d={buildWirePathD(previewWire.start, previewWire.end, [])}
          fill="none"
          stroke={WIRE_COLOR_MAP[previewWire.color].stroke}
          strokeWidth={4}
          strokeDasharray="6 4"
          strokeLinecap="round"
          pointerEvents="none"
        />
      )}

      {snapCandidate && (
        <g pointerEvents="none">
          <circle
            cx={snapCandidate.x}
            cy={snapCandidate.y}
            r={12}
            fill={
              snapCandidate.occupied
                ? "rgba(239, 68, 68, 0.22)"
                : "rgba(14, 165, 233, 0.24)"
            }
            stroke={snapCandidate.occupied ? "#ef4444" : "#0284c7"}
            strokeWidth={2.2}
          />
          <circle
            cx={snapCandidate.x}
            cy={snapCandidate.y}
            r={4.2}
            fill={snapCandidate.occupied ? "#ef4444" : "#0284c7"}
          />
        </g>
      )}

      {tooltipInfo && (
        <g pointerEvents="none">
          <rect
            x={Math.min(board.viewport.width - 230, Math.max(8, tooltipInfo.x))}
            y={Math.max(8, tooltipInfo.y - 18)}
            width={Math.min(280, Math.max(120, tooltipInfo.text.length * 10.5 + 18))}
            height={24}
            rx={6}
            fill={tooltipInfo.danger ? "#991b1b" : "#0f172a"}
            fillOpacity={0.93}
          />
          <text
            x={Math.min(board.viewport.width - 230, Math.max(8, tooltipInfo.x)) + 9}
            y={Math.max(8, tooltipInfo.y - 18) + 15.5}
            fontSize={11}
            fontWeight={600}
            fill="#ffffff"
          >
            {tooltipInfo.text}
          </text>
        </g>
      )}
    </svg>
  );
}
