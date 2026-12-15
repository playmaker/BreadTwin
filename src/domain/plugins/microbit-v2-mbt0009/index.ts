import { MICROBIT_MBT0009 } from "./profile";
import { MICROBIT_RULE_CATALOG, microbitRules } from "./rules";
import { MICROBIT_TEST_CIRCUITS } from "./testCircuits";
import type { BoardPlugin } from "../types";

export const microbitMbt0009Plugin: BoardPlugin = {
  profile: MICROBIT_MBT0009,
  boardRules: microbitRules,
  ruleCatalog: MICROBIT_RULE_CATALOG,
  courses: [],
  testCircuits: MICROBIT_TEST_CIRCUITS,
};

export default microbitMbt0009Plugin;
