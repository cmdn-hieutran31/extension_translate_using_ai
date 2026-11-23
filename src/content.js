// Content script - runs on every webpage.
// All injected UI lives in one shadow root (#ai-translator-root) styled by shared/tokens.css +
// shared/components.css plus the small content-specific sheet below.

// State
let lastSelectedText = '';
let lastSelectionRange = null;
let lastSelectedContext = '';
let lastDictionaryData = null; // Stores dictionary data from last translation result
let lastTranslation = ''; // Plain text of the current quick-popup result (copy / save)
let translateIcon = null;
let translatePopup = null;
let justOpenedPopup = false; // Flag to prevent immediate closing
let popupCloseTimeout = null;
let popupAnchor = null; // Selection rect in document coords {left, top, bottom}
let popupRequestId = 0; // Drops responses from a superseded/closed popup request
let popupForceAI = false; // Mode of the last popup request ("Thử lại" repeats it)

// Helper function to extract surrounding context/sentence
function extractContextSentence(selection, selectedText) {
    try {
        if (!selection || selection.rangeCount === 0) return '';
        const range = selection.getRangeAt(0);
        const container = range.commonAncestorContainer;
        const parent = container.nodeType === 3 ? container.parentNode : container;
        if (!parent) return '';

        let sentence = parent.textContent.trim().replace(/\s+/g, ' ');
        if (sentence.length > 200) {
            let idx = sentence.toLowerCase().indexOf(selectedText.toLowerCase());
            if (idx !== -1) {
                 let start = Math.max(0, idx - 80);
                 let end = Math.min(sentence.length, idx + selectedText.length + 80);
                 sentence = (start > 0 ? '...' : '') + sentence.substring(start, end) + (end < sentence.length ? '...' : '');
            } else {
                 sentence = sentence.substring(0, 150) + '...';
            }
        }
        return sentence;
    } catch (e) {
        return '';
    }
}

// Feature flags - defaults to true
let grammarCheckEnabled = true;
let inlineTranslationEnabled = true;
let hoverTranslationEnabled = true;

// Grammar check state
let grammarTimeouts = new WeakMap();

// Hover translation state
let currentTheme = 'dark';
let hoverTooltip = null;
let hoverDebounceTimer = null;
let lastHoveredWord = '';
let currentHoveredElement = null;
let hoverCache = new Map(); // sentence → { data, source, timestamp } | { failed, timestamp }

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const SOURCES = {
    ai: { icon: 'sparkles', label: 'Gemini AI', ai: true },
    google_dict: { icon: 'globe', label: 'Google' },
    google: { icon: 'globe', label: 'Google' },
    mymemory: { icon: 'database', label: 'MyMemory' },
    languagetool: { icon: 'spell-check', label: 'LanguageTool' },
};

// Translation/grammar source badge (.badge-src from components.css).
function renderSourceBadge(source) {
    const s = SOURCES[source] || SOURCES.google;
    return `<span class="badge-src${s.ai ? ' badge-src--ai' : ''}">${icon(s.icon, { size: 12 })}${s.label}</span>`;
}

const LANG_NAMES = {
    en: 'Tiếng Anh', vi: 'Tiếng Việt', es: 'Tiếng Tây Ban Nha', fr: 'Tiếng Pháp', de: 'Tiếng Đức',
    it: 'Tiếng Ý', pt: 'Tiếng Bồ Đào Nha', ru: 'Tiếng Nga', ja: 'Tiếng Nhật', ko: 'Tiếng Hàn',
    zh: 'Tiếng Trung', ar: 'Tiếng Ả Rập', hi: 'Tiếng Hindi', th: 'Tiếng Thái', id: 'Tiếng Indonesia',
};

// Normalize an engine's detectedLanguage ("en", "en-US" or Gemini's "English") to a LANG_NAMES code.
const EN_LANG_NAMES = new Intl.DisplayNames(['en'], { type: 'language' });
function toLangCode(value) {
    const v = String(value || '').trim();
    if (!v) return '';
    const code = v.split('-')[0].toLowerCase();
    if (LANG_NAMES[code]) return code;
    return Object.keys(LANG_NAMES).find((k) => EN_LANG_NAMES.of(k).toLowerCase() === v.toLowerCase()) || '';
}

function detectLang(text) {
    return new Promise((resolve) => {
        try {
            chrome.i18n.detectLanguage(text, (res) =>
                resolve(res?.isReliable ? res.languages?.[0]?.language?.split('-')[0] || '' : ''));
        } catch (e) {
            resolve('');
        }
    });
}

// Ghost xs icon button (24×24) — always titled + aria-labelled.
function iconBtn(id, name, label, extraClass = '') {
    return `<button type="button" class="btn btn--ghost btn--xs btn-icon ${extraClass}" id="${id}" title="${label}" aria-label="${label}">${icon(name, { size: 14 })}</button>`;
}

// ========== SETTINGS LOADING ==========

function systemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

async function loadSettings() {
    try {
        const data = await chrome.storage.local.get([
            'grammarCheckEnabled',
            'inlineTranslationEnabled',
            'hoverTranslationEnabled',
            'globalTheme',
        ]);
        grammarCheckEnabled =
            data.grammarCheckEnabled !== undefined ? data.grammarCheckEnabled : true;
        inlineTranslationEnabled =
            data.inlineTranslationEnabled !== undefined
                ? data.inlineTranslationEnabled
                : true;
        hoverTranslationEnabled =
            data.hoverTranslationEnabled !== undefined
                ? data.hoverTranslationEnabled
                : true;
        // Content UI defaults to dark unless the OS prefers light.
        currentTheme = data.globalTheme || systemTheme();
        applyTheme();
    } catch (error) {
        console.error('[AI Translator] Failed to load settings:', error);
    }
}

// Keep the theme in sync when the user toggles it anywhere
chrome.storage.onChanged.addListener((changes) => {
    if (changes.globalTheme) {
        currentTheme = changes.globalTheme.newValue || systemTheme();
        applyTheme();
    }
});

// ========== SHADOW ROOT ==========
// The host sits at document (0,0) with position:absolute, so absolute children use page
// coordinates (rect + scroll) and fixed children use the viewport. data-theme lives on .lp-layer
// (tokens.css: :host = light, [data-theme="dark"] = dark).
let uiHost = null;
let uiRoot = null;
let uiLayer = null;

