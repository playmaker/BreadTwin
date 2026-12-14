export interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: readonly { key: string; desc: string }[] = [
  { key: "V", desc: "切换到选择 / 拖动模式" },
  { key: "W", desc: "切换到磁吸接线模式（点两点或按住拖动连线）" },
  { key: "R", desc: "将选中元件顺时针旋转 90°" },
  { key: "F", desc: "翻转选中两脚元件极性，或切换 LM35 正反面" },
  { key: "Delete / Backspace", desc: "删除选中的元件或导线" },
  { key: "Cmd+Z / Ctrl+Z", desc: "撤销上一步操作（最多保留 100 步）" },
  { key: "Cmd+Shift+Z", desc: "重做操作" },
  { key: "Cmd+C / Cmd+V", desc: "复制与粘贴选中元件" },
  { key: "双击导线", desc: "在导线中间添加一个弯曲控制点" },
  { key: "双击导线控制点", desc: "删除该弯曲控制点" },
  { key: "拖动软脚圆环", desc: "单独弯折 LED、电阻、蜂鸣器或光敏二极管的某一只引脚" },
  { key: "空格 + 拖动 / 双指滑动", desc: "平移画布" },
  { key: "Cmd + 滚轮 / 捏合", desc: "缩放画布" },
  { key: "Esc", desc: "取消当前接线/放置状态或清空选中" },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;
  return (
    <div className="bt-modal-backdrop" onClick={onClose}>
      <div
        className="bt-modal"
        role="dialog"
        aria-label="快捷键与操作指南"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bt-modal-header">
          <h3>快捷键与操作指南</h3>
          <button type="button" className="bt-btn-ghost" onClick={onClose}>
            关闭
          </button>
        </div>
        <div className="bt-shortcut-list">
          {SHORTCUTS.map((s) => (
            <div key={s.key} className="bt-shortcut-row">
              <kbd className="bt-kbd">{s.key}</kbd>
              <span>{s.desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
