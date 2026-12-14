import { parseProjectJson, serializeProject } from "../domain/schema/projectSchema";
import type { CircuitDocument } from "../domain/types";

const DRAFT_KEY = "breadtwin.draft.v1";
const CUSTOM_REF_KEY = "breadtwin.customRef.v1";
const PREFS_KEY = "breadtwin.prefs.v1";

export interface StoredPreferences {
  showLabels: boolean;
  showAllNets: boolean;
  autoCheck: boolean;
}

export function loadDraft(): CircuitDocument | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = parseProjectJson(raw);
    return parsed.ok ? parsed.document : null;
  } catch {
    return null;
  }
}

export function saveDraft(doc: CircuitDocument): void {
  try {
    window.localStorage.setItem(DRAFT_KEY, serializeProject(doc));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function clearLocalDraft(): void {
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadCustomReference(): CircuitDocument | null {
  try {
    const raw = window.localStorage.getItem(CUSTOM_REF_KEY);
    if (!raw) return null;
    const parsed = parseProjectJson(raw);
    return parsed.ok ? parsed.document : null;
  } catch {
    return null;
  }
}

export function saveCustomReference(doc: CircuitDocument): void {
  try {
    window.localStorage.setItem(CUSTOM_REF_KEY, serializeProject(doc));
  } catch {
    // Ignore storage errors
  }
}

export function loadPreferences(): Partial<StoredPreferences> {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const obj = JSON.parse(raw) as Record<string, unknown>;
    return {
      ...(typeof obj.showLabels === "boolean" ? { showLabels: obj.showLabels } : {}),
      ...(typeof obj.showAllNets === "boolean" ? { showAllNets: obj.showAllNets } : {}),
      ...(typeof obj.autoCheck === "boolean" ? { autoCheck: obj.autoCheck } : {}),
    };
  } catch {
    return {};
  }
}

export function savePreferences(prefs: StoredPreferences): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}
