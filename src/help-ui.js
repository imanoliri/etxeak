/**
 * Contextual Help Popovers (550ms desktop hover delay + touch tap + keyboard Enter/Space/Escape)
 * and Searchable In-Game Guide Modal (#114).
 */
import { HELP_BY_ID, HELP_CATEGORIES, filterHelpTopics } from "./help-content.js";

export const HOVER_DELAY_MS = 550;

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function createHelpController({ onOpenTopic = null } = {}) {
  let hoverTimer = null;
  let activePopover = null;
  let activeGuide = null;
  let lastTriggerEl = null;
  let savedScrollTop = 0;
  let currentCategory = "All";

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
    const rect = triggerEl
      ? triggerEl.getBoundingClientRect()
      : { left: window.innerWidth / 2, bottom: 80, top: 40, right: window.innerWidth / 2 };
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
    const left = Math.min(vw - popRect.width - 14, Math.max(12, rect.left - 24));
    let top = rect.bottom + 8;
    if (top + popRect.height > vh - 16) {
      top = Math.max(12, rect.top - popRect.height - 8);
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  function showPopover(topicId, triggerEl, { mode = "click" } = {}) {
    const topic = HELP_BY_ID[topicId];
    if (!topic) return;
    closePopover({ restoreFocus: false });

    lastTriggerEl = triggerEl || document.activeElement;
    const scroller = lastTriggerEl?.closest?.("[data-help-scroll-container]");
    savedScrollTop = scroller ? scroller.scrollTop : 0;
    if (lastTriggerEl?.setAttribute) lastTriggerEl.setAttribute("aria-expanded", "true");

    const pop = document.createElement("div");
    pop.className = "help-popover";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", `${topic.title} help`);
    pop.dataset.topicId = topic.id;
    pop.dataset.openMode = mode;

    pop.innerHTML = `
      <div class="help-popover-head">
        <div>
          <div class="help-kicker">${escapeHtml(topic.category)} · Contextual Help</div>
          <h3 class="help-popover-title">${escapeHtml(topic.title)}</h3>
        </div>
        <button type="button" class="help-close-btn" aria-label="Close help">×</button>
      </div>
      <div class="help-part"><strong>What it does</strong><p>${escapeHtml(topic.whatItDoes)}</p></div>
      <div class="help-part"><strong>Why it matters</strong><p>${escapeHtml(topic.whyItMatters)}</p></div>
      <div class="help-part"><strong>What you can do next</strong><p>${escapeHtml(topic.nextStep)}</p></div>
      <div class="help-actions">
        <span class="help-kicker">${mode === "hover" ? "Hover preview · Esc to close" : "Esc to dismiss"}</span>
        <button type="button" class="help-guide-link">Open in Guide →</button>
      </div>
    `;

    pop.querySelector(".help-close-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      closePopover({ restoreFocus: true });
    });
    pop.querySelector(".help-guide-link").addEventListener("click", (e) => {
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
      pop.querySelector(".help-close-btn").focus({ preventScroll: true });
    }
    onOpenTopic?.(topic.id, mode);
  }

  function openGuide({ topicId = null, triggerEl = null } = {}) {
    closePopover({ restoreFocus: false });
    closeGuide({ restoreFocus: false });
    if (triggerEl) lastTriggerEl = triggerEl;
    else if (document.activeElement && document.activeElement !== document.body) {
      lastTriggerEl = document.activeElement;
    }

    const backdrop = document.createElement("div");
    backdrop.className = "guide-backdrop";
    backdrop.id = "guide-modal";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "guide-heading");

    backdrop.innerHTML = `
      <div class="guide-modal">
        <div class="guide-header">
          <div>
            <div class="help-kicker">ETXEAK IN-GAME GUIDE</div>
            <h2 id="guide-heading" class="guide-title">How Etxeak Works</h2>
          </div>
          <button type="button" id="guide-close" class="help-close-btn" aria-label="Close In-Game Guide">×</button>
        </div>
        <div class="guide-controls">
          <input id="guide-search" class="guide-search" type="search" placeholder="Search mechanics (e.g. road, seed, heir, hiri, voyage, heraldry)..." aria-label="Search in-game guide" />
          <div class="guide-cats">
            ${HELP_CATEGORIES.map(
              (c) =>
                `<button type="button" class="guide-cat${c === currentCategory ? " is-active" : ""}" data-guide-cat="${c}">${c}</button>`
            ).join("")}
          </div>
        </div>
        <div id="guide-list" class="guide-body"></div>
      </div>
    `;

    const listEl = backdrop.querySelector("#guide-list");
    const searchEl = backdrop.querySelector("#guide-search");

    function renderTopics() {
      const q = searchEl.value.trim();
      const filtered = filterHelpTopics(q, currentCategory);
      if (!filtered.length) {
        listEl.innerHTML = `<p class="muted">No guide topics match "${escapeHtml(q)}". Clear search or switch category.</p>`;
        return;
      }
      listEl.innerHTML = filtered
        .map(
          (t) => `
        <article class="guide-card${topicId === t.id ? " is-highlighted" : ""}" id="guide-topic-${t.id}">
          <div class="guide-card-head">
            <h3>${escapeHtml(t.title)}</h3>
            <span class="help-kicker">${escapeHtml(t.category)}</span>
          </div>
          <div class="help-part"><strong>What it does</strong><p>${escapeHtml(t.whatItDoes)}</p></div>
          <div class="help-part"><strong>Why it matters</strong><p>${escapeHtml(t.whyItMatters)}</p></div>
          <div class="help-part"><strong>What you can do next</strong><p>${escapeHtml(t.nextStep)}</p></div>
        </article>
      `
        )
        .join("");
      if (topicId) {
        const target = listEl.querySelector(`#guide-topic-${topicId}`);
        target?.scrollIntoView({ block: "nearest" });
      }
    }

    backdrop.querySelectorAll("[data-guide-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentCategory = btn.dataset.guideCat;
        backdrop.querySelectorAll("[data-guide-cat]").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderTopics();
      });
    });
    searchEl.addEventListener("input", renderTopics);
    backdrop.querySelector("#guide-close").addEventListener("click", () => closeGuide({ restoreFocus: true }));
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeGuide({ restoreFocus: true });
    });

    document.body.appendChild(backdrop);
    activeGuide = backdrop;
    renderTopics();
    searchEl.focus({ preventScroll: true });
  }

  function bindInfoTriggers(root = document) {
    root.querySelectorAll("[data-help-topic]").forEach((btn) => {
      if (btn.dataset.helpBound === "1") return;
      btn.dataset.helpBound = "1";
      btn.setAttribute("aria-expanded", "false");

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
      btn.addEventListener("mouseenter", () => {
        if (typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches) return;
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

  if (typeof document !== "undefined") {
    document.addEventListener("pointerdown", (e) => {
      if (activePopover && !activePopover.contains(e.target) && !e.target.closest?.("[data-help-topic]")) {
        closePopover({ restoreFocus: false });
      }
    });
  }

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
