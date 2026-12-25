import { parseAndValidateSave, serializeSave } from "./save.js";

export const AUTOSAVE_STORAGE_KEY = "etxeak-autosave-v1";
export const AUTOSAVE_SEASONS = ["Spring", "Summer", "Autumn", "Winter"];

export function resolveAutosaveStorage(explicitStorage = undefined) {
  if (explicitStorage !== undefined) {
    return explicitStorage &&
      typeof explicitStorage.getItem === "function" &&
      typeof explicitStorage.setItem === "function"
      ? explicitStorage
      : null;
  }
  try {
    const storage = globalThis?.localStorage;
    if (
      storage &&
      typeof storage.getItem === "function" &&
      typeof storage.setItem === "function"
    ) {
      return storage;
    }
  } catch {
    return null;
  }
  return null;
}

export function formatAutosaveSummaryLabel(summary) {
  if (!summary) return "";
  const season = AUTOSAVE_SEASONS[summary.seasonIndex] ?? "Spring";
  return `${summary.familyName} · ${season} ${summary.year}`;
}

export function saveAutosave(state, storage = undefined, meta = {}) {
  if (!state || typeof state !== "object") {
    return {
      ok: false,
      message: "No active game to autosave."
    };
  }

  const target = resolveAutosaveStorage(storage);
  if (!target) {
    return {
      ok: false,
      unavailable: true,
      message: "Browser storage is unavailable. Progress will not persist on reload; use Export save for a backup."
    };
  }

  const savedAt = meta.exportedAt ?? new Date().toISOString();
  let serialized;
  try {
    serialized = serializeSave(state, { exportedAt: savedAt, pretty: false });
  } catch {
    return {
      ok: false,
      writeFailed: true,
      message: "Could not serialize the current game for autosave. Use Export save for a backup."
    };
  }

  try {
    target.setItem(AUTOSAVE_STORAGE_KEY, serialized);
  } catch {
    return {
      ok: false,
      writeFailed: true,
      message: "Browser storage is full or blocked; autosave failed. Use Export save to keep a backup."
    };
  }

  return {
    ok: true,
    savedAt,
    summary: {
      familyName: state.familyName,
      year: state.date?.year ?? 1100,
      seasonIndex: state.date?.seasonIndex ?? 0
    }
  };
}

export function loadAutosave(storage = undefined) {
  const target = resolveAutosaveStorage(storage);
  if (!target) {
    return {
      ok: false,
      unavailable: true,
      missing: true,
      message: "Browser storage is unavailable. Manual JSON export/import remains available."
    };
  }

  let raw = null;
  try {
    raw = target.getItem(AUTOSAVE_STORAGE_KEY);
  } catch {
    return {
      ok: false,
      unavailable: true,
      missing: true,
      message: "Could not read browser storage. Manual JSON export/import remains available."
    };
  }

  if (typeof raw !== "string" || !raw.trim()) {
    return {
      ok: false,
      missing: true
    };
  }

  const parsed = parseAndValidateSave(raw);
  if (!parsed.ok) {
    return {
      ok: false,
      corrupt: true,
      message: `Saved autosave could not be restored (${parsed.message}). You can still start a new game or load an exported save.`
    };
  }

  return {
    ok: true,
    state: parsed.state,
    summary: parsed.summary
  };
}

export function clearAutosave(storage = undefined) {
  const target = resolveAutosaveStorage(storage);
  if (!target) {
    return { ok: false, unavailable: true };
  }
  try {
    if (typeof target.removeItem === "function") {
      target.removeItem(AUTOSAVE_STORAGE_KEY);
    } else {
      target.setItem(AUTOSAVE_STORAGE_KEY, "");
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export function inspectAutosave(storage = undefined) {
  const loaded = loadAutosave(storage);
  if (loaded.ok) {
    return {
      hasSave: true,
      corrupt: false,
      unavailable: false,
      summary: loaded.summary,
      label: formatAutosaveSummaryLabel(loaded.summary),
      message: null
    };
  }
  return {
    hasSave: false,
    corrupt: Boolean(loaded.corrupt),
    unavailable: Boolean(loaded.unavailable),
    summary: null,
    label: "",
    message: loaded.message ?? null
  };
}