const CONTENT_CSS = `
[hidden] { display: none !important; }
.lp-layer {
  position: absolute; top: 0; left: 0; width: 0; height: 0;
  font: var(--fw-regular) var(--fs-13) / var(--lh-normal) var(--font); letter-spacing: var(--tracking); color: var(--text);
  text-align: left; -webkit-font-smoothing: antialiased;
}
.spacer { flex: 1; }
.btn-muted { color: var(--text-3); }
.lp-layer .btn--xs { gap: 4px; font-family: var(--mono); font-size: var(--fs-11); }
.btn.is-playing { color: var(--accent-text); background: var(--accent-subtle); }

.lp-overlay {
  background: var(--surface); color: var(--text);
  border: 1.5px solid var(--border); border-radius: var(--r-sm);
  box-shadow: var(--shadow-md);
}
.lp-overlay:focus, .lp-overlay:focus-visible { outline: none; box-shadow: var(--shadow-md); }

/* Translate button (Tactile Pill) */
.ai-translator-icon {
  position: absolute; display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; padding: 0; border: 1.5px solid var(--border); border-radius: var(--r-xs);
  background: var(--accent); color: var(--on-accent); cursor: pointer;
  box-shadow: 2px 2px 0px var(--border);
  transition: transform var(--dur-fast) var(--ease), background var(--dur-fast) var(--ease);
}
.ai-translator-icon:hover { background: var(--accent-hover); }
.ai-translator-icon:active { transform: translate(1px, 1px); box-shadow: none; }
.ai-translator-icon:focus-visible { box-shadow: var(--focus-ring); }
.ai-translator-icon svg { width: 15px; height: 15px; }

/* Quick popup 340px (Cyber-Editorial Style) */
.qp { position: absolute; width: 340px; max-width: calc(100vw - 16px); }
.qp-head {
  display: flex; align-items: center; gap: 8px; height: 38px; padding: 0 6px 0 12px;
  border-bottom: 1.5px solid var(--border); background: var(--bg-subtle);
}
.qp-lang {
  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font: var(--fw-bold) var(--fs-11) / 1 var(--mono); color: var(--text); text-transform: uppercase;
}
#ai-translator-popup-source { display: contents; }
.qp-body { padding: 12px 14px; max-height: 320px; overflow-y: auto; }
.qp-word {
  font-family: var(--font-display); font-style: italic; font-size: var(--fs-18);
  font-weight: var(--fw-bold); line-height: var(--lh-tight); overflow-wrap: anywhere; color: var(--text);
}
.qp-text { font-size: 14px; line-height: var(--lh-normal); white-space: pre-wrap; overflow-wrap: anywhere; text-wrap: pretty; color: var(--text); }
.qp-word + .qp-text { margin-top: 4px; }
.qp-pos { display: flex; align-items: flex-start; gap: 8px; margin-top: 8px; }
.qp-pos + .qp-pos { margin-top: 4px; }
.qp-pos-tag {
  display: inline-flex; align-items: center; flex: none; height: 18px; margin-top: 1px; padding: 0 6px;
  border: 1px solid var(--border); border-radius: var(--r-xs); background: var(--bg-muted); color: var(--text);
  font: var(--fw-bold) var(--fs-10) / 1 var(--mono); text-transform: uppercase;
}
.qp-pos-text { font-size: var(--fs-12); line-height: 1.45; color: var(--text-2); }
.qp-loading { display: flex; flex-direction: column; gap: 8px; padding: 2px 0; }
.qp-loading .skeleton { margin: 0; }
.qp-loading .skeleton-label { margin: 0; }
.sk-90 { width: 90%; } .sk-60 { width: 60%; }
.qp-error { display: flex; align-items: flex-start; gap: 8px; }
.qp-error > svg { width: 16px; height: 16px; margin-top: 1px; color: var(--danger); }
.qp-error-title { font-weight: var(--fw-bold); font-family: var(--mono); line-height: 1.4; font-size: var(--fs-12); text-transform: uppercase; }
.qp-error-desc { font-size: var(--fs-12); line-height: 1.45; color: var(--text-2); overflow-wrap: anywhere; }
.qp-error-actions { display: flex; gap: 6px; margin-top: 8px; }
.qp-bar {
  display: flex; align-items: center; gap: 4px; padding: 5px 8px;
  border-top: 1.5px solid var(--border); background: var(--bg-subtle);
}

/* Hover tooltip */
.ai-hover-tooltip {
  position: absolute; width: max-content; max-width: min(420px, calc(100vw - 16px));
  padding: 6px 10px; border: 1.5px solid var(--border); border-radius: var(--r-xs);
  background: var(--tooltip-bg); color: var(--tooltip-text);
  font-size: var(--fs-13); line-height: 1.4; box-shadow: var(--shadow-sm);
  pointer-events: none; overflow-wrap: anywhere;
}
.tt-src { margin-left: 8px; font: var(--fs-10) var(--mono); color: var(--tooltip-text-2); white-space: nowrap; text-transform: uppercase; }
.tt-loading { color: var(--tooltip-text-2); }
.tt-arrow { position: absolute; left: var(--arrow-x, 18px); bottom: -4px; width: 8px; height: 8px; background: var(--tooltip-bg); transform: rotate(45deg); border-right: 1.5px solid var(--border); border-bottom: 1.5px solid var(--border); }
.ai-hover-tooltip.is-below .tt-arrow { bottom: auto; top: -4px; border-right: 0; border-bottom: 0; border-left: 1.5px solid var(--border); border-top: 1.5px solid var(--border); }

/* Grammar badge */
.ai-grammar-indicator {
  position: absolute; display: inline-flex; align-items: center; gap: 5px;
  height: 22px; padding: 0 6px; border: 1px solid var(--border); border-radius: var(--r-xs);
  background: var(--surface); color: var(--text); cursor: pointer; white-space: nowrap;
  font: var(--fw-bold) var(--fs-10) / 1 var(--mono);
  box-shadow: 1px 1px 0px var(--border);
  transform: translate(-100%, -50%);
}
.gdot {
  flex: none; display: inline-grid; place-items: center; min-width: 16px; height: 16px; padding: 0 4px;
  border-radius: var(--r-xs); background: var(--accent); color: var(--on-accent);
  font: var(--fw-bold) 10px / 1 var(--mono);
}
.gdot-label { display: none; }
.ai-grammar-indicator:hover, .ai-grammar-indicator:focus-visible {
  padding: 0 7px 0 6px; background: var(--surface-raised); box-shadow: var(--shadow-sm);
}
.ai-grammar-indicator:hover .gdot-label, .ai-grammar-indicator:focus-visible .gdot-label { display: inline; }

/* Grammar dialog 380px */
.gd {
  position: fixed; display: flex; flex-direction: column; width: 380px;
  max-width: calc(100vw - 16px); max-height: calc(100vh - 16px);
  border: 2px solid var(--border); border-radius: var(--r-sm);
  background: var(--surface); box-shadow: var(--shadow-lg);
}
.gd-head {
  display: flex; align-items: center; gap: 8px; flex: none; height: 40px; padding: 0 8px 0 12px;
  border-bottom: 1.5px solid var(--border); background: var(--bg-subtle);
}
.gd-head > svg { width: 15px; height: 15px; color: var(--accent); }
.gd-title { font-family: var(--font-display); font-style: italic; font-size: var(--fs-16); font-weight: var(--fw-bold); }
.gd-count { font: var(--fs-11) var(--mono); color: var(--text-3); }
.gd-body { padding: 14px; font-size: var(--fs-14); line-height: 1.7; overflow: auto; overflow-wrap: anywhere; }
.gd-bar { display: flex; gap: 6px; flex: none; padding: 8px 12px; border-top: 1.5px solid var(--border); background: var(--bg-subtle); }

/* Toast */
.toast { align-items: center; }
.toast > svg.toast-info { color: var(--text-3); }
.toast-title { line-height: 1.3; }
.toast-desc { margin-top: 1px; line-height: 1.4; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.toast-action { color: var(--text); font-weight: var(--fw-bold); }
`;

// Same subsets/ranges as the @font-face rules in shared/tokens.css.
const LP_FONT_FILES = [
    ['unbounded-vietnamese-wght-normal.woff2', 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB'],
    ['unbounded-latin-ext-wght-normal.woff2', 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'],
    ['unbounded-latin-wght-normal.woff2', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'],
];

function getUILayer() {
    if (!uiRoot) {
        if (!document.body) return null;
        uiHost = document.createElement('div');
        uiHost.id = 'ai-translator-root';
        uiHost.style.cssText =
            'all: initial !important; position: absolute !important; top: 0 !important; left: 0 !important;' +
            ' width: 0 !important; height: 0 !important; overflow: visible !important; z-index: 2147483647 !important;';
        uiRoot = uiHost.attachShadow({ mode: 'open' });
        // @font-face is ignored inside shadow roots → register Unbounded on the page's FontFaceSet (no DOM change).
        for (const [file, range] of LP_FONT_FILES) {
            const face = new FontFace('Unbounded', `url(${chrome.runtime.getURL('assets/fonts/' + file)})`,
                { weight: '200 900', display: 'swap', unicodeRange: range });
            document.fonts.add(face);
        }
        // Shared design system (web_accessible_resources). Loaded at init; UI only appears on interaction.
        for (const file of ['shared/tokens.css', 'shared/components.css']) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = chrome.runtime.getURL(file);
            uiRoot.appendChild(link);
        }
        // Constructable sheet: applied after the links, and not subject to the page's inline-style CSP.
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(CONTENT_CSS);
        uiRoot.adoptedStyleSheets = [sheet];
        uiLayer = document.createElement('div');
        uiLayer.className = 'lp-layer';
        uiRoot.appendChild(uiLayer);
        applyTheme();
        lpMotionAttach(uiRoot);
    }
    // Re-attach if the page's framework wiped it from <body>
    if (!uiHost.isConnected && document.body) document.body.appendChild(uiHost);
    return uiLayer;
}

function applyTheme() {
    if (uiLayer) uiLayer.dataset.theme = currentTheme === 'light' ? 'light' : 'dark';
}

// True if the event's composed path passes through el (works across the shadow boundary,
// where e.target is retargeted to the host).
function pathHas(e, el) {
    return !!el && e.composedPath().includes(el);
}

function $ui(id) {
    return uiRoot ? uiRoot.getElementById(id) : null;
}

// ========== TRANSLATE BUTTON ==========

function createTranslateIcon() {
    if (translateIcon) return;
    if (!document.body) {
        setTimeout(createTranslateIcon, 100);
        return;
    }

    translateIcon = document.createElement('button');
    translateIcon.type = 'button';
    translateIcon.id = 'ai-translator-icon';
    translateIcon.className = 'ai-translator-icon';
    translateIcon.title = 'Dịch với Lingo';
    translateIcon.setAttribute('aria-label', 'Dịch với Lingo');
    translateIcon.hidden = true;
    translateIcon.innerHTML = icon('languages', { size: 14 });

    // Keep the page selection alive while clicking the button.
    translateIcon.addEventListener('mousedown', (e) => e.preventDefault());
    translateIcon.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        showTranslatePopup();
    });

    getUILayer().appendChild(translateIcon);
}

