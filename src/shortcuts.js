/**
 * Discoverable, remappable shortcut manager for Etxeak (#114).
 * - Safe on both QWERTY and German QWERTZ (period `.` for Next Season, `?` / `F1` for Shortcuts).
 * - Never fires on held keys (`event.repeat === true`), inside inputs/textareas/selects/contenteditable,
 *   or when single-key shortcuts are disabled, or when a blocking modal is open (except Escape).
 * - Never overrides browser/OS modifiers (`ctrlKey`, `metaKey`, `altKey`).
 */

export const SHORTCUTS_STORAGE_KEY = "etxeak-shortcuts-v1";

export const SHORTCUT_ACTIONS = Object.freeze([
  { id: "nextYear", label: "Next year (4 seasons, no hold-repeat)", defaultKey: "n", group: "Time", allowRepeat: false },
  { id: "nextSeason", label: "Next season (single step, no hold-repeat)", defaultKey: ".", group: "Time", allowRepeat: false },
  { id: "togglePause", label: "Pause / Play season timer", defaultKey: "p", group: "Time" },
  { id: "openFamily", label: "Family & Households", defaultKey: "f", group: "Panels" },
  { id: "openBuild", label: "Build Menu", defaultKey: "b", group: "Panels" },
  { id: "startRoad", label: "Place Two-Point Road", defaultKey: "r", group: "Map & Build" },
  { id: "toggleTrade", label: "Commerce / Trade", defaultKey: "t", group: "Panels" },
  { id: "openVoyages", label: "Eras & Voyages Roadmap", defaultKey: "v", group: "Panels" },
  { id: "openChronicle", label: "Chronicle & Timeline", defaultKey: "c", group: "Panels" },
  { id: "openSave", label: "Save & Export Menu", defaultKey: "s", group: "Panels" },
  { id: "openGuide", label: "In-Game Guide", defaultKey: "g", group: "Help & Audio" },
  { id: "toggleMute", label: "Mute / Unmute Audio", defaultKey: "m", group: "Help & Audio" },
  { id: "recenterHome", label: "Recenter Map on Founding Etxe", defaultKey: "h", group: "Map & Build" },
  { id: "openShortcuts", label: "Show Keyboard Shortcuts", defaultKey: "?", group: "Help & Audio" }
]);

export const RESERVED_KEYS = new Set([
  "escape",
  "tab",
  "enter",
  "shift",
  "control",
  "alt",
  "meta",
  "arrowup",
  "arrowdown",
  "arrowleft",
  "arrowright"
]);

function resolveStorage(explicitStorage = undefined) {
  if (explicitStorage !== undefined) {
    return explicitStorage &&
      typeof explicitStorage.getItem === "function" &&
      typeof explicitStorage.setItem === "function"
      ? explicitStorage
      : null;
  }
  try {
    const s = globalThis?.localStorage;
    return s && typeof s.getItem === "function" && typeof s.setItem === "function" ? s : null;
  } catch {
    return null;
  }
}

export function defaultShortcutBindings() {
  return Object.fromEntries(SHORTCUT_ACTIONS.map((a) => [a.id, a.defaultKey]));
}

export function loadShortcutPrefs(storage = undefined) {
  const defaults = defaultShortcutBindings();
  const target = resolveStorage(storage);
  if (!target) return { singleKeyEnabled: true, bindings: defaults };
  try {
    const raw = target.getItem(SHORTCUTS_STORAGE_KEY);
    if (!raw) return { singleKeyEnabled: true, bindings: defaults };
    const parsed = JSON.parse(raw);
    return {
      singleKeyEnabled: parsed.singleKeyEnabled !== false,
      bindings: { ...defaults, ...(parsed.bindings || {}) }
    };
  } catch {
    return { singleKeyEnabled: true, bindings: defaults };
  }
}

export function saveShortcutPrefs(prefs, storage = undefined) {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    target.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}

export function normalizeKey(key) {
  if (!key) return "";
  if (key === " ") return "space";
  return String(key).toLowerCase();
}

export function remapShortcutBinding(prefs, actionId, rawKey, modifiers = {}) {
  const k = normalizeKey(rawKey);
  if (!k || RESERVED_KEYS.has(k) || modifiers.ctrlKey || modifiers.metaKey || modifiers.altKey) {
    return { ok: false, reason: "reserved_or_modifier", prefs };
  }
  const nextBindings = { ...defaultShortcutBindings(), ...(prefs?.bindings || {}) };
  for (const action of SHORTCUT_ACTIONS) {
    if (action.id !== actionId && normalizeKey(nextBindings[action.id]) === k) {
      nextBindings[action.id] = "";
    }
  }
  nextBindings[actionId] = k;
  return {
    ok: true,
    key: k,
    prefs: {
      singleKeyEnabled: prefs?.singleKeyEnabled !== false,
      bindings: nextBindings
    }
  };
}

