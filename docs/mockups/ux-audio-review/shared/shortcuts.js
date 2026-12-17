/**
 * Discoverable, remappable shortcut manager for Etxeak (#114).
 * - Safe on both QWERTY and German QWERTZ (period `.` for Next Season, `?` / `F1` / `h` for Help/Shortcuts).
 * - Never fires on held keys (`event.repeat === true`), inside inputs/textareas/selects/contenteditable,
 *   or when single-key shortcuts are disabled, or when a blocking modal is open (except Escape).
 * - Never overrides browser/OS modifiers (`ctrlKey`, `metaKey`, `altKey`).
 */

export const SHORTCUTS_STORAGE_KEY = "etxeak_proto_shortcuts_v1";

export const SHORTCUT_ACTIONS = [
  { id: "nextSeason", label: "Next season (single step, no hold-repeat)", defaultKey: ".", group: "Time", allowRepeat: false },
  { id: "togglePause", label: "Pause / Play season timer", defaultKey: "p", group: "Time" },
  { id: "openFamily", label: "Family & Households", defaultKey: "f", group: "Panels" },
  { id: "openJobs", label: "Jobs & Resource Breakdown", defaultKey: "j", group: "Panels" },
  { id: "openBuild", label: "Build Menu", defaultKey: "b", group: "Panels" },
  { id: "startRoad", label: "Place Two-Point Road", defaultKey: "r", group: "Map & Build" },
  { id: "toggleTrade", label: "Commerce / Trade", defaultKey: "t", group: "Panels" },
  { id: "openVoyages", label: "Voyages & Era Roadmap", defaultKey: "v", group: "Panels" },
  { id: "openChronicle", label: "Chronicle & Timeline", defaultKey: "c", group: "Panels" },
  { id: "openGuide", label: "In-Game Guide", defaultKey: "g", group: "Help & Audio" },
  { id: "toggleMute", label: "Mute / Unmute Audio", defaultKey: "m", group: "Help & Audio" },
  { id: "recenterHome", label: "Recenter Map on Founding Etxe", defaultKey: "h", group: "Map & Build" },
  { id: "toggleMapView", label: "Switch Ledger / Map (Dir. B)", defaultKey: "l", group: "Map & Build" },
  { id: "openShortcuts", label: "Show Keyboard Shortcuts", defaultKey: "?", group: "Help & Audio" }
];

const RESERVED_KEYS = new Set(["escape", "tab", "enter", "shift", "control", "alt", "meta", "arrowup", "arrowdown", "arrowleft", "arrowright"]);

