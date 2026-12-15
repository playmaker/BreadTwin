import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { DEFAULT_BOARD_ID, getBoardProfile } from "./domain/plugins/registry";
import { analyzeConnectivity } from "./domain/connectivity/analyze";
import { analyzeAndCheck } from "./domain/rules/checkCircuit";
import { getBoardCheckOptions, getCourseById, listBoardProfiles } from "./domain/plugins/registry";
import { parseProjectJson } from "./domain/schema/projectSchema";
import { boardId } from "./domain/types";
import {
  createInitialEditorState,
  editorReducer,
} from "./state/editorReducer";
import {
  clearLocalDraft,
  loadCustomReference,
  loadDraft,
  loadPreferences,
  saveCustomReference,
  saveDraft,
  savePreferences,
} from "./state/storage";
import { CircuitCanvas } from "./ui/canvas/CircuitCanvas";
import { downloadProjectJson, exportCanvasToPng } from "./ui/export/exportPng";
import { LeftSidebar } from "./ui/panels/LeftSidebar";
import { RightPanel } from "./ui/panels/RightPanel";
import { ShortcutsModal } from "./ui/panels/ShortcutsModal";
import { TopToolbar } from "./ui/panels/TopToolbar";
import "./styles/app.css";

export function App() {
  const [state, dispatch] = useReducer(editorReducer, undefined, () =>
    createInitialEditorState({
      initialCircuit: loadDraft() ?? undefined,
      customReference: loadCustomReference(),
      prefs: loadPreferences(),
    }),
  );

  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [includeReportInPng, setIncludeReportInPng] = useState(true);
  const mainSvgRef = useRef<SVGSVGElement | null>(null);

  const board = useMemo(
    () => getBoardProfile(state.circuit.layoutId) ?? getBoardProfile(DEFAULT_BOARD_ID)!,
    [state.circuit.layoutId],
  );

  const activeCourse = useMemo(
    () => getCourseById(state.circuit.selectedCourseId),
    [state.circuit.selectedCourseId],
  );

  const { graph, report: liveReport } = useMemo(
    () =>
      analyzeAndCheck(board, state.circuit, {
        course: activeCourse?.ruleContext,
        ...getBoardCheckOptions(board.id),
      }),
    [activeCourse?.ruleContext, board, state.circuit],
  );

  const displayReport = state.view.autoCheck
    ? liveReport
    : (state.manualReport ?? liveReport);

  const referenceCircuit = useMemo(() => {
    if (state.referenceSource === "custom" && state.customReference) {
      return state.customReference;
    }
    return activeCourse?.referenceCircuit ?? state.customReference ?? null;
  }, [activeCourse, state.customReference, state.referenceSource]);

  const referenceGraph = useMemo(() => {
    if (!referenceCircuit || state.compareMode !== "side-by-side") return null;
    const refBoard =
      getBoardProfile(referenceCircuit.layoutId) ?? getBoardProfile(DEFAULT_BOARD_ID)!;
    return analyzeConnectivity(refBoard, referenceCircuit);
  }, [referenceCircuit, state.compareMode]);

  const selectedComponent = useMemo(() => {
    if (state.selectedComponentIds.length !== 1) return null;
    return (
      state.circuit.components.find(
        (c) => c.id === state.selectedComponentIds[0],
      ) ?? null
    );
  }, [state.circuit.components, state.selectedComponentIds]);

  const selectedWire = useMemo(() => {
    if (state.selectedWireIds.length !== 1) return null;
    return (
      state.circuit.wires.find((w) => w.id === state.selectedWireIds[0]) ?? null
    );
  }, [state.circuit.wires, state.selectedWireIds]);

  const focusedIssue = useMemo(() => {
    if (!state.focusedIssueId) return null;
    return (
      displayReport.issues.find((i: { id: string }) => i.id === state.focusedIssueId) ?? null
    );
  }, [displayReport.issues, state.focusedIssueId]);

  useEffect(() => {
    saveDraft(state.circuit);
  }, [state.circuit]);

  useEffect(() => {
    if (state.customReference) {
      saveCustomReference(state.customReference);
    }
  }, [state.customReference]);

  useEffect(() => {
    savePreferences({
      showLabels: state.view.showLabels,
      showAllNets: state.view.showAllNets,
      autoCheck: state.view.autoCheck,
    });
  }, [state.view.autoCheck, state.view.showAllNets, state.view.showLabels]);

  useEffect(() => {
    if (!state.toast) return;
    const timer = window.setTimeout(
      () => dispatch({ type: "DISMISS_TOAST" }),
      3600,
    );
    return () => window.clearTimeout(timer);
  }, [state.toast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");
      if (inInput) return;

      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === "z") {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? "REDO" : "UNDO" });
        return;
      }
      if (meta && e.key.toLowerCase() === "c") {
        e.preventDefault();
        dispatch({ type: "COPY_SELECTED" });
        return;
      }
      if (meta && e.key.toLowerCase() === "v") {
        e.preventDefault();
        dispatch({ type: "PASTE" });
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        dispatch({ type: "DELETE_SELECTED" });
        return;
      }
      if (e.key === "Escape") {
        dispatch({ type: "SET_TOOL", tool: { kind: "select" } });
        dispatch({ type: "CLEAR_SELECTION" });
        return;
      }
      if (!meta && e.key.toLowerCase() === "r") {
        dispatch({ type: "ROTATE_SELECTED" });
        return;
      }
      if (!meta && e.key.toLowerCase() === "f") {
        dispatch({ type: "FLIP_SELECTED" });
        return;
      }
      if (!meta && e.key.toLowerCase() === "v") {
        dispatch({ type: "SET_TOOL", tool: { kind: "select" } });
        return;
      }
      if (!meta && e.key.toLowerCase() === "w") {
        dispatch({
          type: "SET_TOOL",
          tool: {
            kind: "wire",
            startEndpoint: null,
            color: "green",
            autoColor: true,
          },
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleOpenProjectFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      const parsed = parseProjectJson(text);
      if (!parsed.ok) {
        dispatch({
          type: "SHOW_TOAST",
          kind: "error",
          text: `打开工程失败：${parsed.error}`,
        });
        return;
      }
      dispatch({
        type: "LOAD_CIRCUIT",
        circuit: parsed.document,
        notice: `已载入工程文件「${file.name}」。`,
      });
    };
    reader.readAsText(file, "utf-8");
  };

  const handleSaveProject = () => {
    const title = activeCourse ? activeCourse.title : "我的电路";
    downloadProjectJson(state.circuit, `BreadTwin-${title}.breadtwin.json`);
    dispatch({
      type: "SHOW_TOAST",
      kind: "info",
      text: "工程文件（.breadtwin.json）已开始下载。",
    });
  };

  const handleExportPng = async () => {
    if (!mainSvgRef.current) return;
    try {
      const title = activeCourse ? activeCourse.title : "面包板接线图";
      await exportCanvasToPng({
        svgElement: mainSvgRef.current,
        board,
        title,
        report: displayReport,
        includeReport: includeReportInPng,
      });
      dispatch({
        type: "SHOW_TOAST",
        kind: "info",
        text: "PNG 图片已导出，可用于打印或对照桌面实物。",
      });
    } catch (err) {
      dispatch({
        type: "SHOW_TOAST",
        kind: "error",
        text: err instanceof Error ? err.message : "导出 PNG 失败。",
      });
    }
  };

  const handleClearDraft = () => {
    clearLocalDraft();
    dispatch({
      type: "SHOW_TOAST",
      kind: "info",
      text: "已清除浏览器本地自动保存草稿。",
    });
  };

  return (
    <div className="bt-app">
      <TopToolbar
        board={board}
        boards={listBoardProfiles()}
        onSwitchLayout={(layoutId) =>
          dispatch({ type: "REQUEST_SWITCH_LAYOUT", layoutId: boardId(layoutId) })
        }
        activeTool={state.activeTool}
        view={state.view}
        canUndo={state.past.length > 0}
        canRedo={state.future.length > 0}
        hasSelection={
          state.selectedComponentIds.length > 0 ||
          state.selectedWireIds.length > 0
        }
        includeReportInPng={includeReportInPng}
        onToggleIncludeReportInPng={setIncludeReportInPng}
        onOpenProjectFile={handleOpenProjectFile}
        onSaveProject={handleSaveProject}
        onExportPng={() => void handleExportPng()}
        onClearDraft={handleClearDraft}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        dispatch={dispatch}
      />

      <main className="bt-workspace">
        <LeftSidebar
          activeTool={state.activeTool}
          selectedCourseId={state.circuit.selectedCourseId}
          compareMode={state.compareMode}
          referenceSource={state.referenceSource}
          customReference={state.customReference}
          dispatch={dispatch}
        />

        <section className="bt-canvas-stage">
          {state.activeTool.kind === "place" && (
            <div className="bt-mode-banner">
              放置模式：点击画布孔位放置元件，按 Esc 返回选择模式。
            </div>
          )}
          {state.activeTool.kind === "wire" && (
            <div className="bt-mode-banner">
              磁吸接线模式：
              {state.activeTool.startEndpoint
                ? "请点击目标孔位完成连线（点空白处或按 Esc 取消）。"
                : "点击或按住拖动起点孔位，再连向目标孔位。"}
            </div>
          )}

          <div
            className={`bt-canvas-split ${
              state.compareMode === "side-by-side" && referenceCircuit
                ? "is-split"
                : ""
            }`}
          >
            <div className="bt-canvas-pane">
              <CircuitCanvas
                svgRef={mainSvgRef}
                board={board}
                circuit={state.circuit}
                graph={graph}
                activeTool={state.activeTool}
                view={state.view}
                selectedComponentIds={state.selectedComponentIds}
                selectedWireIds={state.selectedWireIds}
                hoveredNodeId={state.hoveredNodeId}
                focusedNodeId={state.focusedNodeId}
                focusedIssue={focusedIssue}
                overlayCircuit={
                  state.compareMode === "overlay" ? referenceCircuit : null
                }
                dispatch={dispatch}
              />
            </div>

            {state.compareMode === "side-by-side" &&
              referenceCircuit &&
              referenceGraph && (
                <div className="bt-canvas-pane bt-ref-pane">
                  <div className="bt-ref-header">
                    <span>
                      只读参考电路：
                      {state.referenceSource === "custom"
                        ? "我的参考电路"
                        : activeCourse?.title ?? "课程参考"}
                    </span>
                    <button
                      type="button"
                      className="bt-mini-btn"
                      onClick={() =>
                        dispatch({ type: "SET_COMPARE_MODE", mode: "off" })
                      }
                    >
                      关闭对照
                    </button>
                  </div>
                  <CircuitCanvas
                    board={
                      getBoardProfile(referenceCircuit.layoutId) ??
                      getBoardProfile(DEFAULT_BOARD_ID)!
                    }
                    circuit={referenceCircuit}
                    graph={referenceGraph}
                    activeTool={{ kind: "select" }}
                    view={{ ...state.view, zoom: 1, panX: 0, panY: 0 }}
                    selectedComponentIds={[]}
                    selectedWireIds={[]}
                    hoveredNodeId={null}
                    focusedNodeId={null}
                    focusedIssue={null}
                    readonly
                  />
                </div>
              )}
          </div>

          {state.toast && (
            <div className={`bt-toast is-${state.toast.kind}`} role="status">
              <span>{state.toast.text}</span>
              <button
                type="button"
                className="bt-toast-close"
                onClick={() => dispatch({ type: "DISMISS_TOAST" })}
              >
                ×
              </button>
            </div>
          )}
        </section>

        <RightPanel
          selectedComponent={selectedComponent}
          selectedWire={selectedWire}
          report={displayReport}
          autoCheck={state.view.autoCheck}
          focusedIssueId={state.focusedIssueId}
          dispatch={dispatch}
        />
      </main>

      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      {state.pendingLayoutSwitch && (
        <div className="bt-dialog-backdrop" onClick={() => dispatch({ type: "CANCEL_SWITCH_LAYOUT" })}>
          <div className="bt-dialog" role="dialog" aria-labelledby="bt-switch-title" onClick={(e) => e.stopPropagation()}>
            <h3 id="bt-switch-title">切换开发板布局？</h3>
            <p>
              切换布局会清空当前画布（不同开发板的引脚不能自动转换）。建议先保存当前工程。
            </p>
            <div className="bt-dialog-actions">
              <button type="button" className="bt-btn-secondary" onClick={() => dispatch({ type: "CANCEL_SWITCH_LAYOUT" })}>
                取消
              </button>
              <button
                type="button"
                className="bt-btn-secondary"
                onClick={() => {
                  handleSaveProject();
                  dispatch({ type: "CONFIRM_SWITCH_LAYOUT" });
                }}
              >
                保存并切换
              </button>
              <button type="button" className="bt-btn-primary" onClick={() => dispatch({ type: "CONFIRM_SWITCH_LAYOUT" })}>
                不保存，直接切换
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