function showTranslateIcon() {
    if (!translateIcon) {
        createTranslateIcon();
        if (!translateIcon) return;
    }

    const selection = window.getSelection();
    const selectedText = selection.toString().trim();

    if (!selectedText) {
        hideTranslateIcon();
        return;
    }

    if (!inlineTranslationEnabled) {
        return;
    }

    try {
        const range = selection.getRangeAt(0);
        const rects = range.getClientRects();
        const end = rects.length ? rects[rects.length - 1] : range.getBoundingClientRect();

        // 4px after the selection end, 30px above it; flip below near the top edge.
        let left = end.right + 4;
        let top = end.top - 30;
        if (top < 8) top = end.bottom + 4;
        left = Math.max(8, Math.min(left, window.innerWidth - 26 - 8));

        translateIcon.style.left = left + window.scrollX + 'px';
        translateIcon.style.top = top + window.scrollY + 'px';
        translateIcon.hidden = false;
    } catch (e) {
        console.error('[AI Translator] Error showing icon:', e);
    }
}

function hideTranslateIcon() {
    if (translateIcon) translateIcon.hidden = true;
}

// ========== QUICK TRANSLATE POPUP ==========

function createTranslatePopup() {
    if (translatePopup) return;
    if (!document.body) {
        setTimeout(createTranslatePopup, 100);
        return;
    }

    translatePopup = document.createElement('div');
    translatePopup.id = 'ai-translator-popup';
    translatePopup.className = 'lp-overlay qp';
    translatePopup.setAttribute('role', 'dialog');
    translatePopup.setAttribute('aria-label', 'Dịch nhanh');
    translatePopup.tabIndex = -1;
    translatePopup.hidden = true;
    translatePopup.innerHTML = `
    <div class="qp-head">
      <span class="qp-lang" id="ai-translator-popup-lang"></span>
      <span id="ai-translator-popup-source"></span>
      <div class="spacer"></div>
      ${iconBtn('ai-translator-popup-close', 'x', 'Đóng', 'btn-muted')}
    </div>
    <div class="qp-body" id="ai-translator-popup-result" aria-live="polite"></div>
    <div class="qp-bar">
      ${iconBtn('ai-translator-popup-speak', 'volume-2', 'Nghe')}
      ${iconBtn('ai-translator-popup-copy', 'copy', 'Sao chép')}
      <button type="button" class="btn btn--ghost btn--xs" id="ai-translator-popup-ai" title="Dịch lại bằng Gemini AI">${icon('sparkles', { size: 14 })}<span>AI</span></button>
      <button type="button" class="btn btn--secondary btn--xs" id="ai-translator-popup-save">${icon('bookmark-plus', { size: 14 })}<span>Lưu thẻ</span></button>
      <div class="spacer"></div>
      ${iconBtn('ai-translator-popup-theme', 'sun-moon', 'Đổi sáng/tối', 'btn-muted')}
    </div>
  `;

    getUILayer().appendChild(translatePopup);

    // Keep clicks inside the popup from reaching the document "click outside to close" listener.
    translatePopup.addEventListener('click', (e) => e.stopPropagation());

    $ui('ai-translator-popup-close').addEventListener('click', hideTranslatePopup);
    $ui('ai-translator-popup-copy').addEventListener('click', copyTranslation);
    $ui('ai-translator-popup-speak').addEventListener('click', speakPopupText);
    $ui('ai-translator-popup-save').addEventListener('click', saveFlashcard);
    $ui('ai-translator-popup-ai').addEventListener('click', () => runPopupTranslation(true));
    $ui('ai-translator-popup-theme').addEventListener('click', () => {
        currentTheme = currentTheme === 'light' ? 'dark' : 'light';
        applyTheme(); // apply locally immediately; storage sync updates other surfaces
        chrome.storage.local.set({ globalTheme: currentTheme });
    });
    // Error-state actions ("Thử lại" / "Dùng AI")
    $ui('ai-translator-popup-result').addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (act === 'retry') runPopupTranslation(popupForceAI);
        else if (act === 'ai') runPopupTranslation(true);
    });

    // Close popup when clicking outside (but not immediately after opening)
    document.addEventListener('click', (e) => {
        if (translatePopup && !translatePopup.hidden) {
            if (justOpenedPopup) return;
            if (!pathHas(e, translatePopup) && !pathHas(e, translateIcon)) {
                hideTranslatePopup();
            }
        }
    });
}

function positionPopup() {
    if (!translatePopup || translatePopup.hidden || !popupAnchor) return;
    const M = 8;
    const w = translatePopup.offsetWidth;
    const h = translatePopup.offsetHeight;
    const a = {
        left: popupAnchor.left - window.scrollX,
        top: popupAnchor.top - window.scrollY,
        bottom: popupAnchor.bottom - window.scrollY,
    };

    // 10px below the selection; above if it doesn't fit; otherwise clamp into the viewport.
    let top = a.bottom + 10;
    if (top + h > window.innerHeight - M) {
        top = a.top - 10 - h >= M ? a.top - 10 - h : Math.max(M, window.innerHeight - h - M);
    }
    const left = Math.max(M, Math.min(a.left, window.innerWidth - w - M));

    translatePopup.style.top = top + window.scrollY + 'px';
    translatePopup.style.left = left + window.scrollX + 'px';
}

function showTranslatePopup() {
    if (!lastSelectedText) {
        console.error('[AI Translator] No text to translate');
        return;
    }

    if (!translatePopup) createTranslatePopup();
    if (!translatePopup) return;

    let rect = null;
    try {
        const selection = window.getSelection();
        if (selection.rangeCount > 0 && !selection.isCollapsed) {
            rect = selection.getRangeAt(0).getBoundingClientRect();
        } else if (lastSelectionRange) {
            rect = lastSelectionRange.getBoundingClientRect();
        }
    } catch (e) {
        rect = null;
    }
    if (!rect || (!rect.width && !rect.height)) rect = { left: 100, top: 100, bottom: 100 };
    popupAnchor = {
        left: rect.left + window.scrollX,
        top: rect.top + window.scrollY,
        bottom: rect.bottom + window.scrollY,
    };

    // Set flag to prevent immediate closing
    justOpenedPopup = true;
    if (popupCloseTimeout) clearTimeout(popupCloseTimeout);
    popupCloseTimeout = setTimeout(() => {
        justOpenedPopup = false;
    }, 300);

    hideTranslateIcon();
    translatePopup.hidden = false;
    runPopupTranslation(false);
    translatePopup.focus({ preventScroll: true });
}

function setPopupBusy(busy, source = '') {
    ['ai-translator-popup-speak', 'ai-translator-popup-copy', 'ai-translator-popup-save'].forEach((id) => {
        $ui(id).disabled = busy;
    });
    // Re-translating with AI makes no sense when the result already came from AI.
    $ui('ai-translator-popup-ai').disabled = busy || source === 'ai';
}

function resetPopupButtons() {
    const saveBtn = $ui('ai-translator-popup-save');
    saveBtn.classList.remove('loading');
    saveBtn.innerHTML = `${icon('bookmark-plus', { size: 14 })}<span>Lưu thẻ</span>`;
    $ui('ai-translator-popup-copy').innerHTML = icon('copy', { size: 14 });
    $ui('ai-translator-popup-speak').classList.remove('is-playing');
    TTS.stop();
}