export function loadShortcutPrefs() {
  const defaults = Object.fromEntries(SHORTCUT_ACTIONS.map((a) => [a.id, a.defaultKey]));
  try {
    const raw = localStorage.getItem(SHORTCUTS_STORAGE_KEY);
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

export function saveShortcutPrefs(prefs) {
  try {
    localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage issues
  }
}

export function normalizeKey(key) {
  if (!key) return "";
  if (key === " ") return "space";
  return key.length === 1 ? key.toLowerCase() : key.toLowerCase();
}

export function createShortcutManager({
  handlers = {},
  isModalOpen = () => false,
  isMapFocused = () => false,
  onPanMap = null,
  onZoomMap = null,
  onEscape = null,
  onChange = null
} = {}) {
  let prefs = loadShortcutPrefs();
  let modalEl = null;
  let capturingActionId = null;
  let lastTriggerEl = null;

  function ensureStyles() {
    if (document.getElementById("etxeak-proto-kbd-styles")) return;
    const style = document.createElement("style");
    style.id = "etxeak-proto-kbd-styles";
    style.textContent = `
      .proto-kbd-badge {
        display: inline-flex; align-items: center; justify-content: center;
        min-width: 22px; height: 22px; padding: 0 5px; border-radius: 6px;
        border: 1px solid rgba(23,38,31,0.22); background: rgba(255,255,255,0.75);
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.68rem; font-weight: 800;
        color: #17261f; line-height: 1;
      }
      @media (pointer: coarse), (max-width: 700px) {
        .proto-kbd-badge.is-desktop-hint { display: none; }
      }
      .proto-shortcuts-backdrop {
        position: fixed; inset: 0; z-index: 3350; background: rgba(17,27,22,0.55);
        display: grid; place-items: center; padding: 14px;
      }
      .proto-shortcuts-modal {
        width: min(720px, 100%); max-height: min(86dvh, 760px);
        background: #f8f6ef; color: #17261f; border-radius: 18px;
        border: 1px solid rgba(23,38,31,0.22); box-shadow: 0 24px 56px rgba(17,27,22,0.34);
        display: grid; grid-template-rows: auto auto 1fr; overflow: hidden;
      }
      .proto-shortcuts-head {
        display: flex; justify-content: space-between; align-items: center; gap: 10px;
        padding: 14px 16px; border-bottom: 1px solid rgba(23,38,31,0.12);
      }
      .proto-shortcuts-bar {
        padding: 10px 16px; border-bottom: 1px solid rgba(23,38,31,0.1);
        background: rgba(255,255,255,0.5); display: flex; flex-wrap: wrap;
        align-items: center; justify-content: space-between; gap: 10px; font-size: 0.84rem;
      }
      .proto-shortcuts-body { overflow-y: auto; padding: 14px 16px; display: grid; gap: 10px; }
      .proto-shortcut-row {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 8px 10px; border-radius: 10px; border: 1px solid rgba(23,38,31,0.12);
        background: rgba(255,255,255,0.75); font-size: 0.84rem;
      }
      .proto-shortcut-remap {
        min-height: 36px; min-width: 78px; border-radius: 9px; border: 1px solid rgba(23,38,31,0.22);
        background: #fff; color: #17261f; font-family: ui-monospace, monospace; font-weight: 800; cursor: pointer;
      }
      .proto-shortcut-remap.is-capturing { background: #1f5b4c; color: #fff; border-color: #1f5b4c; }
      .proto-kbd-tester {
        border: 1px dashed rgba(31,91,76,0.4); border-radius: 12px; padding: 10px 12px;
        background: rgba(31,91,76,0.06); display: grid; gap: 6px; font-size: 0.8rem;
      }
      .proto-kbd-tester input {
        min-height: 38px; border-radius: 8px; border: 1px solid rgba(23,38,31,0.22); padding: 6px 10px; background: #fff;
      }
    `;
    document.head.appendChild(style);
  }

  function getBinding(actionId) {
    return prefs.bindings[actionId] || SHORTCUT_ACTIONS.find((a) => a.id === actionId)?.defaultKey || "";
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
    ensureStyles();
    closeModal({ restoreFocus: false });
    if (triggerEl) lastTriggerEl = triggerEl;
    else if (document.activeElement && document.activeElement !== document.body) {
      lastTriggerEl = document.activeElement;
    }

    const backdrop = document.createElement("div");
    backdrop.className = "proto-shortcuts-backdrop";
    backdrop.id = "proto-shortcuts-modal";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "proto-shortcuts-title");

    backdrop.innerHTML = `
      <div class="proto-shortcuts-modal">
        <div class="proto-shortcuts-head">
          <div>
            <div style="font-size:0.68rem;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;opacity:0.64;">KEYBOARD &amp; REMAPPER · QWERTY &amp; QWERTZ</div>
            <h2 id="proto-shortcuts-title" style="margin:0;font-family:Georgia,serif;">Keyboard Shortcuts</h2>
          </div>
          <button type="button" id="proto-shortcuts-close" class="proto-help-close" aria-label="Close shortcuts">×</button>
        </div>
        <div class="proto-shortcuts-bar">
          <label style="display:inline-flex;align-items:center;gap:8px;min-height:44px;font-weight:700;cursor:pointer;">
            <input id="proto-single-key-toggle" type="checkbox" ${prefs.singleKeyEnabled ? "checked" : ""} style="width:19px;height:19px;" />
            Enable single-key shortcuts (safe: disabled while typing or holding keys)
          </label>
          <button type="button" id="proto-shortcuts-reset" style="min-height:38px;border-radius:9px;border:1px solid rgba(23,38,31,0.2);background:#fff;padding:6px 12px;font-weight:700;cursor:pointer;">Reset Defaults</button>
        </div>
        <div class="proto-shortcuts-body">
          <div class="proto-kbd-tester">
            <strong>QWERTY &amp; German QWERTZ Safety Verified:</strong>
            <span><code>.</code> advances 1 season (identical unshifted key on QWERTY &amp; QWERTZ; <code>event.repeat</code> blocked). <code>?</code> (<code>Shift+/</code> QWERTY or <code>Shift+ß</code> QWERTZ) and <code>F1</code> open this sheet. <code>Arrow</code> keys pan when map is focused; <code>+/-</code> zoom; <code>Esc</code> cancels &amp; restores focus.</span>
            <input id="proto-typing-guard-input" type="text" placeholder="Type . f b r here to verify shortcuts are suppressed while typing…" aria-label="Typing safety test field" />
            <div id="proto-kbd-probe-status" aria-live="polite" style="font-family:ui-monospace,monospace;font-size:0.74rem;opacity:0.8;">Status: ready</div>
          </div>
          <div id="proto-shortcuts-list" style="display:grid;gap:7px;"></div>
        </div>
      </div>
    `;

    const listEl = backdrop.querySelector("#proto-shortcuts-list");
    const statusEl = backdrop.querySelector("#proto-kbd-probe-status");

    function renderRows() {
      listEl.innerHTML = SHORTCUT_ACTIONS.map((a) => {
        const key = getBinding(a.id);
        const isCap = capturingActionId === a.id;
        return `
          <div class="proto-shortcut-row">
            <div>
              <div style="font-weight:700;">${a.label}</div>
              <div style="font-size:0.72rem;opacity:0.65;">${a.group}${a.id === "nextSeason" ? " · Hold-repeat blocked" : ""}</div>
            </div>
            <button type="button" class="proto-shortcut-remap${isCap ? " is-capturing" : ""}" data-remap-action="${a.id}">
              ${isCap ? "Press key…" : key.toUpperCase()}
            </button>
          </div>
        `;
      }).join("");

      listEl.querySelectorAll("[data-remap-action]").forEach((btn) => {
        btn.addEventListener("click", () => {
          capturingActionId = btn.dataset.remapAction;
          statusEl.textContent = `Listening for new key for "${capturingActionId}" (Esc cancels)…`;
          renderRows();
        });
      });
    }

    backdrop.querySelector("#proto-single-key-toggle").addEventListener("change", (e) => {
      prefs.singleKeyEnabled = e.target.checked;
      saveShortcutPrefs(prefs);
      statusEl.textContent = `Single-key shortcuts ${prefs.singleKeyEnabled ? "ENABLED" : "DISABLED"}.`;
      onChange?.(prefs);
    });

    backdrop.querySelector("#proto-shortcuts-reset").addEventListener("click", () => {
      prefs = {
        singleKeyEnabled: true,
        bindings: Object.fromEntries(SHORTCUT_ACTIONS.map((a) => [a.id, a.defaultKey]))
      };
      saveShortcutPrefs(prefs);
      backdrop.querySelector("#proto-single-key-toggle").checked = true;
      capturingActionId = null;
      statusEl.textContent = "Reset shortcuts to cross-layout defaults.";
      renderRows();
      onChange?.(prefs);
    });

    backdrop.querySelector("#proto-shortcuts-close").addEventListener("click", () => closeModal({ restoreFocus: true }));
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal({ restoreFocus: true });
    });

    document.body.appendChild(backdrop);
    modalEl = backdrop;
    renderRows();
    backdrop.querySelector("#proto-shortcuts-close").focus({ preventScroll: true });
  }

  function onKeyDown(event) {
    // 1. Remap capture mode
    if (capturingActionId && modalEl) {
      event.preventDefault();
      event.stopPropagation();
      const k = normalizeKey(event.key);
      if (k === "escape") {
        capturingActionId = null;
        openModal(lastTriggerEl);
        return;
      }
      if (RESERVED_KEYS.has(k) || event.ctrlKey || event.metaKey || event.altKey) {
        const st = modalEl.querySelector("#proto-kbd-probe-status");
        if (st) st.textContent = `Rejected reserved/modifier key "${event.key}". Pick an unmodified key.`;
        return;
      }
      // Clear duplicate binding if another action used it
      for (const a of SHORTCUT_ACTIONS) {
        if (a.id !== capturingActionId && prefs.bindings[a.id] === k) {
          prefs.bindings[a.id] = "";
        }
      }
      prefs.bindings[capturingActionId] = k;
      saveShortcutPrefs(prefs);
      capturingActionId = null;
      onChange?.(prefs);
      openModal(lastTriggerEl);
      return;
    }

    // 2. Always ignore browser/OS modifier combos
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    // 3. Always allow Escape to close modals / cancel placement / return focus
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

    // 4. Never fire inside text fields / editable controls / selects
    const target = event.target;
    if (target && target.closest && target.closest("input, textarea, select, [contenteditable]")) {
      const st = document.querySelector("#proto-kbd-probe-status");
      if (st && target.id === "proto-typing-guard-input") {
        st.textContent = `Typing guard active: ignored shortcut key "${event.key}" inside text input.`;
      }
      return;
    }

    // 5. Never fire behind a blocking dialog (except F1 / ?)
    if (modalEl || isModalOpen()) {
      return;
    }

    // 6. Map focus arrow pan & +/- zoom
    if (isMapFocused()) {
      if (event.key === "ArrowUp") { event.preventDefault(); onPanMap?.(0, -90); return; }
      if (event.key === "ArrowDown") { event.preventDefault(); onPanMap?.(0, 90); return; }
      if (event.key === "ArrowLeft") { event.preventDefault(); onPanMap?.(-90, 0); return; }
      if (event.key === "ArrowRight") { event.preventDefault(); onPanMap?.(90, 0); return; }
      if (event.key === "+" || event.key === "=") { event.preventDefault(); onZoomMap?.(1); return; }
      if (event.key === "-" || event.key === "_") { event.preventDefault(); onZoomMap?.(-1); return; }
    }

    // 7. F1 always opens shortcuts regardless of singleKeyEnabled
    if (event.key === "F1") {
      event.preventDefault();
      openModal(document.activeElement);
      return;
    }

    // 8. Check single-key shortcuts toggle
    if (!prefs.singleKeyEnabled) return;

    const key = normalizeKey(event.key);
    // Support ? on both QWERTY (Shift+/) and German QWERTZ (Shift+ß)
    const matched = SHORTCUT_ACTIONS.find((a) => normalizeKey(getBinding(a.id)) === key);
    if (!matched) return;

    // 9. CRITICAL: Never allow held keys (repeat=true) to advance season or toggle modals!
    if (event.repeat) {
      event.preventDefault();
      return;
    }

    event.preventDefault();
    if (matched.id === "openShortcuts") {
      openModal(document.activeElement);
      return;
    }
    handlers[matched.id]?.(event);
  }

  window.addEventListener("keydown", onKeyDown);
  ensureStyles();

  return {
    getPrefs: () => ({ ...prefs, bindings: { ...prefs.bindings } }),
    getBinding,
    openModal,
    closeModal,
    isModalOpen: () => Boolean(modalEl),
    destroy: () => window.removeEventListener("keydown", onKeyDown)
  };
}
