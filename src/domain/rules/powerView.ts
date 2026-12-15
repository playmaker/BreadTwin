import type { BoardProfile } from "../types";
import type {
  BoardPowerIdentity,
  PowerIdentity,
  SignalIdentity,
} from "../connectivity/analyze";

import type { SignalKind } from "../types";

export type BoardPowerRole = "logic" | "aux" | "gnd";

export interface RuleText {
  readonly controller: string;
  readonly shield: string;
  readonly logic: string;
  readonly aux: string;
  readonly gnd: string;
  readonly pin: (silkscreen: string) => string;
  readonly controllerGnd: string;
  readonly shieldGnd: string;
}

export interface PowerView {
  readonly text: RuleText;
  readonly isLogic: (id: PowerIdentity) => boolean;
  readonly isAux: (id: PowerIdentity) => boolean;
  readonly isBoardGnd: (id: PowerIdentity) => boolean;
  readonly isGround: (id: PowerIdentity) => boolean;
  readonly isExtPos: (id: PowerIdentity) => boolean;
  readonly isExtNeg: (id: PowerIdentity) => boolean;
  readonly isBoardPower: (id: PowerIdentity) => boolean;
  readonly isAnyPower: (id: PowerIdentity) => boolean;
  readonly isSignal: (id: PowerIdentity) => boolean;
  readonly boardPower: (
    identities: readonly PowerIdentity[],
    role: BoardPowerRole,
  ) => BoardPowerIdentity | undefined;
  readonly extPos: (identities: readonly PowerIdentity[]) => Extract<PowerIdentity, { kind: "ext-pos" }>[];
  readonly extNeg: (identities: readonly PowerIdentity[]) => Extract<PowerIdentity, { kind: "ext-neg" }>[];
  readonly signals: (identities: readonly PowerIdentity[]) => SignalIdentity[];
  readonly signalsOf: (
    identities: readonly PowerIdentity[],
    kind: SignalKind,
  ) => SignalIdentity[];
  readonly hasAux: boolean;
}

function roleOf(id: PowerIdentity): BoardPowerRole | undefined {
  return id.kind === "board-power" ? id.role : undefined;
}

export function createPowerView(board: BoardProfile): PowerView {
  const text: RuleText = {
    controller: board.controllerName,
    shield: board.shieldName,
    logic: board.powerNames.logic,
    aux: board.powerNames.aux ?? "",
    gnd: board.powerNames.gnd,
    pin: (silkscreen) => silkscreen,
    controllerGnd: `${board.controllerName} 的 ${board.powerNames.gnd}`,
    shieldGnd: `${board.shieldName} ${board.powerNames.gnd}`,
  };

  const isLogic = (id: PowerIdentity) => roleOf(id) === "logic";
  const isAux = (id: PowerIdentity) => roleOf(id) === "aux";
  const isBoardGnd = (id: PowerIdentity) => roleOf(id) === "gnd";
  const isExtPos = (id: PowerIdentity) => id.kind === "ext-pos";
  const isExtNeg = (id: PowerIdentity) => id.kind === "ext-neg";
  const isSignal = (id: PowerIdentity) => id.kind === "signal";

  return {
    text,
    hasAux: board.powerNames.aux !== undefined,
    isLogic,
    isAux,
    isBoardGnd,
    isGround: (id) => isBoardGnd(id) || isExtNeg(id),
    isExtPos,
    isExtNeg,
    isBoardPower: (id) => id.kind === "board-power",
    isAnyPower: (id) => isLogic(id) || isAux(id) || isExtPos(id),
    isSignal,
    boardPower: (identities, role) =>
      identities.find(
        (id): id is BoardPowerIdentity =>
          id.kind === "board-power" && id.role === role,
      ),
    extPos: (identities) =>
      identities.filter((id): id is Extract<PowerIdentity, { kind: "ext-pos" }> => id.kind === "ext-pos"),
    extNeg: (identities) =>
      identities.filter((id): id is Extract<PowerIdentity, { kind: "ext-neg" }> => id.kind === "ext-neg"),
    signals: (identities) =>
      identities.filter((id): id is SignalIdentity => id.kind === "signal"),
    signalsOf: (identities, kind) =>
      identities.filter(
        (id): id is SignalIdentity => id.kind === "signal" && id.signals.includes(kind),
      ),
  };
}