async function runPopupTranslation(forceAI) {
    const id = ++popupRequestId;
    const text = lastSelectedText;
    popupForceAI = forceAI;
    lastTranslation = '';

    const resultDiv = $ui('ai-translator-popup-result');
    resultDiv.setAttribute('aria-busy', 'true');
    resultDiv.innerHTML = `
      <div class="qp-loading">
        <span class="skeleton sk-90"></span><span class="skeleton sk-60"></span>
        <span class="skeleton-label">${forceAI ? 'Đang dịch bằng AI…' : 'Đang dịch…'}</span>
      </div>`;
    $ui('ai-translator-popup-source').innerHTML = '';
    resetPopupButtons();
    setPopupBusy(true);
    positionPopup();

    try {
        const { apiKey, savedTargetLang } = await chrome.storage.local.get([
            'apiKey',
            'savedTargetLang',
        ]);
        const targetLang = savedTargetLang || 'vi';
        const langEl = $ui('ai-translator-popup-lang');
        langEl.textContent = `… → ${LANG_NAMES[targetLang] || targetLang}`;
        // Single words detect poorly; the surrounding block's text is a better signal.
        let sample = text;
        try {
            const node = lastSelectionRange?.commonAncestorContainer;
            const block = (node?.nodeType === 1 ? node : node?.parentElement)?.closest('p, li, td, blockquote, article, section, div');
            if (block && block.textContent.length > sample.length) sample = block.textContent.slice(0, 2000);
        } catch (e) {
            // keep the selected text
        }
        const setLangLabel = (code) => {
            langEl.textContent = `${LANG_NAMES[code] || 'Tự nhận diện'} → ${LANG_NAMES[targetLang] || targetLang}`;
        };
        // Local guess is only a quick preview: the block can be in another language than the selection
        // (an English term inside a Vietnamese paragraph). The engine's own detection replaces it.
        let guess = '';
        let engineLang = '';
        detectLang(sample).then((code) => {
            guess = code;
            if (id === popupRequestId && !engineLang) setLangLabel(code);
        });

        // forceAI=false keeps the cascade; context is used when it falls back to AI
        const response = await translateText(text, targetLang, apiKey, forceAI, lastSelectedContext);
        if (id !== popupRequestId) return;
        engineLang = toLangCode(response?.detectedLanguage);
        const translated = String(response?.data?.translation ?? response?.data ?? '').trim();
        if (engineLang) setLangLabel(engineLang);
        // No engine detection and the guess says "same as target" while the text clearly changed → don't claim it.
        else if (guess === targetLang && translated && translated.toLowerCase() !== text.trim().toLowerCase()) setLangLabel('');
        renderPopupResult(response, forceAI, text);
    } catch (error) {
        if (id !== popupRequestId) return;
        resultDiv.removeAttribute('aria-busy');
        resultDiv.innerHTML = `
      <div class="qp-error" role="alert">
        ${icon('circle-alert', { size: 16 })}
        <div>
          <div class="qp-error-title">${forceAI ? 'Dịch AI thất bại' : 'Không dịch được'}</div>
          <div class="qp-error-desc">${escapeHtml(errorText(error))}</div>
          <div class="qp-error-actions">
            <button type="button" class="btn btn--secondary btn--xs" data-act="retry">${icon('rotate-cw', { size: 14 })}<span>Thử lại</span></button>
            ${forceAI ? '' : `<button type="button" class="btn btn--ghost btn--xs" data-act="ai">${icon('sparkles', { size: 14 })}<span>Dùng AI</span></button>`}
          </div>
        </div>
      </div>`;
        positionPopup();
    }
}

function renderPopupResult(response, forceAI, text) {
    const resultDiv = $ui('ai-translator-popup-result');
    const source = forceAI ? 'ai' : response?.source || 'ai';
    const resData = response?.data ?? response;
    let html;

    if (resData && typeof resData === 'object' && resData.dictionary) {
        // Single word / short phrase: headword + translation + parts of speech
        lastDictionaryData = resData.dictionary || [];
        lastTranslation = String(resData.translation ?? '');
        html = `<div class="qp-word">${escapeHtml(text)}</div><div class="qp-text">${escapeHtml(lastTranslation)}</div>`;
        lastDictionaryData.forEach((group) => {
            const meanings = group.meanings || [];
            const words = meanings.map((m) => m.word).join(', ');
            const detail = meanings
                .map((m) => (m.related && m.related.length ? `${m.word} (${m.related.join(', ')})` : m.word))
                .join('; ');
            html += `<div class="qp-pos"><span class="qp-pos-tag">${escapeHtml(group.type)}</span><span class="qp-pos-text" title="${escapeHtml(detail)}">${escapeHtml(words)}</span></div>`;
        });
    } else {
        lastDictionaryData = null;
        lastTranslation = String(resData && typeof resData === 'object' ? resData.translation ?? '' : resData);
        html = `<div class="qp-text">${escapeHtml(lastTranslation)}</div>`;
    }

    resultDiv.removeAttribute('aria-busy');
    resultDiv.innerHTML = html;
    $ui('ai-translator-popup-source').innerHTML = renderSourceBadge(source);
    setPopupBusy(false, source);
    positionPopup();

    // Usage tracking: MyMemory by chars, Gemini by requests; Google is free.
    if (source === 'mymemory') trackMyMemoryUsage(text.length);
    else if (source === 'ai') trackUsage('aiTranslateCount', 'aiTranslateLastDate');
}

function hideTranslatePopup() {
    if (!translatePopup) return;
    popupRequestId++; // ignore any in-flight response
    translatePopup.hidden = true;
    TTS.stop();
    $ui('ai-translator-popup-speak')?.classList.remove('is-playing');
}

async function copyTranslation() {
    if (!lastTranslation) return;
    const copyBtn = $ui('ai-translator-popup-copy');
    try {
        await navigator.clipboard.writeText(lastTranslation);
        copyBtn.innerHTML = icon('check', { size: 14 });
        setTimeout(() => {
            copyBtn.innerHTML = icon('copy', { size: 14 });
        }, 1500);
    } catch (error) {
        console.error('[AI Translator] Failed to copy:', error);
        showToast({ type: 'error', title: 'Không sao chép được', desc: 'Trang này chặn quyền ghi clipboard.' });
    }
}

function openFlashcards() {
    chrome.runtime.sendMessage({ action: 'openFlashcards' });
}

function saveFlashcard() {
    const saveBtn = $ui('ai-translator-popup-save');
    const word = lastSelectedText;
    if (!word || !lastTranslation || saveBtn.disabled) return;

    // Extension was reloaded/updated: this orphaned content script can't message it anymore.
    if (!chrome.runtime?.id) {
        showToast({ type: 'error', title: 'Không lưu được', desc: 'Tiện ích vừa cập nhật — hãy tải lại trang.' });
        return;
    }
    saveBtn.classList.add('loading');
    saveBtn.innerHTML = `${icon('loader-circle', { size: 14 })}<span>Đang lưu…</span>`;

    chrome.runtime.sendMessage({
        action: 'saveFlashcard',
        data: {
            word,
            translation: lastTranslation,
            context: window.location.href,
            example: lastSelectedContext,
            dictionary: lastDictionaryData || [],
        },
    }, (response) => {
        const err = chrome.runtime.lastError;
        saveBtn.classList.remove('loading');
        if (!err && response && response.success) {
            saveBtn.innerHTML = `${icon('bookmark-check', { size: 14 })}<span>Đã lưu</span>`;
            setTimeout(() => {
                saveBtn.innerHTML = `${icon('bookmark-plus', { size: 14 })}<span>Lưu thẻ</span>`;
            }, 2000);
            showToast({
                type: 'success',
                title: response.duplicate ? 'Từ này đã có trong thẻ từ' : 'Đã lưu vào thẻ từ',
                desc: word,
                action: { label: 'Xem', onClick: openFlashcards },
            });
        } else {
            saveBtn.innerHTML = `${icon('bookmark-plus', { size: 14 })}<span>Lưu thẻ</span>`;
            showToast({
                type: 'error',
                title: 'Không lưu được',
                desc: err ? errorText(err) : response?.error || 'Thử lại sau.',
            });
        }
    });
}

function speakPopupText() {
    const speakBtn = $ui('ai-translator-popup-speak');

    // Stop only if something is really playing; a stale class must not swallow the click.
    if (speakBtn.classList.contains('is-playing') && TTS.isSpeaking()) {
        TTS.stop();
        speakBtn.classList.remove('is-playing');
        return;
    }
    speakBtn.classList.remove('is-playing');

    // The user wants to hear the *original* text
    let textToSpeak = lastSelectedText;

    if (!textToSpeak) return;

    chrome.storage.local.get(['savedTargetLang'], (data) => {
        const targetLang = data.savedTargetLang || 'vi';
        const cleanText = textToSpeak.replace(/<[^>]*>?/gm, '');

        chrome.i18n.detectLanguage(cleanText, (result) => {
            let lang = 'en-US';

            if (result && result.languages && result.languages.length > 0) {
                const detected = result.languages[0].language;
                const langMap = {
                    en: 'en-US',
                    vi: 'vi-VN',
                    es: 'es-ES',
                    fr: 'fr-FR',
                    de: 'de-DE',
                    it: 'it-IT',
                    pt: 'pt-PT',
                    ru: 'ru-RU',
                    ja: 'ja-JP',
                    ko: 'ko-KR',
                    zh: 'zh-CN',
                    ar: 'ar-SA',
                    hi: 'hi-IN',
                };
                lang = langMap[detected] || detected;
            } else {
                if (/[가-힣]/.test(cleanText)) lang = 'ko-KR';
                else if (/[぀-ヿ]/.test(cleanText)) lang = 'ja-JP';
                else if (/[一-鿿]/.test(cleanText)) lang = 'zh-CN';
                else if (targetLang === 'en') lang = 'vi-VN';
            }

            TTS.speak(cleanText, {
                lang,
                onstart: () => speakBtn.classList.add('is-playing'),
                onend: (err) => {
                    speakBtn.classList.remove('is-playing');
                    if (err && !TTS.isInterruption(err)) {
                        showToast({ type: 'error', title: 'Không đọc được', desc: 'Trình duyệt không đọc được văn bản này.' });
                    }
                },
            });
        });
    });
}

