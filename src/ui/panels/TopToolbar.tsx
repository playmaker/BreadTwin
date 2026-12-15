import { useRef } from "react";
import type { BoardProfile } from "../../domain/types";
import type { ActiveTool, EditorAction, EditorView } from "../../state/editorReducer";

export interface TopToolbarProps {
  board: BoardProfile;
  boards: readonly BoardProfile[];
  onSwitchLayout: (layoutId: string) => void;
  activeTool: ActiveTool;
  view: EditorView;
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
  includeReportInPng: boolean;
  onToggleIncludeReportInPng: (checked: boolean) => void;
  onOpenProjectFile: (file: File) => void;
  onSaveProject: () => void;
  onExportPng: () => void;
  onClearDraft: () => void;
  onOpenShortcuts: () => void;
  dispatch: React.Dispatch<EditorAction>;
}

export function TopToolbar({
  board,
  boards,
  onSwitchLayout,
  activeTool,
  view,
  canUndo,
  canRedo,
  hasSelection,
  includeReportInPng,
  onToggleIncludeReportInPng,
  onOpenProjectFile,
  onSaveProject,
  onExportPng,
  onClearDraft,
  onOpenShortcuts,
  dispatch,
}: TopToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <header className="bt-topbar">
      <div className="bt-brand">
        <div className="bt-brand-title">BreadTwin</div>
        <select
          className="bt-layout-select"
          value={board.id}
          onChange={(e) => onSwitchLayout(e.target.value)}
          title={`${board.name}：${board.description}`}
          aria-label="切换开发板布局"
        >
          {boards.map((b) => (
            <option key={b.id} value={b.id}>
              {b.shortName}
            </option>
          ))}
        </select>
      </div>

      <div className="bt-toolbar-group">
        <button
          type="button"
          className={`bt-tool-btn ${activeTool.kind === "select" ? "is-active" : ""}`}
          onClick={() => dispatch({ type: "SET_TOOL", tool: { kind: "select" } })}
          title="选择与拖动 (V)"
        >
          选择
        </button>
        <button
          type="button"
          className={`bt-tool-btn ${activeTool.kind === "wire" ? "is-active" : ""}`}
          onClick={() =>
            dispatch({
              type: "SET_TOOL",
              tool: {
                kind: "wire",
                startEndpoint: null,
                color: "green",
                autoColor: true,
              },
            })
          }
          title="磁吸接线模式 (W)"
        >
          接线
        </button>
      </div>

      <div className="bt-toolbar-group">
        <button
          type="button"
          className="bt-tool-btn"
          disabled={!canUndo}
          onClick={() => dispatch({ type: "UNDO" })}
          title="撤销 (Cmd+Z)"
        >
          撤销
        </button>
        <button
          type="button"
          className="bt-tool-btn"
          disabled={!canRedo}
          onClick={() => dispatch({ type: "REDO" })}
          title="重做 (Cmd+Shift+Z)"
        >
          重做
        </button>
        <button
          type="button"
          className="bt-tool-btn"
          disabled={!hasSelection}
          onClick={() => dispatch({ type: "ROTATE_SELECTED" })}
          title="顺时针旋转 90° (R)"
        >
          旋转
        </button>
        <button
          type="button"
          className="bt-tool-btn"
          disabled={!hasSelection}
          onClick={() => dispatch({ type: "FLIP_SELECTED" })}
          title="翻转两脚 / 正反面 (F)"
        >
          翻转
        </button>
        <button
          type="button"
          className="bt-tool-btn bt-danger-text"
          disabled={!hasSelection}
          onClick={() => dispatch({ type: "DELETE_SELECTED" })}
          title="删除选中对象 (Delete)"
        >
          删除
        </button>
      </div>

      <div className="bt-toolbar-group">
        <button
          type="button"
          className={`bt-tool-btn ${view.showLabels ? "is-active" : ""}`}
          onClick={() =>
            dispatch({
              type: "SET_VIEW",
              patch: { showLabels: !view.showLabels },
            })
          }
        >
          行列号
        </button>
        <button
          type="button"
          className={`bt-tool-btn ${view.showAllNets ? "is-active" : ""}`}
          onClick={() =>
            dispatch({
              type: "SET_VIEW",
              patch: { showAllNets: !view.showAllNets },
            })
          }
        >
          全部网络
        </button>
        <button
          type="button"
          className="bt-tool-btn"
          onClick={() =>
            dispatch({
              type: "SET_VIEW",
              patch: { zoom: Math.max(0.55, view.zoom - 0.15) },
            })
          }
          title="缩小"
        >
          -
        </button>
        <button
          type="button"
          className="bt-tool-btn"
          onClick={() => dispatch({ type: "FIT_VIEW" })}
          title="适应窗口"
        >
          {Math.round(view.zoom * 100)}%
        </button>
        <button
          type="button"
          className="bt-tool-btn"
          onClick={() =>
            dispatch({
              type: "SET_VIEW",
              patch: { zoom: Math.min(2.6, view.zoom + 0.15) },
            })
          }
          title="放大"
        >
          +
        </button>
      </div>

      <div className="bt-toolbar-group">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.breadtwin.json"
          style={{ display: "none" }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onOpenProjectFile(file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className="bt-tool-btn"
          onClick={() => fileInputRef.current?.click()}
        >
          打开工程
        </button>
        <button type="button" className="bt-tool-btn" onClick={onSaveProject}>
          保存工程
        </button>
        <button
          type="button"
          className="bt-tool-btn bt-export-btn"
          onClick={onExportPng}
        >
          导出 PNG
        </button>
        <label className="bt-inline-check" title="导出图片时在底部附带接线检查清单">
          <input
            type="checkbox"
            checked={includeReportInPng}
            onChange={(e) => onToggleIncludeReportInPng(e.target.checked)}
          />
          <span>附检查结果</span>
        </label>
        <button
          type="button"
          className="bt-tool-btn"
          onClick={() => dispatch({ type: "RESET_CIRCUIT" })}
        >
          清空画布
        </button>
        <button
          type="button"
          className="bt-tool-btn"
          onClick={onClearDraft}
          title="清除浏览器本地自动保存的草稿"
        >
          清草稿
        </button>
        <button
          type="button"
          className="bt-tool-btn"
          onClick={onOpenShortcuts}
          title="查看快捷键说明"
        >
          快捷键
        </button>
      </div>
    </header>
  );
}
