import {
  getComponentCatalogEntry,
  ohmsTo4BandColors,
} from "../../domain/components/catalog";
import { formatOhms } from "../../domain/rules/messages";
import type {
  CheckIssue,
  CheckReport,
  ComponentInstance,
  ExternalSupplyType,
  LedColor,
  RgbPinRole,
  Wire,
  WireColor,
} from "../../domain/types";
import type { EditorAction } from "../../state/editorReducer";
import { WIRE_COLOR_LIST } from "../canvas/colors";

export interface RightPanelProps {
  selectedComponent: ComponentInstance | null;
  selectedWire: Wire | null;
  report: CheckReport;
  autoCheck: boolean;
  focusedIssueId: string | null;
  dispatch: React.Dispatch<EditorAction>;
}

const RGB_ORDER_PRESETS: readonly {
  label: string;
  order: [RgbPinRole, RgbPinRole, RgbPinRole, RgbPinRole];
}[] = [
  { label: "R / GND(最长) / G / B（常见）", order: ["R", "GND", "G", "B"] },
  { label: "R / G / B / GND", order: ["R", "G", "B", "GND"] },
  { label: "B / G / GND / R", order: ["B", "G", "GND", "R"] },
  { label: "GND / R / G / B", order: ["GND", "R", "G", "B"] },
];

const SEVERITY_META: Readonly<
  Record<CheckIssue["severity"], { label: string; cls: string }>
> = {
  error: { label: "错误", cls: "is-error" },
  warning: { label: "提醒", cls: "is-warning" },
  info: { label: "信息", cls: "is-info" },
  pass: { label: "通过", cls: "is-pass" },
};