// ========== TOAST ==========

// One toast at a time, bottom-right (components.css .toast-stack/.toast). role="status".
function showToast({ type = 'success', title, desc = '', action = null, duration = 3000 }) {
    const layer = getUILayer();
    if (!layer) return null;
    let stack = $ui('ai-toast-stack');
    if (!stack) {
        stack = document.createElement('div');
        stack.id = 'ai-toast-stack';
        stack.className = 'toast-stack';
        layer.appendChild(stack);
    }
    stack.replaceChildren();

    const iconName = { success: 'circle-check', error: 'circle-x', info: 'loader-circle' }[type];
    const toast = document.createElement('div');
    toast.id = 'ai-notification';
    toast.className = `toast toast--${type}`;
    toast.setAttribute('role', 'status');
    toast.innerHTML = `
      ${icon(iconName, { size: 16, className: type === 'info' ? 'toast-info spin' : '' })}
      <div class="toast-body">
        <div class="toast-title">${escapeHtml(title)}</div>
        ${desc ? `<div class="toast-desc">${escapeHtml(desc)}</div>` : ''}
      </div>
      ${action ? `<button type="button" class="btn btn--ghost btn--xs toast-action">${escapeHtml(action.label)}</button>` : ''}
      ${iconBtn('ai-toast-close', 'x', 'Đóng', 'btn-muted')}`;
    toast.querySelector('#ai-toast-close').addEventListener('click', () => toast.remove());
    if (action) {
        toast.querySelector('.toast-action').addEventListener('click', () => {
            toast.remove();
            action.onClick();
        });
    }
    stack.appendChild(toast);
    if (duration) setTimeout(() => toast.remove(), duration);
    return toast;
}

// ========== TRANSLATION API ==========

// After the extension is reloaded/updated, this orphaned content script throws
// "Extension context invalidated" on every chrome.* call — show something the user can act on.
function errorText(err) {
    const msg = err?.message || String(err || '');
    if (!chrome.runtime?.id || /context invalidated/i.test(msg)) return 'Tiện ích vừa cập nhật — hãy tải lại trang.';
    return msg || 'Thử lại sau.';
}

async function translateText(text, targetLang, apiKey, forceAI = false, context = '') {
    // Note: We don't block on missing apiKey here anymore because MyMemory might work without it.
    // The background script will handle missing key error if it needs to fallback to AI.

    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(
            {
                action: 'callTranslateAPI',
                text: text,
                targetLang: targetLang,
                forceAI: forceAI,
                context: context,
            },
            (response) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }

                if (response && response.success) {
                    // Return the whole response object (data + source) so UI can decide
                    // We also keep backward compatibility if some caller expects just string?
                    // No, callers are updated to handle object.
                    resolve(response);
                } else {
                    reject(new Error(response ? response.error : 'Unknown error'));
                }
            }
        );
    });
}

// ========== USAGE TRACKING ==========

async function trackUsage(countKey, dateKey) {
    try {
        const data = await chrome.storage.local.get([countKey, dateKey]);
        const today = new Date().toDateString();

        if (data[dateKey] !== today) {
            await chrome.storage.local.set({
                [countKey]: 1,
                [dateKey]: today,
            });
        } else {
            await chrome.storage.local.set({
                [countKey]: (data[countKey] || 0) + 1,
            });
        }
    } catch (error) {
        console.error('[AI Translator] Failed to track usage:', error);
    }
}

async function trackMyMemoryUsage(charCount) {
    const MY_MEMORY_CHARS = 'myMemoryChars';
    const MY_MEMORY_LAST_DATE = 'myMemoryLastDate';

    try {
        const data = await chrome.storage.local.get([
            MY_MEMORY_CHARS,
            MY_MEMORY_LAST_DATE,
        ]);
        const today = new Date().toDateString();

        if (data[MY_MEMORY_LAST_DATE] !== today) {
            // New day, reset
            await chrome.storage.local.set({
                [MY_MEMORY_CHARS]: charCount,
                [MY_MEMORY_LAST_DATE]: today,
            });
        } else {
            // Same day, accumulate
            await chrome.storage.local.set({
                [MY_MEMORY_CHARS]: (data[MY_MEMORY_CHARS] || 0) + charCount,
            });
        }
    } catch (error) {
        console.error('[AI Translator] Failed to track MyMemory usage:', error);
    }
}

// ========== EVENT LISTENERS ==========

// Text selection - show translate icon
document.addEventListener('mouseup', (e) => {
    // Ignore mouseups inside our own UI (e.g. selecting text in the popup)
    if (pathHas(e, uiHost)) return;
    // Small delay to let selection complete
    setTimeout(() => {
        const selection = window.getSelection();
        const selectedText = selection.toString().trim();

        if (selectedText && selectedText.length > 0) {
            lastSelectedText = selectedText;
            try {
                lastSelectionRange = selection.getRangeAt(0).cloneRange();
                lastSelectedContext = extractContextSentence(selection, selectedText);
            } catch (err) {
                lastSelectedContext = '';
            }
            showTranslateIcon();
        } else {
            hideTranslateIcon();
        }
    }, 10);
});

// Hide icon when clicking elsewhere
// Use mousedown but check if target is not part of text selection
document.addEventListener('mousedown', (e) => {
    // Grammar dialog is a popover: any press outside closes it
    const dialog = $ui('ai-grammar-diff');
    if (dialog && !pathHas(e, dialog)) dialog.remove();

    if (translateIcon && !pathHas(e, uiHost)) {
        const selection = window.getSelection();
        // Only hide if clicking outside and selection is collapsed (no text selected)
        if (selection.isCollapsed) {
            // Add a small delay to allow text selection to complete
            setTimeout(() => {
                const newSelection = window.getSelection();
                if (
                    newSelection.isCollapsed ||
                    newSelection.toString().trim().length === 0
                ) {
                    hideTranslateIcon();
                    hideTranslatePopup();
                }
            }, 50);
        }
    }
});

// Esc closes the grammar dialog, then the quick popup (returning focus to the selection).
document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const dialog = $ui('ai-grammar-diff');
    if (dialog) {
        dialog.remove();
        return;
    }
    if (translatePopup && !translatePopup.hidden) {
        hideTranslatePopup();
        try {
            if (lastSelectionRange) {
                const sel = window.getSelection();
                sel.removeAllRanges();
                sel.addRange(lastSelectionRange);
            }
        } catch (err) {
            // Range may point into nodes that no longer exist
        }
    }
}, true);

// Listen for messages from extension
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getSelectedText') {
        // Live selection only: a stale lastSelectedText would overwrite what the user typed in the side panel.
        sendResponse({ text: window.getSelection().toString().trim() });
    } else if (request.action === 'translateFromContextMenu') {
        lastSelectedText = request.text || window.getSelection().toString().trim();
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            try {
                lastSelectionRange = selection.getRangeAt(0).cloneRange();
                lastSelectedContext = extractContextSentence(selection, lastSelectedText);
            } catch (err) {
                lastSelectedContext = '';
            }
        } else {
            lastSelectedContext = '';
        }
        showTranslatePopup();
        sendResponse({ success: true });
    } else if (request.action === 'checkGrammarFromContextMenu') {
        handleGrammarCheck(request.text);
        sendResponse({ success: true });
    } else if (request.action === 'translateFromShortcut') {
        let text = window.getSelection().toString().trim();

        // Fallback to last selected text if current selection is empty
        if (!text && lastSelectedText) {
            text = lastSelectedText;
        }

        if (text) {
            const selection = window.getSelection();
            // Fresh selection → refresh range and context sentence (else keep the previous ones).
            if (selection.toString().trim() && selection.rangeCount > 0) {
                try {
                    lastSelectionRange = selection.getRangeAt(0).cloneRange();
                    lastSelectedContext = extractContextSentence(selection, text);
                } catch (err) {
                    lastSelectedContext = '';
                }
            }
            lastSelectedText = text;
            showTranslatePopup();
        } else {
            showToast({ type: 'error', title: 'Chưa chọn văn bản', desc: 'Hãy bôi đen đoạn văn cần dịch.' });
        }
        sendResponse({ success: true });
    } else if (request.action === 'checkGrammarFromShortcut') {
        const text = window.getSelection().toString().trim() || lastSelectedText;
        handleGrammarCheck(text);
        sendResponse({ success: true });
    } else if (request.action === 'settingsUpdated') {
        loadSettings().then(() => {
            if (inlineTranslationEnabled && !translateIcon) createTranslateIcon();
        });
        sendResponse({ success: true });
    }
    return true;
});

