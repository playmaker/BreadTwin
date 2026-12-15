import type { BoardProfile, CircuitDocument, CourseId } from "../types";
import type { BoardRule, CoursePinExpectations, CourseRuleContext, RuleCatalogEntry } from "../rules/types";

export interface CoursePinRow {
  component: string;
  pin: string;
  target: string;
  note?: string;
}

export interface CourseExperiment {
  id: CourseId;
  weekLabel: string;
  title: string;
  summary: string;
  componentsList: readonly string[];
  pinMap: readonly CoursePinRow[];
  wiringTips: readonly string[];
  ruleContext: CourseRuleContext;
  referenceCircuit: CircuitDocument;
}

export type ExpectedRule = { ruleId: string; severity: "error" | "warning" | "info" | "pass" };

export interface NamedTestCircuit {
  id: string;
  name: string;
  description: string;
  document: CircuitDocument;
  expected: readonly ExpectedRule[];
}

export interface BoardPlugin {
  readonly profile: BoardProfile;
  readonly boardRules?: readonly BoardRule[];
  readonly ruleCatalog?: Readonly<Record<string, RuleCatalogEntry>>;
  readonly courses?: readonly CourseExperiment[];
  readonly testCircuits?: readonly NamedTestCircuit[];
  readonly legacyLayoutIds?: readonly string[];
}

export type { BoardRule, CoursePinExpectations, CourseRuleContext, RuleCatalogEntry as BoardRuleCatalogEntry };