export function shouldIgnoreShortcutEvent(event) {
  if (!event) return true;
  if (event.ctrlKey || event.metaKey || event.altKey) return true;
  const target = event.target;
  if (target) {
    if (typeof target.closest === "function" && target.closest("input, textarea, select, [contenteditable]")) {
      return true;
    }
    const tag = String(target.tagName ?? "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) {
      return true;
    }
  }
  return false;
}

export function createShortcutManager({
  handlers = {},
  storage = undefined,
  isModalOpen = () => false,
  isMapFocused = () => false,
  onPanMap = null,
  onZoomMap = null,
  onEscape = null,
  onChange = null
} = {}) {
  let prefs = loadShortcutPrefs(storage);
  let modalEl = null;
  let capturingActionId = null;
  let lastTriggerEl = null;

  function getBinding(actionId) {
    return prefs.bindings[actionId] ?? SHORTCUT_ACTIONS.find((a) => a.id === actionId)?.defaultKey ?? "";
  }

  function closeModal({ restoreFocus = true } = {}) {
    capturingActionId = null;
    if (modalEl) {
      modalEl.remove();
      modalEl = null;
    }
    if (restoreFocus && lastTriggerEl && document.contains(lastTriggerEl)) {
      lastTriggerEl.focus({ preventScroll: true });
    }
  }

  function openModal(triggerEl = null) {
    closeModal({ restoreFocus: false });
    if (triggerEl) lastTriggerEl = triggerEl;
    else if (document.activeElement && document.activeElement !== document.body) {
      lastTriggerEl = document.activeElement;
    }

    const backdrop = document.createElement("div");
    backdrop.className = "shortcuts-backdrop";
    backdrop.id = "shortcuts-modal";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "shortcuts-title");

    backdrop.innerHTML = `
      <div class="shortcuts-modal">
        <div class="shortcuts-head">
          <div>
            <div class="help-kicker">KEYBOARD &amp; REMAPPER · QWERTY &amp; QWERTZ</div>
            <h2 id="shortcuts-title" class="guide-title">Keyboard Shortcuts</h2>
          </div>
          <button type="button" id="shortcuts-close" class="help-close-btn" aria-label="Close shortcuts">×</button>
        </div>
        <div class="shortcuts-bar">
          <label class="shortcuts-toggle-label">
            <input id="shortcuts-single-key-toggle" type="checkbox" ${prefs.singleKeyEnabled ? "checked" : ""} />
            <span>Enable single-key shortcuts (disabled while typing or holding keys)</span>
          </label>
          <button type="button" id="shortcuts-reset" class="shortcuts-reset-btn">Reset Defaults</button>
        </div>
        <div class="shortcuts-body">
          <div class="kbd-tester">
            <strong>QWERTY &amp; German QWERTZ Safety Verified:</strong>
            <span><code>.</code> advances 1 season (identical unshifted key on QWERTY &amp; QWERTZ; <code>event.repeat</code> blocked). <code>?</code> (<code>Shift+/</code> QWERTY or <code>Shift+ß</code> QWERTZ) and <code>F1</code> open this sheet. <code>Arrow</code> keys pan when map is focused; <code>+/-</code> zoom; <code>Esc</code> cancels &amp; restores focus.</span>
            <input id="shortcuts-typing-test" type="text" placeholder="Type . f b r here to verify shortcuts are suppressed while typing..." aria-label="Typing safety test field" />
            <div id="shortcuts-status" aria-live="polite" class="kbd-probe-status">Status: ready</div>
          </div>
          <div id="shortcuts-list" class="shortcuts-list"></div>
        </div>
      </div>
    `;

    const listEl = backdrop.querySelector("#shortcuts-list");
    const statusEl = backdrop.querySelector("#shortcuts-status");

    function renderRows() {
      listEl.innerHTML = SHORTCUT_ACTIONS.map((a) => {
        const key = getBinding(a.id);
        const isCap = capturingActionId === a.id;
        return `
          <div class="shortcut-row">
            <div>
              <div class="shortcut-row-title">${a.label}</div>
              <div class="shortcut-row-meta">${a.group}${a.id === "nextSeason" ? " · Hold-repeat blocked" : ""}</div>
            </div>
            <button type="button" class="shortcut-remap${isCap ? " is-capturing" : ""}" data-remap-action="${a.id}">
              ${isCap ? "Press key..." : (key ? key.toUpperCase() : "UNBOUND")}
            </button>
          </div>
        `;
      }).join("");

      listEl.querySelectorAll("[data-remap-action]").forEach((btn) => {
        btn.addEventListener("click", () => {
          capturingActionId = btn.dataset.remapAction;
          statusEl.textContent = `Listening for new key for "${capturingActionId}" (Esc cancels)...`;
          renderRows();
        });
      });
    }

    backdrop.querySelector("#shortcuts-single-key-toggle").addEventListener("change", (e) => {
      prefs.singleKeyEnabled = e.target.checked;
      saveShortcutPrefs(prefs, storage);
      statusEl.textContent = `Single-key shortcuts ${prefs.singleKeyEnabled ? "ENABLED" : "DISABLED"}.`;
      onChange?.(prefs);
    });

    backdrop.querySelector("#shortcuts-reset").addEventListener("click", () => {
      prefs = {
        singleKeyEnabled: true,
        bindings: defaultShortcutBindings()
      };
      saveShortcutPrefs(prefs, storage);
      backdrop.querySelector("#shortcuts-single-key-toggle").checked = true;
      capturingActionId = null;
      statusEl.textContent = "Reset shortcuts to cross-layout defaults.";
      renderRows();
      onChange?.(prefs);
    });

    backdrop.querySelector("#shortcuts-close").addEventListener("click", () => closeModal({ restoreFocus: true }));
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal({ restoreFocus: true });
    });

    document.body.appendChild(backdrop);
    modalEl = backdrop;
    renderRows();
    backdrop.querySelector("#shortcuts-close").focus({ preventScroll: true });
  }

  function onKeyDown(event) {
    if (capturingActionId && modalEl) {
      event.preventDefault();
      event.stopPropagation();
      const k = normalizeKey(event.key);
      if (k === "escape") {
        capturingActionId = null;
        openModal(lastTriggerEl);
        return;
      }
      const res = remapShortcutBinding(prefs, capturingActionId, event.key, event);
      if (!res.ok) {
        const st = modalEl.querySelector("#shortcuts-status");
        if (st) st.textContent = `Rejected reserved/modifier key "${event.key}". Pick an unmodified key.`;
        return;
      }
      prefs = res.prefs;
      saveShortcutPrefs(prefs, storage);
      capturingActionId = null;
      onChange?.(prefs);
      openModal(lastTriggerEl);
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === "Escape") {
      if (modalEl) {
        event.preventDefault();
        closeModal({ restoreFocus: true });
        return;
      }
      if (onEscape?.()) {
        event.preventDefault();
        return;
      }
    }

    const target = event.target;
    if (shouldIgnoreShortcutEvent(event)) {
      const st = typeof document !== "undefined" ? document.querySelector("#shortcuts-status") : null;
      if (st && target?.id === "shortcuts-typing-test") {
        st.textContent = `Typing guard active: ignored shortcut key "${event.key}" inside text input.`;
      }
      return;
    }

    if (modalEl || isModalOpen()) {
      return;
    }

    if (isMapFocused()) {
      if (event.key === "ArrowUp") { event.preventDefault(); onPanMap?.(0, -90); return; }
      if (event.key === "ArrowDown") { event.preventDefault(); onPanMap?.(0, 90); return; }
      if (event.key === "ArrowLeft") { event.preventDefault(); onPanMap?.(-90, 0); return; }
      if (event.key === "ArrowRight") { event.preventDefault(); onPanMap?.(90, 0); return; }
      if (event.key === "+" || event.key === "=") { event.preventDefault(); onZoomMap?.(1); return; }
      if (event.key === "-" || event.key === "_") { event.preventDefault(); onZoomMap?.(-1); return; }
    }

    if (event.key === "F1") {
      event.preventDefault();
      openModal(typeof document !== "undefined" ? document.activeElement : null);
      return;
    }

    if (!prefs.singleKeyEnabled) return;

    const key = normalizeKey(event.key);
    const matched = SHORTCUT_ACTIONS.find((a) => normalizeKey(getBinding(a.id)) === key);
    if (!matched) return;

    if (event.repeat) {
      event.preventDefault();
      return;
    }

    event.preventDefault();
    if (matched.id === "openShortcuts") {
      openModal(typeof document !== "undefined" ? document.activeElement : null);
      return;
    }
    handlers[matched.id]?.(event);
  }

  if (typeof window !== "undefined") {
    window.addEventListener("keydown", onKeyDown);
  }

  return {
    getPrefs: () => ({ ...prefs, bindings: { ...prefs.bindings } }),
    getBinding,
    openModal,
    closeModal,
    isModalOpen: () => Boolean(modalEl),
    destroy: () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("keydown", onKeyDown);
      }
    }
  };
}