// ========== GRAMMAR CHECK ==========

async function handleGrammarCheck(text) {
    if (!text) {
        text = window.getSelection().toString().trim();
    }

    if (!text) {
        showToast({ type: 'error', title: 'Chưa chọn văn bản', desc: 'Hãy bôi đen đoạn văn cần kiểm tra ngữ pháp.' });
        return;
    }

    let anchor = null;
    try {
        const sel = window.getSelection();
        const rect = sel.rangeCount && !sel.isCollapsed ? sel.getRangeAt(0).getBoundingClientRect() : null;
        if (rect && (rect.width || rect.height)) anchor = { rect, alignRight: false };
    } catch (e) {
        anchor = null;
    }

    const pending = showToast({ type: 'info', title: 'Đang kiểm tra ngữ pháp…', duration: 15000 });

    try {
        const result = await checkGrammar(text);
        pending?.remove();

        if (result.data !== text) {
            showGrammarDiff(text, result.data, result.source, anchor);
        } else {
            showToast({ type: 'success', title: 'Không có lỗi ngữ pháp', desc: 'Văn bản của bạn ổn rồi.' });
        }
    } catch (error) {
        console.error('[AI Translator] Grammar check error:', error);
        pending?.remove();
        showToast({ type: 'error', title: 'Kiểm tra ngữ pháp thất bại', desc: errorText(error) });
    }
}

async function checkGrammar(text, forceAI = false, background = false) {
    // LanguageTool works without a key; the background handles a missing key if it falls back to AI.
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(
            {
                action: 'callGrammarCheckAPI',
                text: text,
                forceAI: forceAI,
                background: background,
            },
            async (response) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }

                if (response && response.success) {
                    // Track usage on success
                    await trackUsage('grammarCheckCount', 'grammarLastDate');
                    resolve({ data: response.data, source: response.source });
                } else {
                    reject(new Error(response ? response.error : 'Unknown error'));
                }
            }
        );
    });
}

// Word diff → HTML (<del>/<ins>, styled by components.css .diff) + number of changed spans.
// Consecutive removed/added words form one correction ("everyday" → "every day" counts once).
function renderDiff(original, corrected) {
    let html = '';
    let count = 0;
    let del = [];
    let ins = [];
    const flush = () => {
        if (!del.length && !ins.length) return;
        count++;
        if (del.length) html += `<del>${escapeHtml(del.join(' '))}</del>`;
        if (ins.length) html += `<ins>${escapeHtml(ins.join(' '))}</ins>`;
        html += ' ';
        del = [];
        ins = [];
    };
    diffWords(original, corrected).forEach((part) => {
        if (part.removed) del.push(part.value);
        else if (part.added) ins.push(part.value);
        else {
            flush();
            html += escapeHtml(part.value) + ' ';
        }
    });
    flush();
    return { html: html.trim(), count };
}

// Grammar dialog (380px popover). anchor: { rect (viewport), alignRight } — placed below it,
// flipped above if needed; centered when there is no anchor.
function showGrammarDiff(original, corrected, source = 'languagetool', anchor = null) {
    $ui('ai-grammar-diff')?.remove();

    const { html, count } = renderDiff(original, corrected);
    const isAI = source === 'ai';
    // Plain inputs/textareas get "Áp dụng"; contenteditable keeps copy-only (replacing would drop rich formatting).
    const target = anchor?.target;
    const canApply = !!target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT');

    const dialog = document.createElement('div');
    dialog.id = 'ai-grammar-diff';
    dialog.className = 'lp-overlay gd';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-label', 'Sửa ngữ pháp');
    dialog.tabIndex = -1;
    dialog.innerHTML = `
    <div class="gd-head">
      ${icon('spell-check', { size: 15 })}
      <span class="gd-title">Sửa ngữ pháp</span>
      <span class="gd-count">${count} lỗi</span>
      <div class="spacer"></div>
      ${renderSourceBadge(source)}
      ${iconBtn('ai-grammar-close-btn', 'x', 'Đóng', 'btn-muted')}
    </div>
    <div class="gd-body diff">${html}</div>
    <div class="gd-bar">
      ${canApply ? `<button type="button" id="ai-apply-corrected" class="btn btn--primary btn--sm">${icon('check', { size: 14 })}<span>Áp dụng</span></button>` : ''}
      <button type="button" id="ai-copy-corrected" class="btn ${canApply ? 'btn--secondary' : 'btn--primary'} btn--sm">${icon('copy', { size: 14 })}<span>Sao chép bản sửa</span></button>
      ${isAI ? '' : `<button type="button" id="ai-deep-check" class="btn btn--secondary btn--sm">${icon('sparkles', { size: 14 })}<span>Kiểm tra sâu (AI)</span></button>`}
      <div class="spacer"></div>
      <button type="button" id="ai-grammar-dismiss" class="btn btn--ghost btn--sm">Bỏ qua</button>
    </div>
  `;

    getUILayer().appendChild(dialog);

    // Position (fixed → viewport coords)
    const M = 8;
    const w = dialog.offsetWidth;
    const h = dialog.offsetHeight;
    let left = (window.innerWidth - w) / 2;
    let top = (window.innerHeight - h) / 2;
    if (anchor) {
        const r = anchor.rect;
        left = anchor.alignRight ? r.right - w : r.left;
        top = r.bottom + 8;
        if (top + h > window.innerHeight - M) top = r.top - 8 - h;
    }
    dialog.style.left = Math.max(M, Math.min(left, window.innerWidth - w - M)) + 'px';
    dialog.style.top = Math.max(M, Math.min(top, window.innerHeight - h - M)) + 'px';
    dialog.focus({ preventScroll: true });

    $ui('ai-grammar-close-btn').addEventListener('click', () => dialog.remove());
    $ui('ai-grammar-dismiss').addEventListener('click', () => dialog.remove());

    if (canApply) {
        $ui('ai-apply-corrected').addEventListener('click', () => {
            if (applyCorrection(target, original, corrected)) {
                dialog.remove();
                showToast({ type: 'success', title: 'Đã áp dụng bản sửa' });
            } else {
                showToast({ type: 'error', title: 'Không áp dụng được', desc: 'Nội dung ô đã thay đổi — hãy kiểm tra lại.' });
            }
        });
    }

    $ui('ai-copy-corrected').addEventListener('click', async () => {
        const btn = $ui('ai-copy-corrected');
        try {
            await navigator.clipboard.writeText(corrected);
            btn.innerHTML = `${icon('check', { size: 14 })}<span>Đã sao chép</span>`;
            setTimeout(() => dialog.remove(), 1200);
        } catch (error) {
            console.error('[AI Translator] Failed to copy:', error);
            showToast({ type: 'error', title: 'Không sao chép được', desc: 'Trang này chặn quyền ghi clipboard.' });
        }
    });

    if (!isAI) {
        $ui('ai-deep-check').addEventListener('click', async () => {
            const btn = $ui('ai-deep-check');
            btn.classList.add('loading');
            btn.innerHTML = `${icon('loader-circle', { size: 14 })}<span>Đang kiểm tra…</span>`;

            try {
                const result = await checkGrammar(original, true); // forceAI = true
                if (!dialog.isConnected) return;
                if (result.data === original) {
                    dialog.remove();
                    showToast({ type: 'success', title: 'Không có lỗi ngữ pháp', desc: 'AI không tìm thấy lỗi nào.' });
                } else {
                    showGrammarDiff(original, result.data, result.source, anchor);
                }
            } catch (error) {
                btn.classList.remove('loading');
                btn.innerHTML = `${icon('sparkles', { size: 14 })}<span>Kiểm tra sâu (AI)</span>`;
                showToast({ type: 'error', title: 'Kiểm tra sâu thất bại', desc: errorText(error) });
            }
        });
    }
}

