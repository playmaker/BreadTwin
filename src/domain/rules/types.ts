import type {
  BoardProfile,
  CheckIssue,
  CheckReport,
  CircuitDocument,
  ComponentId,
  CourseId,
  NodeId,
  RuleSeverity,
  WireId,
} from "../types";
import type { ConnectivityGraph } from "../connectivity/analyze";
import type { PowerView } from "./powerView";

export interface CoursePinExpectations {
  ledPins?: string[];
  rgbPins?: { R: string; G: string; B: string };
  buttonPins?: string[];
  buzzerPins?: string[];
  photodiodeAnalogPins?: string[];
  lm35AnalogPins?: string[];
  potentiometerAnalogPins?: string[];
  servoPins?: string[];
}

export interface CourseRuleContext {
  id: CourseId;
  title: string;
  requiresPwmPins?: boolean;
  expectedPins?: CoursePinExpectations;
}

export type IssueTarget = {
  severity?: RuleSeverity;
  suggestion?: string;
  componentIds?: ComponentId[];
  wireIds?: WireId[];
  nodeIds?: NodeId[];
};

export interface RuleIssueAdder {
  add: (ruleId: string, message: string, targets?: IssueTarget) => void;
}

export interface BoardRuleContext {
  readonly board: BoardProfile;
  readonly circuit: CircuitDocument;
  readonly graph: ConnectivityGraph;
  readonly nodeMap: ReadonlyMap<NodeId, import("../types").BoardNode>;
  readonly power: PowerView;
  readonly course: CourseRuleContext | undefined;
}

export type BoardRule = (ctx: BoardRuleContext, add: RuleIssueAdder) => void;

export interface AnalyzeAndCheckResult {
  graph: ConnectivityGraph;
  report: CheckReport;
}

export interface RuleCatalogEntry {
  severity: RuleSeverity;
  title: string;
  suggestion?: string;
}

export interface CheckOptions {
  course?: CourseRuleContext;
  boardRules?: readonly BoardRule[];
  ruleCatalog?: Readonly<Record<string, RuleCatalogEntry>>;
}

export type { CheckIssue, CheckReport };
