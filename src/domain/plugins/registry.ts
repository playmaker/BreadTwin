import type { BoardId, BoardProfile } from "../types";
import type { BoardPlugin } from "./types";

export type {
  BoardPlugin,
  BoardRuleCatalogEntry,
  CourseExperiment,
  ExpectedRule,
  NamedTestCircuit,
} from "./types";
export type {
  BoardRule,
  BoardRuleContext,
  CoursePinExpectations,
  CourseRuleContext,
  IssueTarget,
  RuleIssueAdder,
} from "../rules/types";

const PLUGIN_MATCHER = import.meta.glob<{ default: BoardPlugin }>("./*/index.ts", {
  eager: true,
});

const PLUGIN_ORDER = ["uno-shield-mini"];

function loadPlugins(): BoardPlugin[] {
  return Object.values(PLUGIN_MATCHER)
    .map((m) => m.default)
    .sort((a, b) => {
      const ia = PLUGIN_ORDER.indexOf(a.profile.id);
      const ib = PLUGIN_ORDER.indexOf(b.profile.id);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.profile.id.localeCompare(b.profile.id);
    });
}

export const BOARD_PLUGINS: readonly BoardPlugin[] = loadPlugins();

export const DEFAULT_BOARD_ID: BoardId = BOARD_PLUGINS[0]!.profile.id;

const PLUGIN_BY_LAYOUT = new Map<string, BoardPlugin>();
for (const plugin of BOARD_PLUGINS) {
  PLUGIN_BY_LAYOUT.set(plugin.profile.id, plugin);
  for (const legacy of plugin.legacyLayoutIds ?? []) PLUGIN_BY_LAYOUT.set(legacy, plugin);
}

const PROFILE_BY_LAYOUT = new Map<string, BoardProfile>();
for (const plugin of BOARD_PLUGINS) {
  PROFILE_BY_LAYOUT.set(plugin.profile.id, plugin.profile);
  for (const legacy of plugin.legacyLayoutIds ?? []) PROFILE_BY_LAYOUT.set(legacy, plugin.profile);
}

export function getBoardPlugin(id: BoardId | string | null | undefined): BoardPlugin | undefined {
  if (!id) return undefined;
  return PLUGIN_BY_LAYOUT.get(id);
}

export function getBoardProfile(id: BoardId | string | null | undefined): BoardProfile | undefined {
  if (!id) return undefined;
  return PROFILE_BY_LAYOUT.get(id);
}

export function listBoardProfiles(): readonly BoardProfile[] {
  return BOARD_PLUGINS.map((p) => p.profile);
}

export function getBoardCheckOptions(layoutId: BoardId | string | null | undefined): Pick<import("../rules/types").CheckOptions, "boardRules" | "ruleCatalog"> {
  const plugin = getBoardPlugin(layoutId);
  return { boardRules: plugin?.boardRules, ruleCatalog: plugin?.ruleCatalog };
}

export function listCourses(): readonly import("./types").CourseExperiment[] {
  return BOARD_PLUGINS.flatMap((p) => p.courses ?? []);
}

export function getCourseById(id: string | null | undefined): import("./types").CourseExperiment | undefined {
  if (!id) return undefined;
  return listCourses().find((c) => c.id === id);
}

export function listTestCircuits(): readonly import("./types").NamedTestCircuit[] {
  return BOARD_PLUGINS.flatMap((p) => p.testCircuits ?? []);
}

export { buildBreadboardNodes } from "./breadboardBuilder";
export { getNodeById, findNodesBySilkscreen } from "./nodeLookup";