export function RightPanel({
  selectedComponent,
  selectedWire,
  report,
  autoCheck,
  focusedIssueId,
  dispatch,
}: RightPanelProps) {
  return (
    <aside className="bt-sidebar-right">
      {/* Top half: Selected component or wire inspector */}
      <div className="bt-panel-block bt-inspector">
        <div className="bt-panel-header">
          <span>属性与编辑</span>
        </div>

        {selectedComponent ? (
          <div className="bt-inspector-body">
            <div className="bt-inspector-title">
              {getComponentCatalogEntry(selectedComponent.type).name}
            </div>

            <div className="bt-field">
              <label>自定义标注（可选）</label>
              <input
                type="text"
                className="bt-input"
                placeholder="例如：车道红灯 / 下拉电阻"
                value={selectedComponent.label ?? ""}
                onChange={(e) =>
                  dispatch({
                    type: "UPDATE_COMPONENT_PROPS",
                    componentId: selectedComponent.id,
                    patch: { label: e.target.value },
                  })
                }
              />
            </div>

            {selectedComponent.type === "resistor" && (
              <div className="bt-field">
                <label>电阻阻值（当前：{formatOhms(selectedComponent.props.ohms)}）</label>
                <div className="bt-preset-row">
                  {[
                    { ohms: 220, text: "220Ω" },
                    { ohms: 10000, text: "10kΩ" },
                    { ohms: 1000, text: "1kΩ" },
                    { ohms: 47, text: "47Ω" },
                  ].map((p) => (
                    <button
                      key={p.ohms}
                      type="button"
                      className={`bt-mini-btn ${
                        selectedComponent.props.ohms === p.ohms ? "is-active" : ""
                      }`}
                      onClick={() =>
                        dispatch({
                          type: "UPDATE_COMPONENT_PROPS",
                          componentId: selectedComponent.id,
                          patch: { ohms: p.ohms },
                        })
                      }
                    >
                      {p.text}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={1}
                  max={10000000}
                  className="bt-input"
                  value={selectedComponent.props.ohms}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val) && val > 0) {
                      dispatch({
                        type: "UPDATE_COMPONENT_PROPS",
                        componentId: selectedComponent.id,
                        patch: { ohms: val },
                      });
                    }
                  }}
                />
                <div className="bt-band-preview">
                  <span className="bt-band-caption">4 色环对照：</span>
                  {ohmsTo4BandColors(selectedComponent.props.ohms).map((b, i) => (
                    <span
                      key={i}
                      className="bt-band-pill"
                      style={{
                        backgroundColor: b.hex,
                        color:
                          b.key === "yellow" || b.key === "white" || b.key === "gold"
                            ? "#0f172a"
                            : "#ffffff",
                      }}
                    >
                      {b.labelZh}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {selectedComponent.type === "led" && (
              <div className="bt-field">
                <label>LED 颜色</label>
                <div className="bt-preset-row">
                  {(
                    [
                      { id: "red", label: "红灯" },
                      { id: "yellow", label: "黄灯" },
                      { id: "green", label: "绿灯" },
                    ] as { id: LedColor; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`bt-mini-btn ${
                        selectedComponent.props.color === opt.id ? "is-active" : ""
                      }`}
                      onClick={() =>
                        dispatch({
                          type: "UPDATE_COMPONENT_PROPS",
                          componentId: selectedComponent.id,
                          patch: { ledColor: opt.id },
                        })
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedComponent.type === "rgb-led" && (
              <div className="bt-field">
                <label>引脚顺序（按实物调整）</label>
                <select
                  className="bt-select"
                  value={selectedComponent.props.pinOrder.join("-")}
                  onChange={(e) => {
                    const found = RGB_ORDER_PRESETS.find(
                      (p) => p.order.join("-") === e.target.value,
                    );
                    if (found) {
                      dispatch({
                        type: "UPDATE_COMPONENT_PROPS",
                        componentId: selectedComponent.id,
                        patch: { rgbPinOrder: found.order },
                      });
                    }
                  }}
                >
                  {RGB_ORDER_PRESETS.map((p) => (
                    <option key={p.order.join("-")} value={p.order.join("-")}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedComponent.type === "lm35" && (
              <div className="bt-field">
                <label>字样面朝向</label>
                <div className="bt-preset-row">
                  <button
                    type="button"
                    className={`bt-mini-btn ${
                      selectedComponent.props.facing === "front" ? "is-active" : ""
                    }`}
                    onClick={() =>
                      dispatch({
                        type: "UPDATE_COMPONENT_PROPS",
                        componentId: selectedComponent.id,
                        patch: { lm35Facing: "front" },
                      })
                    }
                  >
                    字样面朝自己（左 5V / 右 GND）
                  </button>
                  <button
                    type="button"
                    className={`bt-mini-btn ${
                      selectedComponent.props.facing === "back" ? "is-active" : ""
                    }`}
                    onClick={() =>
                      dispatch({
                        type: "UPDATE_COMPONENT_PROPS",
                        componentId: selectedComponent.id,
                        patch: { lm35Facing: "back" },
                      })
                    }
                  >
                    背面朝自己（左右翻转）
                  </button>
                </div>
              </div>
            )}

            {selectedComponent.type === "power-supply" && (
              <div className="bt-field">
                <label>外部电源类型（第 9 周规则检查依据）</label>
                <select
                  className="bt-select"
                  value={selectedComponent.props.supplyType}
                  onChange={(e) =>
                    dispatch({
                      type: "UPDATE_COMPONENT_PROPS",
                      componentId: selectedComponent.id,
                      patch: {
                        supplyType: e.target.value as ExternalSupplyType,
                      },
                    })
                  }
                >
                  <option value="regulated-5v">独立稳压约 5V 电源（推荐 ≥ 2A）</option>
                  <option value="battery-6xaa">6xAA 电池盒（课程禁止供舵机）</option>
                  <option value="battery-9v">9V 方块电池（课程禁止供舵机）</option>
                  <option value="other">其他非稳压电源</option>
                </select>
              </div>
            )}

            {selectedComponent.type === "servo" && (
              <div className="bt-field">
                <label>舵机三线颜色标注（可按实物调整）</label>
                {(
                  [
                    { key: "vcc", text: "电源 +" },
                    { key: "gnd", text: "地线 -" },
                    { key: "signal", text: "信号线" },
                  ] as const
                ).map((item) => (
                  <div key={item.key} className="bt-servo-color-row">
                    <span>{item.text}</span>
                    <select
                      className="bt-select-sm"
                      value={selectedComponent.props.wireColors[item.key]}
                      onChange={(e) =>
                        dispatch({
                          type: "UPDATE_COMPONENT_PROPS",
                          componentId: selectedComponent.id,
                          patch: {
                            servoWireColors: {
                              ...selectedComponent.props.wireColors,
                              [item.key]: e.target.value as WireColor,
                            },
                          },
                        })
                      }
                    >
                      {WIRE_COLOR_LIST.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}色
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}

            <div className="bt-action-row">
              <button
                type="button"
                className="bt-mini-btn"
                onClick={() => dispatch({ type: "ROTATE_SELECTED" })}
              >
                旋转 90° (R)
              </button>
              <button
                type="button"
                className="bt-mini-btn"
                onClick={() => dispatch({ type: "FLIP_SELECTED" })}
              >
                翻转 (F)
              </button>
              <button
                type="button"
                className="bt-mini-btn bt-danger-text"
                onClick={() => dispatch({ type: "DELETE_SELECTED" })}
              >
                删除
              </button>
            </div>
          </div>
        ) : selectedWire ? (
          <div className="bt-inspector-body">
            <div className="bt-inspector-title">杜邦线</div>
            <div className="bt-field">
              <label>导线颜色</label>
              <div className="bt-wire-palette">
                {WIRE_COLOR_LIST.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`bt-color-chip ${
                      selectedWire.color === c.id ? "is-active" : ""
                    }`}
                    onClick={() =>
                      dispatch({
                        type: "UPDATE_WIRE_PROPS",
                        wireId: selectedWire.id,
                        color: c.id,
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
            </div>

            <div className="bt-field">
              <label>导线文字标签（可选）</label>
              <input
                type="text"
                className="bt-input"
                placeholder="例如：共地线 / D13 信号"
                value={selectedWire.label ?? ""}
                onChange={(e) =>
                  dispatch({
                    type: "UPDATE_WIRE_PROPS",
                    wireId: selectedWire.id,
                    label: e.target.value,
                  })
                }
              />
            </div>

            <div className="bt-hint-box">
              拖动两端圆点可改接到其他孔；双击导线可增加弯曲控制点，双击控制点可删除。
            </div>

            <div className="bt-action-row">
              {selectedWire.controlPoints.length > 0 && (
                <button
                  type="button"
                  className="bt-mini-btn"
                  onClick={() =>
                    dispatch({
                      type: "SET_WIRE_CONTROL_POINTS",
                      wireId: selectedWire.id,
                      controlPoints: [],
                    })
                  }
                >
                  拉直导线
                </button>
              )}
              <button
                type="button"
                className="bt-mini-btn bt-danger-text"
                onClick={() => dispatch({ type: "DELETE_SELECTED" })}
              >
                删除导线
              </button>
            </div>
          </div>
        ) : (
          <div className="bt-inspector-empty">
            <div>点击画布上的元件或导线可编辑属性。</div>
            <ul>
              <li>直接从孔位按住拖向另一个孔即可磁吸连线。</li>
              <li>点击任一孔位可高亮整排相通孔与同一网络。</li>
              <li>选中 LED、电阻等软脚元件后，可拖动蓝色圆环单独弯折引脚。</li>
            </ul>
          </div>
        )}
      </div>

      {/* Bottom half: Wiring Check Report */}
      <div className="bt-panel-block bt-checker">
        <div className="bt-panel-header">
          <span>接线检查</span>
          <div className="bt-checker-controls">
            <label className="bt-inline-check">
              <input
                type="checkbox"
                checked={autoCheck}
                onChange={(e) =>
                  dispatch({
                    type: "SET_VIEW",
                    patch: { autoCheck: e.target.checked },
                  })
                }
              />
              <span>自动检查</span>
            </label>
            <button
              type="button"
              className="bt-mini-btn bt-check-now-btn"
              onClick={() => dispatch({ type: "RUN_MANUAL_CHECK" })}
            >
              检查接线
            </button>
          </div>
        </div>

        <div className="bt-summary-bar">
          <span className="bt-count-err">错误 {report.counts.error} 条</span>
          <span>·</span>
          <span className="bt-count-warn">提醒 {report.counts.warning} 条</span>
          <span>·</span>
          <span className="bt-count-info">信息 {report.counts.info} 条</span>
        </div>

        {report.counts.error === 0 && (
          <div className="bt-pass-banner">
            <div className="bt-pass-title">没有发现接线错误</div>
            <div className="bt-safety-note">
              软件检查不能代替通电前的人工核对，接线前请先拔掉 USB。
            </div>
          </div>
        )}

        <div className="bt-issues-list">
          {report.issues.length === 0 ? (
            <div className="bt-issues-empty">当前画布暂无待处理提示。</div>
          ) : (
            report.issues.map((issue) => {
              const meta = SEVERITY_META[issue.severity];
              const isFocused = focusedIssueId === issue.id;
              return (
                <button
                  key={issue.id}
                  type="button"
                  className={`bt-issue-card ${meta.cls} ${isFocused ? "is-focused" : ""}`}
                  onClick={() =>
                    dispatch({
                      type: "FOCUS_ISSUE",
                      issueId: isFocused ? null : issue.id,
                    })
                  }
                >
                  <div className="bt-issue-head">
                    <span className={`bt-issue-badge ${meta.cls}`}>
                      {meta.label} · {issue.ruleId}
                    </span>
                    <span className="bt-issue-locate">点击定位</span>
                  </div>
                  <div className="bt-issue-msg">{issue.message}</div>
                  {issue.suggestion && (
                    <div className="bt-issue-tip">建议：{issue.suggestion}</div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
