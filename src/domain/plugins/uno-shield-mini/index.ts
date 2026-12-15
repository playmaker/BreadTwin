import { DFR0100_UNO_SHIELD } from "./profile";
import { UNO_RULE_CATALOG, unoRules } from "./rules";
import { DFR0100_COURSES } from "./courses";
import { UNO_TEST_CIRCUITS } from "./testCircuits";
import type { BoardPlugin } from "../types";

export const unoShieldMiniPlugin: BoardPlugin = {
  profile: DFR0100_UNO_SHIELD,
  boardRules: unoRules,
  ruleCatalog: UNO_RULE_CATALOG,
  courses: DFR0100_COURSES,
  testCircuits: UNO_TEST_CIRCUITS,
};

export default unoShieldMiniPlugin;
