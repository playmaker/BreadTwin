import {
  boardId,
  nodeId,
  type BoardId,
  type BoardNode,
  type BoardProfile,
  type PinCapabilities,
} from "../types";
import { buildBreadboardNodes } from "./breadboardBuilder";

export const DFR0100_BOARD_ID: BoardId = boardId("dfr0100-uno-shield");

interface PinSpec {
  id: string;
  silkscreen: string;
  displayName: string;
  x: number;
  y: number;
  railGroupId?: string;
  capabilities?: PinCapabilities;
}

function makeBoardPin(spec: PinSpec): BoardNode {
  return {
    id: nodeId(spec.id),
    kind: "board-pin",
    silkscreen: spec.silkscreen,
    displayName: spec.displayName,
    x: spec.x,
    y: spec.y,
    maxConnections: 1,
    railGroupId: spec.railGroupId ?? spec.id,
    ...(spec.capabilities ? { capabilities: spec.capabilities } : {}),
  };
}

// Top header row (y = 110): real UNO R3 left-to-right pin order with gap between D8 and D7
const TOP_HEADER_Y = 110;
const TOP_LEFT_START_X = 170;
const TOP_RIGHT_START_X = 420;
const TOP_PITCH = 30;

const topLeftPins: PinSpec[] = [
  {
    id: "uno:AREF",
    silkscreen: "AREF",
    displayName: "扩展板 模拟参考 AREF",
    x: TOP_LEFT_START_X + 0 * TOP_PITCH,
    y: TOP_HEADER_Y,
  },
  {
    id: "uno:GND_TOP",
    silkscreen: "GND",
    displayName: "扩展板 GND (顶部排母)",
    x: TOP_LEFT_START_X + 1 * TOP_PITCH,
    y: TOP_HEADER_Y,
    railGroupId: "bus:GND",
    capabilities: { gnd: true },
  },
  {
    id: "uno:D13",
    silkscreen: "D13",
    displayName: "扩展板 数字 13",
    x: TOP_LEFT_START_X + 2 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, pinNumber: "13" },
  },
  {
    id: "uno:D12",
    silkscreen: "D12",
    displayName: "扩展板 数字 12",
    x: TOP_LEFT_START_X + 3 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, pinNumber: "12" },
  },
  {
    id: "uno:D11",
    silkscreen: "D11",
    displayName: "扩展板 数字 11 (~PWM)",
    x: TOP_LEFT_START_X + 4 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, pwm: true, pinNumber: "11" },
  },
  {
    id: "uno:D10",
    silkscreen: "D10",
    displayName: "扩展板 数字 10 (~PWM)",
    x: TOP_LEFT_START_X + 5 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, pwm: true, pinNumber: "10" },
  },
  {
    id: "uno:D9",
    silkscreen: "D9",
    displayName: "扩展板 数字 9 (~PWM)",
    x: TOP_LEFT_START_X + 6 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, pwm: true, pinNumber: "9" },
  },
  {
    id: "uno:D8",
    silkscreen: "D8",
    displayName: "扩展板 数字 8",
    x: TOP_LEFT_START_X + 7 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, pinNumber: "8" },
  },
];

const topRightPins: PinSpec[] = [
  {
    id: "uno:D7",
    silkscreen: "D7",
    displayName: "扩展板 数字 7",
    x: TOP_RIGHT_START_X + 0 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, pinNumber: "7" },
  },
  {
    id: "uno:D6",
    silkscreen: "D6",
    displayName: "扩展板 数字 6 (~PWM)",
    x: TOP_RIGHT_START_X + 1 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, pwm: true, pinNumber: "6" },
  },
  {
    id: "uno:D5",
    silkscreen: "D5",
    displayName: "扩展板 数字 5 (~PWM)",
    x: TOP_RIGHT_START_X + 2 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, pwm: true, pinNumber: "5" },
  },
  {
    id: "uno:D4",
    silkscreen: "D4",
    displayName: "扩展板 数字 4",
    x: TOP_RIGHT_START_X + 3 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, pinNumber: "4" },
  },
  {
    id: "uno:D3",
    silkscreen: "D3",
    displayName: "扩展板 数字 3 (~PWM)",
    x: TOP_RIGHT_START_X + 4 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, pwm: true, pinNumber: "3" },
  },
  {
    id: "uno:D2",
    silkscreen: "D2",
    displayName: "扩展板 数字 2",
    x: TOP_RIGHT_START_X + 5 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, pinNumber: "2" },
  },
  {
    id: "uno:D1",
    silkscreen: "D1",
    displayName: "扩展板 数字 1 (TX 串口)",
    x: TOP_RIGHT_START_X + 6 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, usbSerial: true, pinNumber: "1" },
  },
  {
    id: "uno:D0",
    silkscreen: "D0",
    displayName: "扩展板 数字 0 (RX 串口)",
    x: TOP_RIGHT_START_X + 7 * TOP_PITCH,
    y: TOP_HEADER_Y,
    capabilities: { digital: true, usbSerial: true, pinNumber: "0" },
  },
];

