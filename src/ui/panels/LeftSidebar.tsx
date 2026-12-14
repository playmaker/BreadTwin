import { useState } from "react";
import { COMPONENT_CATALOG_LIST } from "../../domain/components/catalog";
import { DFR0100_COURSES, getCourseById } from "../../domain/courses/dfr0100Courses";
import type { CircuitDocument, ComponentType, CourseId } from "../../domain/types";
import type {
  ActiveTool,
  CompareMode,
  EditorAction,
  ReferenceSource,
} from "../../state/editorReducer";
import { WIRE_COLOR_LIST } from "../canvas/colors";
import { ComponentThumbnail } from "./ComponentThumbnail";

export interface LeftSidebarProps {
  activeTool: ActiveTool;
  selectedCourseId: CourseId | null | undefined;
  compareMode: CompareMode;
  referenceSource: ReferenceSource;
  customReference: CircuitDocument | null;
  dispatch: React.Dispatch<EditorAction>;
}

const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  output: "发光与声音",
  passive: "电阻",
  input: "按钮与旋钮",
  sensor: "传感器",
  actuator: "板外执行器",
  power: "板外独立电源",
};

export function LeftSidebar({
  activeTool,
  selectedCourseId,
  compareMode,
  referenceSource,
  customReference,
  dispatch,
}: LeftSidebarProps) {
  const [tab, setTab] = useState<"kit" | "courses">("kit");
  const activeCourse = getCourseById(selectedCourseId);

  const wireColor = activeTool.kind === "wire" ? activeTool.color : "green";
  const autoColor = activeTool.kind === "wire" ? activeTool.autoColor : true;

  const grouped = COMPONENT_CATALOG_LIST.reduce<
    Record<string, typeof COMPONENT_CATALOG_LIST[number][]>
  >((acc, entry) => {
    const list = acc[entry.category] ?? [];
    list.push(entry);
    acc[entry.category] = list;
    return acc;
  }, {});

  const handleSelectComponent = (type: ComponentType) => {
    if (activeTool.kind === "place" && activeTool.componentType === type) {
      dispatch({ type: "SET_TOOL", tool: { kind: "select" } });
    } else {
      dispatch({ type: "SET_TOOL", tool: { kind: "place", componentType: type } });
    }
  };

  return (
    <aside className="bt-sidebar-left">
      <div className="bt-tabs">
        <button
          type="button"
          className={`bt-tab ${tab === "kit" ? "is-active" : ""}`}
          onClick={() => setTab("kit")}
        >
          套件元件
        </button>
        <button
          type="button"
          className={`bt-tab ${tab === "courses" ? "is-active" : ""}`}
          onClick={() => setTab("courses")}
        >
          课程对照
        </button>
      </div>

      {tab === "kit" ? (
        <div className="bt-sidebar-scroll">
          <div className="bt-section">
            <div className="bt-section-title">杜邦线颜色（点孔拖动即可拉线）</div>
            <div className="bt-wire-palette">
              {WIRE_COLOR_LIST.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={c.conventionHint ? `${c.label}色：${c.conventionHint}` : `${c.label}色`}
                  className={`bt-color-chip ${
                    activeTool.kind === "wire" && !autoColor && wireColor === c.id
                      ? "is-active"
                      : ""
                  }`}
                  onClick={() =>
                    dispatch({
                      type: "SET_WIRE_COLOR_PREF",
                      color: c.id,
                      autoColor: false,
                    })
                  }
                >
                  <span
                    className="bt-color-dot"
                    style={{
                      backgroundColor: c.stroke,
                      borderColor: c.id === "white" ? "#94a3b8" : c.stroke,
                    }}
                  />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
            <label className="bt-checkbox-row">
              <input
                type="checkbox"
                checked={autoColor}
                onChange={(e) =>
                  dispatch({
                    type: "SET_TOOL",
                    tool: {
                      kind: "wire",
                      startEndpoint: null,
                      color: wireColor,
                      autoColor: e.target.checked,
                    },
                  })
                }
              />
              <span>按起点自动配色（5V 红 / GND 黑 / 数字绿 / 模拟蓝）</span>
            </label>
          </div>

          <div className="bt-hint-box">
            拖入画布或单击后点孔放置。元件引脚会自动磁吸到最近孔位。
          </div>

          {Object.entries(grouped).map(([category, items]) => (
            <div key={category} className="bt-section">
              <div className="bt-section-title">
                {CATEGORY_LABELS[category] ?? category}
              </div>
              <div className="bt-kit-grid">
                {items.map((item) => {
                  const isActive =
                    activeTool.kind === "place" &&
                    activeTool.componentType === item.type;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      draggable
                      title={`${item.name}：${item.shortDescription}`}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          "application/x-breadtwin-component",
                          item.type,
                        );
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => handleSelectComponent(item.type)}
                      className={`bt-kit-tile ${isActive ? "is-active" : ""}`}
                    >
                      <ComponentThumbnail type={item.type} />
                      <span className="bt-kit-tile-name">{item.name}</span>
                      <div className="bt-kit-tile-tags">
                        {item.bendable && (
                          <span className="bt-badge-soft">可弯脚</span>
                        )}
                        {item.placement === "workbench" && (
                          <span className="bt-badge-amber">板外</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bt-sidebar-scroll">
          <div className="bt-section">
            <div className="bt-section-title">选择 DFR0100 课程实验</div>
            <select
              className="bt-select"
              value={selectedCourseId ?? ""}
              onChange={(e) =>
                dispatch({
                  type: "SET_COURSE",
                  courseId: e.target.value ? (e.target.value as CourseId) : null,
                })
              }
            >
              <option value="">自由设计（不限制课程脚号）</option>
              {DFR0100_COURSES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.weekLabel} · {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="bt-section">
            <div className="bt-section-title">参考对照方式</div>
            <div className="bt-segmented">
              {(
                [
                  { id: "off", label: "关闭" },
                  { id: "side-by-side", label: "并排对照" },
                  { id: "overlay", label: "半透明叠加" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`bt-seg-btn ${compareMode === m.id ? "is-active" : ""}`}
                  onClick={() =>
                    dispatch({ type: "SET_COMPARE_MODE", mode: m.id })
                  }
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="bt-btn-stack">
              {activeCourse && (
                <button
                  type="button"
                  className="bt-btn-primary"
                  onClick={() =>
                    dispatch({
                      type: "LOAD_CIRCUIT",
                      circuit: structuredClone(activeCourse.referenceCircuit),
                      notice: `已载入「${activeCourse.title}」参考电路。`,
                    })
                  }
                >
                  载入该实验参考电路到画布
                </button>
              )}
              <button
                type="button"
                className="bt-btn-secondary"
                onClick={() => dispatch({ type: "SAVE_CUSTOM_REFERENCE" })}
              >
                将当前画布保存为“我的参考电路”
              </button>
              {customReference && (
                <button
                  type="button"
                  className={`bt-btn-ghost ${referenceSource === "custom" ? "is-active-outline" : ""}`}
                  onClick={() =>
                    dispatch({
                      type: "SET_COMPARE_MODE",
                      mode: compareMode === "off" ? "side-by-side" : compareMode,
                      source: referenceSource === "custom" ? "course" : "custom",
                    })
                  }
                >
                  当前对照源：
                  {referenceSource === "custom"
                    ? "我的参考电路（点此切回课程）"
                    : "课程参考（点此切到我的参考）"}
                </button>
              )}
            </div>
          </div>

          {activeCourse ? (
            <>
              <div className="bt-section">
                <div className="bt-section-title">实验说明</div>
                <p className="bt-para">{activeCourse.summary}</p>
              </div>

              <div className="bt-section">
                <div className="bt-section-title">元件清单</div>
                <ul className="bt-list">
                  {activeCourse.componentsList.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="bt-section">
                <div className="bt-section-title">脚号对照表</div>
                <div className="bt-pin-table">
                  {activeCourse.pinMap.map((row, idx) => (
                    <div key={idx} className="bt-pin-row">
                      <div className="bt-pin-comp">{row.component}</div>
                      <div className="bt-pin-target">{row.target}</div>
                      {row.note && <div className="bt-pin-note">{row.note}</div>}
                    </div>
                  ))}
                </div>
              </div>

              <div className="bt-section">
                <div className="bt-section-title">接线要点</div>
                <ul className="bt-list">
                  {activeCourse.wiringTips.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </div>
            </>
          ) : (
            <div className="bt-hint-box">
              选择一个课程实验后，可查看元件清单、脚号表，并开启并排或半透明叠加对照；检查规则也会同步核对课程脚号。
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