// Replace the checked text inside an input/textarea. insertText keeps the page's undo stack and fires
// a real input event (React/Vue see it); plain value assignment is the fallback.
function applyCorrection(el, original, corrected) {
    if (!el.isConnected || el.value.trim() !== original) return false; // user edited since the check
    const next = el.value.replace(original, corrected);
    el.focus();
    el.select();
    if (!document.execCommand('insertText', false, next)) {
        el.value = next;
        el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return true;
}

// Simple word diff algorithm
function diffWords(string1, string2) {
    const words1 = string1.split(/\s+/);
    const words2 = string2.split(/\s+/);

    // Using a simplified diff (LCS based typically, but here we can use a simpler approach for MVP)
    // Actually, let's implement a basic LCS for better results
    const matrix = [];
    for (let i = 0; i <= words1.length; i++) {
        matrix[i] = new Array(words2.length + 1).fill(0);
    }

    for (let i = 1; i <= words1.length; i++) {
        for (let j = 1; j <= words2.length; j++) {
            if (words1[i - 1] === words2[j - 1]) {
                matrix[i][j] = matrix[i - 1][j - 1] + 1;
            } else {
                matrix[i][j] = Math.max(matrix[i - 1][j], matrix[i][j - 1]);
            }
        }
    }

    const diff = [];
    let i = words1.length;
    let j = words2.length;

    while (i > 0 || j > 0) {
        if (i > 0 && j > 0 && words1[i - 1] === words2[j - 1]) {
            diff.unshift({ value: words1[i - 1], added: false, removed: false });
            i--;
            j--;
        } else if (j > 0 && (i === 0 || matrix[i][j - 1] >= matrix[i - 1][j])) {
            diff.unshift({ value: words2[j - 1], added: true, removed: false });
            j--;
        } else if (i > 0 && (j === 0 || matrix[i][j - 1] < matrix[i - 1][j])) {
            diff.unshift({ value: words1[i - 1], added: false, removed: true });
            i--;
        }
    }

    return diff;
}

// Monitor for dynamically added inputs (basic grammar check)
const observer = new MutationObserver((mutations) => {
    if (!grammarCheckEnabled) return;

    mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
            if (node.nodeType === 1) {
                if (
                    node.tagName === 'TEXTAREA' ||
                    (node.tagName === 'INPUT' && node.type === 'text') ||
                    (node.getAttribute &&
                        node.getAttribute('contenteditable') === 'true')
                ) {
                    setupGrammarCheck(node);
                }

                const textareas = node.querySelectorAll?.('textarea');
                const inputs = node.querySelectorAll?.('input[type="text"]');
                const editables = node.querySelectorAll?.(
                    '[contenteditable="true"]'
                );

                textareas?.forEach((el) => setupGrammarCheck(el));
                inputs?.forEach((el) => setupGrammarCheck(el));
                editables?.forEach((el) => setupGrammarCheck(el));
            }
        });
    });
});

function setupGrammarCheck(element) {
    if (grammarTimeouts.has(element)) return;
    const ac = (element.getAttribute('autocomplete') || '').toLowerCase();
    if (element.getAttribute('spellcheck') === 'false' || ac === 'off' || ac.startsWith('cc-') || ac === 'one-time-code') return;

    element.addEventListener('input', () => {
        if (!grammarCheckEnabled) return;

        // Remove existing indicator if any
        removeGrammarIndicator(element);

        const text = element.value?.trim() || element.textContent?.trim() || '';
        if (text.length < 5 || text.length > 5000) return;

        if (grammarTimeouts.has(element)) {
            clearTimeout(grammarTimeouts.get(element));
        }

        // Reduced debounce to 1.5s as requested
        const timeout = setTimeout(async () => {
            try {
                const result = await checkGrammar(text, false, true);
                // Drop stale results: the user kept typing or left the field while the check ran.
                const current = element.value?.trim() || element.textContent?.trim() || '';
                if (current !== text || !element.matches(':focus')) return;
                if (result.data !== text) {
                    showGrammarIndicator(element, text, result.data, result.source);
                }
            } catch (error) {
                // Silently fail
            }
        }, 1500);

        grammarTimeouts.set(element, timeout);
    });
}

// Grammar badge at the field's bottom-right (inset 8px) showing the error count; hover expands to "N lỗi ngữ pháp".
function showGrammarIndicator(element, original, corrected, source) {
    removeGrammarIndicator(element); // Ensure clean slate

    const { count } = renderDiff(original, corrected);
    const label = count ? `${count} lỗi ngữ pháp` : 'Gợi ý ngữ pháp';

    const indicator = document.createElement('button');
    indicator.type = 'button';
    indicator.className = 'ai-grammar-indicator';
    indicator.title = label;
    indicator.setAttribute('aria-label', label);
    indicator.innerHTML = `<span class="gdot" aria-hidden="true">${count || '!'}</span><span class="gdot-label">${escapeHtml(label)}</span>`;

    // Document coordinates so it scrolls with the field. The button is anchored by its right
    // edge / vertical center (translate(-100%,-50%)): +7 = its right padding + border.
    const rect = element.getBoundingClientRect();
    indicator.style.left = `${rect.right + window.scrollX - 8 + 7}px`;
    indicator.style.top = `${rect.bottom + window.scrollY - 8 - 5}px`;

    // Keep focus in the field so clicking the indicator doesn't trigger blur-removal.
    indicator.addEventListener('mousedown', (e) => e.preventDefault());
    indicator.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        showGrammarDiff(original, corrected, source, { rect: element.getBoundingClientRect(), alignRight: true, target: element });
        indicator.remove();
    });
    element.addEventListener('blur', () => removeGrammarIndicator(element), { once: true });

    // Store reference on element for easy removal
    element.dataset.aiGrammarId = Date.now();
    indicator.dataset.forElementId = element.dataset.aiGrammarId;

    getUILayer().appendChild(indicator);
}

function removeGrammarIndicator(element) {
    if (element.dataset.aiGrammarId) {
        const existing = uiRoot?.querySelector(
            `.ai-grammar-indicator[data-for-element-id="${element.dataset.aiGrammarId}"]`
        );
        if (existing) existing.remove();
    }
}

// ========== HOVER TRANSLATION ==========

const HOVER_CACHE_TTL = 5 * 60 * 1000; // 5 phút
const HOVER_DELAY = 400;
const HOVER_TAG_BLACKLIST = new Set(['INPUT', 'TEXTAREA', 'CODE', 'PRE', 'SCRIPT', 'STYLE', 'SELECT', 'BUTTON']);

const HOVER_BLOCK_TAGS = new Set(['P', 'DIV', 'LI', 'TD', 'TH', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'SPAN', 'A']);

function getSentenceAtPoint(x, y) {
    try {
        const range = document.caretRangeFromPoint(x, y);
        if (!range || range.startContainer.nodeType !== Node.TEXT_NODE) return null;

        const textNode = range.startContainer;
        const parent = textNode.parentElement;
        if (!parent) return null;

        // Blacklist check
        if (HOVER_TAG_BLACKLIST.has(parent.tagName)) return null;
        if (parent.closest('[contenteditable="true"]')) return null;
        if (uiHost && (parent === uiHost || uiHost.contains(parent))) return null;

        // Find nearest block-level ancestor to get full sentence context
        let blockEl = parent;
        while (blockEl.parentElement && !HOVER_BLOCK_TAGS.has(blockEl.tagName)) {
            blockEl = blockEl.parentElement;
        }

        // Walk text nodes in blockEl to find cursor's global char offset
        const treeWalker = document.createTreeWalker(blockEl, NodeFilter.SHOW_TEXT);
        // Offsets and sentence boundaries must use the same raw text.
        let fullText = '';
        let cursorGlobalOffset = null;
        const nodes = []; // [textNode, start offset in fullText]
        let node;

        while ((node = treeWalker.nextNode())) {
            if (node === textNode) cursorGlobalOffset = fullText.length + range.startOffset;
            nodes.push([node, fullText.length]);
            fullText += node.textContent;
        }

        if (cursorGlobalOffset === null || fullText.trim().length < 3) return null;

        // Find sentence boundaries (split on . ? ! newlines)
        const sentenceEndRe = /[.?!。！？]/;
        let start = cursorGlobalOffset;
        let end = cursorGlobalOffset;

        while (start > 0 && !sentenceEndRe.test(fullText[start - 1])) start--;
        while (end < fullText.length && !sentenceEndRe.test(fullText[end])) end++;
        if (end < fullText.length && sentenceEndRe.test(fullText[end])) end++; // include ending punctuation

        const sentence = fullText.slice(start, end).replace(/\s+/g, ' ').trim();
        if (!sentence || sentence.length < 3 || sentence.length > 600) return null;

        // Range over the sentence (whitespace trimmed) for tooltip placement + underline.
        while (start < end && /\s/.test(fullText[start])) start++;
        while (end > start && /\s/.test(fullText[end - 1])) end--;
        const locate = (off) => {
            for (let i = nodes.length - 1; i >= 0; i--) {
                if (nodes[i][1] <= off) return [nodes[i][0], Math.min(off - nodes[i][1], nodes[i][0].length)];
            }
            return [nodes[0][0], 0];
        };
        const sentenceRange = document.createRange();
        sentenceRange.setStart(...locate(start));
        sentenceRange.setEnd(...locate(end));
        const rects = [...sentenceRange.getClientRects()].filter((r) => r.width && r.height);

        return { sentence, rect: range.getBoundingClientRect(), rects, range: sentenceRange, element: blockEl };
    } catch (e) {
        return null;
    }
}