// Right-side DFR0100 Prototype Shield 5V (red) & GND (black) strips
const SHIELD_RAIL_Y_START = 275;
const SHIELD_RAIL_PITCH = 25;

const right5VPins: PinSpec[] = Array.from({ length: 5 }, (_, idx) => ({
  id: `shield:5V_${idx + 1}`,
  silkscreen: "5V",
  displayName: `扩展板 5V (右侧红排 ${idx + 1})`,
  x: 700,
  y: SHIELD_RAIL_Y_START + idx * SHIELD_RAIL_PITCH,
  railGroupId: "bus:5V",
  capabilities: { power5V: true },
}));

const rightGndPins: PinSpec[] = Array.from({ length: 5 }, (_, idx) => ({
  id: `shield:GND_${idx + 1}`,
  silkscreen: "GND",
  displayName: `扩展板 GND (右侧黑排 ${idx + 1})`,
  x: 726,
  y: SHIELD_RAIL_Y_START + idx * SHIELD_RAIL_PITCH,
  railGroupId: "bus:GND",
  capabilities: { gnd: true },
}));

// Bottom header row (y = 550): Power bank (7 pins) + Analog bank A0..A5 (6 pins)
const BOTTOM_HEADER_Y = 550;
const BOTTOM_POWER_START_X = 200;
const BOTTOM_ANALOG_START_X = 440;
const BOTTOM_PITCH = 32;

const bottomPowerPins: PinSpec[] = [
  {
    id: "uno:IOREF",
    silkscreen: "IOREF",
    displayName: "扩展板 IOREF",
    x: BOTTOM_POWER_START_X + 0 * BOTTOM_PITCH,
    y: BOTTOM_HEADER_Y,
  },
  {
    id: "uno:RESET",
    silkscreen: "RESET",
    displayName: "扩展板 复位 RESET",
    x: BOTTOM_POWER_START_X + 1 * BOTTOM_PITCH,
    y: BOTTOM_HEADER_Y,
  },
  {
    id: "uno:3V3",
    silkscreen: "3.3V",
    displayName: "扩展板 3.3V",
    x: BOTTOM_POWER_START_X + 2 * BOTTOM_PITCH,
    y: BOTTOM_HEADER_Y,
    railGroupId: "bus:3V3",
    capabilities: { power3V3: true },
  },
  {
    id: "uno:5V",
    silkscreen: "5V",
    displayName: "扩展板 5V (底部电源排)",
    x: BOTTOM_POWER_START_X + 3 * BOTTOM_PITCH,
    y: BOTTOM_HEADER_Y,
    railGroupId: "bus:5V",
    capabilities: { power5V: true },
  },
  {
    id: "uno:GND_PWR1",
    silkscreen: "GND",
    displayName: "扩展板 GND (底部电源排 1)",
    x: BOTTOM_POWER_START_X + 4 * BOTTOM_PITCH,
    y: BOTTOM_HEADER_Y,
    railGroupId: "bus:GND",
    capabilities: { gnd: true },
  },
  {
    id: "uno:GND_PWR2",
    silkscreen: "GND",
    displayName: "扩展板 GND (底部电源排 2)",
    x: BOTTOM_POWER_START_X + 5 * BOTTOM_PITCH,
    y: BOTTOM_HEADER_Y,
    railGroupId: "bus:GND",
    capabilities: { gnd: true },
  },
  {
    id: "uno:VIN",
    silkscreen: "VIN",
    displayName: "扩展板 外部输入 VIN",
    x: BOTTOM_POWER_START_X + 6 * BOTTOM_PITCH,
    y: BOTTOM_HEADER_Y,
    railGroupId: "bus:VIN",
    capabilities: { vin: true },
  },
];

const bottomAnalogPins: PinSpec[] = Array.from({ length: 6 }, (_, idx) => ({
  id: `uno:A${idx}`,
  silkscreen: `A${idx}`,
  displayName: `扩展板 模拟 A${idx}`,
  x: BOTTOM_ANALOG_START_X + idx * BOTTOM_PITCH,
  y: BOTTOM_HEADER_Y,
  capabilities: { analog: true, digital: true, pinNumber: `A${idx}` },
}));

