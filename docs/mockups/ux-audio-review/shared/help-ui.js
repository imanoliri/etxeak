/**
 * Contextual Help Popovers (550ms desktop hover delay + touch tap + keyboard Enter/Space/Escape)
 * and Searchable In-Game Guide Modal (#114).
 */
import { HELP_BY_ID, HELP_TOPICS } from "./help-content.js";

const HOVER_DELAY_MS = 550;

export function createHelpController({ onOpenTopic = null } = {}) {
  let hoverTimer = null;
  let activePopover = null;
  let activeGuide = null;
  let lastTriggerEl = null;
  let savedScrollTop = 0;
  let currentCategory = "All";

  function ensureStyles() {
    if (document.getElementById("etxeak-proto-help-styles")) return;
    const style = document.createElement("style");
    style.id = "etxeak-proto-help-styles";
    style.textContent = `
      .proto-info-btn {
        display: inline-flex; align-items: center; justify-content: center;
        width: 26px; height: 26px; min-width: 26px; min-height: 26px;
        border-radius: 999px; border: 1px solid rgba(23,38,31,0.24);
        background: rgba(248,246,239,0.96); color: #17261f;
        font-size: 0.72rem; font-weight: 850; line-height: 1; padding: 0;
        cursor: pointer; flex: 0 0 auto; position: relative;
      }
      @media (pointer: coarse), (max-width: 700px) {
        .proto-info-btn { min-width: 44px; min-height: 44px; width: 44px; height: 44px; font-size: 0.85rem; }
        .proto-info-btn.is-inline-compact { min-width: 36px; min-height: 36px; width: 36px; height: 36px; }
      }
      .proto-info-btn:focus-visible { outline: 2px solid #1f5b4c; outline-offset: 2px; }
      .proto-help-popover {
        position: fixed; z-index: 3200; width: min(360px, calc(100vw - 24px));
        background: #f8f6ef; color: #17261f; border: 1px solid rgba(23,38,31,0.22);
        border-radius: 16px; padding: 14px 16px; box-shadow: 0 18px 42px rgba(17,27,22,0.28);
        display: grid; gap: 9px; font-size: 0.84rem;
      }
      .proto-help-popover-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
      .proto-help-popover-title { font-family: Georgia, serif; font-size: 1rem; font-weight: 700; margin: 0; }
      .proto-help-kicker { font-size: 0.66rem; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; opacity: 0.62; }
      .proto-help-part { display: grid; gap: 2px; }
      .proto-help-part strong { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em; color: #1f5b4c; }
      .proto-help-part p { margin: 0; line-height: 1.38; font-size: 0.82rem; }
      .proto-help-actions { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-top: 4px; }
      .proto-help-close {
        min-width: 44px; min-height: 44px; border-radius: 10px; border: 1px solid rgba(23,38,31,0.18);
        background: #fff; color: #17261f; font-weight: 800; font-size: 1.1rem; cursor: pointer;
      }
      .proto-help-guide-link {
        min-height: 44px; border-radius: 10px; border: 1px solid #17261f;
        background: #17261f; color: #f8f6ef; padding: 8px 12px; font-weight: 700; font-size: 0.8rem; cursor: pointer;
      }
      .proto-guide-backdrop {
        position: fixed; inset: 0; z-index: 3300; background: rgba(17,27,22,0.52);
        display: grid; place-items: center; padding: 14px;
      }
      .proto-guide-modal {
        width: min(760px, 100%); max-height: min(86dvh, 780px);
        background: #f8f6ef; color: #17261f; border-radius: 18px;
        border: 1px solid rgba(23,38,31,0.22); box-shadow: 0 24px 56px rgba(17,27,22,0.34);
        display: grid; grid-template-rows: auto auto 1fr; overflow: hidden;
      }
      .proto-guide-header {
        display: flex; justify-content: space-between; align-items: center; gap: 10px;
        padding: 14px 16px; border-bottom: 1px solid rgba(23,38,31,0.12);
      }
      .proto-guide-controls {
        padding: 10px 16px; border-bottom: 1px solid rgba(23,38,31,0.1);
        display: grid; gap: 8px; background: rgba(255,255,255,0.45);
      }
      .proto-guide-search {
        width: 100%; min-height: 44px; border-radius: 11px; border: 1px solid rgba(23,38,31,0.22);
        padding: 8px 12px; background: #fff; color: #17261f; font-size: 0.9rem;
      }
      .proto-guide-cats { display: flex; flex-wrap: wrap; gap: 6px; }
      .proto-guide-cat {
        min-height: 36px; border-radius: 999px; border: 1px solid rgba(23,38,31,0.18);
        background: #fff; color: #17261f; padding: 4px 11px; font-size: 0.76rem; font-weight: 700; cursor: pointer;
      }
      .proto-guide-cat.is-active { background: #1f5b4c; color: #fff; border-color: #1f5b4c; }
      .proto-guide-body { overflow-y: auto; padding: 14px 16px; display: grid; gap: 10px; align-content: start; }
      .proto-guide-card {
        border: 1px solid rgba(23,38,31,0.14); border-radius: 13px; padding: 12px 14px;
        background: rgba(255,255,255,0.78); display: grid; gap: 7px;
      }
      .proto-guide-card.is-highlighted { border-color: #1f5b4c; box-shadow: 0 0 0 2px rgba(31,91,76,0.22); }
      .proto-guide-card h3 { font-family: Georgia, serif; margin: 0; font-size: 1rem; }
    `;
    document.head.appendChild(style);
  }

  function clearHoverTimer() {
    if (hoverTimer) {
      clearTimeout(hoverTimer);
      hoverTimer = null;
    }
  }

  function closePopover({ restoreFocus = true } = {}) {
    clearHoverTimer();
    if (activePopover) {
      activePopover.remove();
      activePopover = null;
    }
    if (lastTriggerEl) {
      lastTriggerEl.setAttribute("aria-expanded", "false");
      if (restoreFocus && typeof lastTriggerEl.focus === "function" && document.contains(lastTriggerEl)) {
        lastTriggerEl.focus({ preventScroll: true });
      }
      const scroller = lastTriggerEl.closest("[data-help-scroll-container]");
      if (scroller) scroller.scrollTop = savedScrollTop;
    }
  }

  function closeGuide({ restoreFocus = true } = {}) {
    if (activeGuide) {
      activeGuide.remove();
      activeGuide = null;
    }
    if (restoreFocus && lastTriggerEl && document.contains(lastTriggerEl)) {
      lastTriggerEl.focus({ preventScroll: true });
    }
  }

  function positionPopover(pop, triggerEl) {
    const rect = triggerEl ? triggerEl.getBoundingClientRect() : { left: window.innerWidth / 2, bottom: 80, top: 40, right: window.innerWidth / 2 };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw <= 700) {
      pop.style.left = "12px";
      pop.style.right = "12px";
      pop.style.bottom = "max(14px, env(safe-area-inset-bottom))";
      pop.style.top = "auto";
      return;
    }
    const popRect = pop.getBoundingClientRect();
    let left = Math.min(vw - popRect.width - 14, Math.max(12, rect.left - 24));
    let top = rect.bottom + 8;
    if (top + popRect.height > vh - 16) {
      top = Math.max(12, rect.top - popRect.height - 8);
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  function showPopover(topicId, triggerEl, { mode = "click" } = {}) {
    ensureStyles();
    const topic = HELP_BY_ID[topicId];
    if (!topic) return;
    closePopover({ restoreFocus: false });

    lastTriggerEl = triggerEl || document.activeElement;
    const scroller = lastTriggerEl?.closest?.("[data-help-scroll-container]");
    savedScrollTop = scroller ? scroller.scrollTop : 0;
    if (lastTriggerEl?.setAttribute) lastTriggerEl.setAttribute("aria-expanded", "true");

    const pop = document.createElement("div");
    pop.className = "proto-help-popover";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", `${topic.title} help`);
    pop.dataset.topicId = topic.id;
    pop.dataset.openMode = mode;

    pop.innerHTML = `
      <div class="proto-help-popover-head">
        <div>
          <div class="proto-help-kicker">${topic.category} · Contextual Help</div>
          <h3 class="proto-help-popover-title">${topic.title}</h3>
        </div>
        <button type="button" class="proto-help-close" aria-label="Close help">×</button>
      </div>
      <div class="proto-help-part"><strong>What it does</strong><p>${topic.whatItDoes}</p></div>
      <div class="proto-help-part"><strong>Why it matters</strong><p>${topic.whyItMatters}</p></div>
      <div class="proto-help-part"><strong>What you can do next</strong><p>${topic.nextStep}</p></div>
      <div class="proto-help-actions">
        <span class="proto-help-kicker">${mode === "hover" ? "Hover preview · Esc to close" : "Esc to dismiss"}</span>
        <button type="button" class="proto-help-guide-link">Open in Guide →</button>
      </div>
    `;

    pop.querySelector(".proto-help-close").addEventListener("click", (e) => {
      e.stopPropagation();
      closePopover({ restoreFocus: true });
    });
    pop.querySelector(".proto-help-guide-link").addEventListener("click", (e) => {
      e.stopPropagation();
      closePopover({ restoreFocus: false });
      openGuide({ topicId: topic.id, triggerEl: lastTriggerEl });
    });
    pop.addEventListener("mouseleave", () => {
      if (mode === "hover") {
        hoverTimer = setTimeout(() => closePopover({ restoreFocus: false }), 220);
      }
    });
    pop.addEventListener("mouseenter", clearHoverTimer);

    document.body.appendChild(pop);
    positionPopover(pop, triggerEl);
    activePopover = pop;
    if (mode !== "hover") {
      pop.querySelector(".proto-help-close").focus({ preventScroll: true });
    }
    onOpenTopic?.(topic.id, mode);
  }

  function openGuide({ topicId = null, triggerEl = null } = {}) {
    ensureStyles();
    closePopover({ restoreFocus: false });
    closeGuide({ restoreFocus: false });
    if (triggerEl) lastTriggerEl = triggerEl;
    else if (document.activeElement && document.activeElement !== document.body) {
      lastTriggerEl = document.activeElement;
    }

    const backdrop = document.createElement("div");
    backdrop.className = "proto-guide-backdrop";
    backdrop.id = "proto-guide-modal";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "proto-guide-heading");

    const cats = ["All", "Basics", "Economy", "Dynasty", "Eras & Sea"];
    backdrop.innerHTML = `
      <div class="proto-guide-modal">
        <div class="proto-guide-header">
          <div>
            <div class="proto-help-kicker">ETXEAK IN-GAME GUIDE</div>
            <h2 id="proto-guide-heading" style="margin:0;font-family:Georgia,serif;">How Etxeak Works</h2>
          </div>
          <button type="button" id="proto-guide-close" class="proto-help-close" aria-label="Close In-Game Guide">×</button>
        </div>
        <div class="proto-guide-controls">
          <input id="proto-guide-search" class="proto-guide-search" type="search" placeholder="Search mechanics (e.g. road, seed, heir, hiri, voyage, heraldry)..." aria-label="Search in-game guide" />
          <div class="proto-guide-cats">
            ${cats.map((c) => `<button type="button" class="proto-guide-cat${c === currentCategory ? " is-active" : ""}" data-cat="${c}">${c}</button>`).join("")}
          </div>
        </div>
        <div id="proto-guide-list" class="proto-guide-body"></div>
      </div>
    `;

    const listEl = backdrop.querySelector("#proto-guide-list");
    const searchEl = backdrop.querySelector("#proto-guide-search");

    function renderTopics() {
      const q = searchEl.value.trim().toLowerCase();
      const filtered = HELP_TOPICS.filter((t) => {
        if (currentCategory !== "All" && t.category !== currentCategory) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.whatItDoes.toLowerCase().includes(q) ||
          t.whyItMatters.toLowerCase().includes(q) ||
          t.nextStep.toLowerCase().includes(q) ||
          t.keywords.some((k) => k.includes(q))
        );
      });
      if (!filtered.length) {
        listEl.innerHTML = `<p style="opacity:0.7;">No guide topics match "${q.replace(/</g, "&lt;")}". Clear search or switch category.</p>`;
        return;
      }
      listEl.innerHTML = filtered
        .map(
          (t) => `
        <article class="proto-guide-card${topicId === t.id ? " is-highlighted" : ""}" id="guide-topic-${t.id}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <h3>${t.title}</h3>
            <span class="proto-help-kicker">${t.category}</span>
          </div>
          <div class="proto-help-part"><strong>What it does</strong><p>${t.whatItDoes}</p></div>
          <div class="proto-help-part"><strong>Why it matters</strong><p>${t.whyItMatters}</p></div>
          <div class="proto-help-part"><strong>What you can do next</strong><p>${t.nextStep}</p></div>
        </article>
      `
        )
        .join("");
      if (topicId) {
        const target = listEl.querySelector(`#guide-topic-${topicId}`);
        target?.scrollIntoView({ block: "nearest" });
      }
    }

    backdrop.querySelectorAll("[data-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentCategory = btn.dataset.cat;
        backdrop.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderTopics();
      });
    });
    searchEl.addEventListener("input", renderTopics);
    backdrop.querySelector("#proto-guide-close").addEventListener("click", () => closeGuide({ restoreFocus: true }));
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeGuide({ restoreFocus: true });
    });

    document.body.appendChild(backdrop);
    activeGuide = backdrop;
    renderTopics();
    searchEl.focus({ preventScroll: true });
  }

  function bindInfoTriggers(root = document) {
    ensureStyles();
    root.querySelectorAll("[data-help-topic]").forEach((btn) => {
      if (btn.dataset.helpBound === "1") return;
      btn.dataset.helpBound = "1";
      btn.setAttribute("aria-expanded", "false");

      // Prevent opening help from activating parent button/card!
      btn.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
      });
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        clearHoverTimer();
        const tid = btn.dataset.helpTopic;
        if (activePopover && activePopover.dataset.topicId === tid && activePopover.dataset.openMode !== "hover") {
          closePopover({ restoreFocus: true });
        } else {
          showPopover(tid, btn, { mode: "click" });
        }
      });
      btn.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          showPopover(btn.dataset.helpTopic, btn, { mode: "keyboard" });
        }
      });
      btn.addEventListener("mouseenter", (e) => {
        if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return;
        clearHoverTimer();
        hoverTimer = setTimeout(() => {
          showPopover(btn.dataset.helpTopic, btn, { mode: "hover" });
        }, HOVER_DELAY_MS);
      });
      btn.addEventListener("mouseleave", () => {
        clearHoverTimer();
        if (activePopover && activePopover.dataset.openMode === "hover") {
          hoverTimer = setTimeout(() => closePopover({ restoreFocus: false }), 220);
        }
      });
    });
  }

  function handleEscape() {
    if (activeGuide) {
      closeGuide({ restoreFocus: true });
      return true;
    }
    if (activePopover) {
      closePopover({ restoreFocus: true });
      return true;
    }
    return false;
  }

  function isOpen() {
    return Boolean(activeGuide || activePopover);
  }

  document.addEventListener("pointerdown", (e) => {
    if (activePopover && !activePopover.contains(e.target) && !e.target.closest?.("[data-help-topic]")) {
      closePopover({ restoreFocus: false });
    }
  });

  return {
    bindInfoTriggers,
    showPopover,
    closePopover,
    openGuide,
    closeGuide,
    handleEscape,
    isOpen
  };
}