// Dotted underline on the hovered sentence via the CSS Custom Highlight API (no DOM changes).
let hoverHighlightReady = false;
function setHoverHighlight(range) {
    try {
        if (!window.CSS?.highlights || typeof Highlight === 'undefined') return;
        if (!hoverHighlightReady) {
            const sheet = new CSSStyleSheet();
            sheet.replaceSync('::highlight(lingo-hover){text-decoration:underline dotted #6366f1;text-decoration-thickness:1.5px;text-underline-offset:3px}');
            document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
            hoverHighlightReady = true;
        }
        if (range) CSS.highlights.set('lingo-hover', new Highlight(range));
        else CSS.highlights.delete('lingo-hover');
    } catch (e) {
        // Decorative only
    }
}

function createHoverTooltip() {
    if (hoverTooltip) return;
    if (!document.body) return;

    hoverTooltip = document.createElement('div');
    hoverTooltip.className = 'ai-hover-tooltip';
    hoverTooltip.setAttribute('role', 'tooltip');
    hoverTooltip.hidden = true;
    getUILayer().appendChild(hoverTooltip);
}

// Dark tooltip 10px above the sentence (arrow at its start), flipped below if there's no room.
function showHoverTooltip(hit, data, source) {
    if (!hoverTooltip) createHoverTooltip();
    if (!hoverTooltip) return;

    if (data === null) {
        hoverTooltip.innerHTML = '<span class="tt-loading">Đang dịch…</span>';
    } else {
        const translation = data && typeof data === 'object' ? data.translation : String(data);
        const label = SOURCES[source]?.label;
        hoverTooltip.innerHTML = escapeHtml(translation) + (label ? `<span class="tt-src">${label}</span>` : '');
    }
    hoverTooltip.insertAdjacentHTML('beforeend', '<span class="tt-arrow"></span>');

    // Measure actual size before positioning
    hoverTooltip.style.visibility = 'hidden';
    hoverTooltip.hidden = false;
    const w = hoverTooltip.offsetWidth;
    const h = hoverTooltip.offsetHeight;
    hoverTooltip.style.visibility = '';

    const M = 8;
    const first = hit.rects[0] || hit.rect;
    const last = hit.rects[hit.rects.length - 1] || hit.rect;
    let below = false;
    let top = first.top - 10 - h;
    let anchorX = first.left;
    if (top < M) {
        below = true;
        top = last.bottom + 10;
        anchorX = last.left;
    }
    const left = Math.max(M, Math.min(anchorX, window.innerWidth - w - M));
    const arrowX = Math.max(8, Math.min(anchorX + 14 - left, w - 16));

    hoverTooltip.classList.toggle('is-below', below);
    hoverTooltip.style.setProperty('--arrow-x', arrowX + 'px');
    hoverTooltip.style.top = top + window.scrollY + 'px';
    hoverTooltip.style.left = left + window.scrollX + 'px';
    setHoverHighlight(hit.range);
}

function hideHoverTooltip() {
    clearTimeout(hoverDebounceTimer);
    hoverDebounceTimer = null;
    if (hoverTooltip) hoverTooltip.hidden = true;
    setHoverHighlight(null);
    lastHoveredWord = '';
    currentHoveredElement = null;
}

async function translateHoveredSentence(hit) {
    const sentence = hit.sentence;
    // Check cache first (failures are negative-cached too)
    const cached = hoverCache.get(sentence);
    if (cached && Date.now() - cached.timestamp < HOVER_CACHE_TTL) {
        if (cached.failed || lastHoveredWord !== sentence) return;
        showHoverTooltip(hit, cached.data, cached.source);
        return;
    }

    // Show loading state
    showHoverTooltip(hit, null);

    try {
        const { savedTargetLang } = await chrome.storage.local.get(['savedTargetLang']);
        const targetLang = savedTargetLang || 'vi';

        chrome.runtime.sendMessage(
            { action: 'callTranslateAPI', text: sentence, targetLang, skipHistory: true, background: true },
            (response) => {
                if (chrome.runtime.lastError) return;
                if (!response?.success) hoverCache.set(sentence, { failed: true, timestamp: Date.now() });
                // Discard if user moved away before response arrived
                if (lastHoveredWord !== sentence) return;

                if (response && response.success) {
                    const resData = response.data;
                    const displayData = typeof resData === 'object' ? resData : { translation: String(resData) };
                    hoverCache.set(sentence, { data: displayData, source: response.source, timestamp: Date.now() });
                    showHoverTooltip(hit, displayData, response.source);
                } else {
                    hideHoverTooltip();
                }
            }
        );
    } catch (e) {
        hideHoverTooltip();
    }
}

// Hide tooltip when clicking outside (not on the tooltip itself)
document.addEventListener('click', (e) => {
    if (lastHoveredWord && !pathHas(e, hoverTooltip)) {
        hideHoverTooltip();
    }
}, true);

// Hide tooltip when mouse leaves the page
window.addEventListener('blur', hideHoverTooltip);
document.addEventListener('mouseleave', hideHoverTooltip);

function scheduleHoverTranslate(x, y) {
    clearTimeout(hoverDebounceTimer);
    hoverDebounceTimer = setTimeout(() => {
        const result = getSentenceAtPoint(x, y);
        if (!result) {
            hideHoverTooltip();
            return;
        }
        if (result.sentence === lastHoveredWord) return; // same sentence, tooltip already showing
        lastHoveredWord = result.sentence;
        currentHoveredElement = result.element;
        translateHoveredSentence(result);
    }, HOVER_DELAY);
}

// Hover translation needs Alt (Option on Mac) held: plain mouse movement never sends page text out.
let lastPointer = null;
document.addEventListener('keydown', (e) => {
    // Pressing Alt while the pointer already rests on text translates without moving the mouse.
    if (e.key === 'Alt' && !e.repeat && hoverTranslationEnabled && lastPointer) {
        scheduleHoverTranslate(lastPointer.x, lastPointer.y);
    }
}, true);
document.addEventListener('keyup', (e) => {
    if (e.key === 'Alt') clearTimeout(hoverDebounceTimer);
}, true);
window.addEventListener('blur', () => clearTimeout(hoverDebounceTimer)); // Alt+Tab: keyup never arrives

document.addEventListener('mousemove', (e) => {
    if (!hoverTranslationEnabled) return;
    lastPointer = { x: e.clientX, y: e.clientY };
    // Pointer is over our own UI (popup, ...): leave hover state alone
    if (pathHas(e, uiHost)) return;
    // Dragging a selection: don't translate the sentence under the cursor
    if (e.buttons) {
        clearTimeout(hoverDebounceTimer);
        return;
    }

    // If tooltip is showing and cursor left the tracked element, hide immediately
    if (lastHoveredWord && currentHoveredElement && !currentHoveredElement.contains(e.target)) {
        hideHoverTooltip();
        return;
    }

    if (!e.altKey) {
        clearTimeout(hoverDebounceTimer);
        return;
    }
    scheduleHoverTranslate(e.clientX, e.clientY);
});

// ========== INITIALIZATION ==========

// Initialize when DOM is ready
function init() {
    // Remove orphaned UI from a previous injection (stale #ai-translator-root host, or legacy body-level nodes)
    document.querySelectorAll('[id^="ai-translator-"]').forEach((el) => {
        if (el !== uiHost) el.remove();
    });

    loadSettings().then(() => {
        createTranslateIcon();
        createTranslatePopup();
        createHoverTooltip();

        document
            .querySelectorAll('textarea, input[type="text"], [contenteditable="true"]')
            .forEach((el) => setupGrammarCheck(el));
        observer.observe(document.body, { childList: true, subtree: true });
    });
}

// Start initialization
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