const miniBreadboardNodes = buildBreadboardNodes({
  idPrefix: "bb",
  labelPrefix: "迷你面包板",
  originX: 220,
  topOriginY: 204,
  bottomOriginY: 358,
  pitch: 22,
  cols: 17,
  rowsPerHalf: 5,
  hasPowerRails: false,
});

const allNodes: readonly BoardNode[] = [
  ...topLeftPins.map(makeBoardPin),
  ...topRightPins.map(makeBoardPin),
  ...right5VPins.map(makeBoardPin),
  ...rightGndPins.map(makeBoardPin),
  ...bottomPowerPins.map(makeBoardPin),
  ...bottomAnalogPins.map(makeBoardPin),
  ...miniBreadboardNodes,
];

export const DFR0100_UNO_SHIELD: BoardProfile = {
  id: DFR0100_BOARD_ID,
  name: "DFR0100 UNO R3 + 扩展板 + 170 孔迷你面包板",
  description:
    "Arduino UNO R3 搭配 DFRobot Prototype Shield 与居中 170 孔迷你面包板（17 列 × 上下各 5 行，无侧边电源轨）。",
  logicVoltage: 5,
  viewport: {
    width: 1120,
    height: 680,
  },
  miniBreadboard: {
    cols: 17,
    rowsPerHalf: 5,
    hasPowerRails: false,
  },
  nodes: allNodes,
  visual: {
    unoPcb: { x: 70, y: 70, width: 700, height: 520, rx: 14 },
    usbPort: { x: 34, y: 148, width: 56, height: 78, rx: 4 },
    dcJack: { x: 40, y: 468, width: 56, height: 66, rx: 4 },
    shieldPcb: { x: 100, y: 84, width: 656, height: 492, rx: 10 },
    headerBanks: [
      {
        id: "bank-top-high",
        label: "DIGITAL (AREF / GND / D13–D8)",
        rect: { x: 154, y: 96, width: 242, height: 28, rx: 4 },
        color: "black",
        orientation: "horizontal",
        labelPosition: "top",
      },
      {
        id: "bank-top-low",
        label: "DIGITAL (D7–D0 / TX·RX)",
        rect: { x: 404, y: 96, width: 242, height: 28, rx: 4 },
        color: "black",
        orientation: "horizontal",
        labelPosition: "top",
      },
      {
        id: "bank-right-5v",
        label: "5V",
        rect: { x: 688, y: 261, width: 24, height: 128, rx: 4 },
        color: "red",
        orientation: "vertical",
        labelPosition: "top",
      },
      {
        id: "bank-right-gnd",
        label: "GND",
        rect: { x: 714, y: 261, width: 24, height: 128, rx: 4 },
        color: "black",
        orientation: "vertical",
        labelPosition: "top",
      },
      {
        id: "bank-bottom-power",
        label: "POWER",
        rect: { x: 184, y: 536, width: 224, height: 28, rx: 4 },
        color: "black",
        orientation: "horizontal",
        labelPosition: "bottom",
      },
      {
        id: "bank-bottom-analog",
        label: "ANALOG IN (A0–A5)",
        rect: { x: 424, y: 536, width: 192, height: 28, rx: 4 },
        color: "blue",
        orientation: "horizontal",
        labelPosition: "bottom",
      },
    ],
    breadboard: {
      body: { x: 196, y: 178, width: 400, height: 294, rx: 8 },
      trench: { x: 196, y: 306, width: 400, height: 38, rx: 3 },
      columnLabelsY: { top: 191, bottom: 463 },
      rowLabelsX: 206,
    },
    workbenchZone: {
      rect: { x: 800, y: 70, width: 290, height: 520, rx: 12 },
      label: "板外工作台",
      hint: "放置舵机、外部 5V 电源等外设",
    },
    silkscreenLabels: [
      {
        text: "DFR0100 UNO R3 + PROTOTYPE SHIELD",
        x: 118,
        y: 162,
        size: 11,
        anchor: "start",
        weight: "bold",
      },
      {
        text: "USB",
        x: 62,
        y: 191,
        size: 11,
        anchor: "middle",
        weight: "bold",
      },
      {
        text: "DC",
        x: 68,
        y: 505,
        size: 11,
        anchor: "middle",
        weight: "bold",
      },
      {
        text: "170 孔迷你面包板（无侧边电源轨）",
        x: 396,
        y: 492,
        size: 11,
        anchor: "middle",
      },
      {
        text: "扩展电源排",
        x: 713,
        y: 410,
        size: 10,
        anchor: "middle",
      },
    ],
  },
};
