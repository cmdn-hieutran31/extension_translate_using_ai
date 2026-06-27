// Content script - runs on every webpage
// Simplified version for better reliability

console.log('[AI Translator] Content script loaded');

// State
let lastSelectedText = '';
let lastSelectionRange = null;
let lastSelectedContext = '';
let lastDictionaryData = null; // Stores dictionary data from last translation result
let translateIcon = null;
let translatePopup = null;
let justOpenedPopup = false; // Flag to prevent immediate closing
let popupCloseTimeout = null;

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
let hoverCache = new Map(); // sentence → { data, timestamp }

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Build the translation-source badge HTML shown under the result.
function renderSourceBadge(source) {
    if (source === 'ai') {
        return `<span class="ai-lp-source-badge ai-lp-source-ai">${icon('sparkle', { size: 12 })} AI</span>`;
    }
    if (source === 'mymemory') {
        return `<span class="ai-lp-source-badge ai-lp-source-mymemory">MyMemory</span>`;
    }
    // google_dict / google
    return `<span class="ai-lp-source-badge ai-lp-source-google">${icon('globe', { size: 12 })} Google</span>`;
}

// ========== SETTINGS LOADING ==========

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
        const systemDefault = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
        currentTheme = data.globalTheme || systemDefault;
        console.log('[AI Translator] Settings loaded:', {
            grammarCheckEnabled,
            inlineTranslationEnabled,
            hoverTranslationEnabled,
            currentTheme,
        });
    } catch (error) {
        console.error('[AI Translator] Failed to load settings:', error);
    }
}

// Keep currentTheme in sync when user toggles theme anywhere
chrome.storage.onChanged.addListener((changes) => {
    if (changes.globalTheme) {
        currentTheme = changes.globalTheme.newValue;
    }
});

// ========== TRANSLATE ICON ==========

function createTranslateIcon() {
    if (translateIcon) return;
    if (!document.body) {
        setTimeout(createTranslateIcon, 100);
        return;
    }

    console.log('[AI Translator] Creating translate icon...');

    translateIcon = document.createElement('div');
    translateIcon.id = 'ai-translator-icon';
    translateIcon.className = 'ai-translator-icon';
    // Lingo brand mark (gradient square + languages glyph), consistent with the app UI
    translateIcon.innerHTML = icon('languages', { size: 18 });

    // Add styles via style tag
    if (!document.getElementById('ai-translator-styles')) {
        const style = document.createElement('style');
        style.id = 'ai-translator-styles';
        style.textContent = `
      @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&display=swap');

      /* ===== Lingo design tokens — Light (default), scoped to extension UI ===== */
      .ai-translator-popup,
      .ai-hover-tooltip,
      .ai-grammar-modal,
      .ai-lingo-toast,
      .ai-grammar-indicator,
      .ai-translator-icon {
        --lp-bg: #F5F7FE;
        --lp-surface: #FFFFFF;
        --lp-surface-alt: #EEF1FC;
        --lp-border: #E2E6F5;
        --lp-text: #1E2138;
        --lp-text-sec: #6B7280;
        --lp-primary: #4F6EF7;
        --lp-secondary: #8B5CF6;
        --lp-success: #22C55E;
        --lp-error: #F43F5E;
        --lp-warning: #F59E0B;
        --lp-gradient: linear-gradient(135deg, #4F6EF7, #8B5CF6);
        --lp-shadow-primary: 0 6px 16px rgba(79, 110, 247, .28);
        --lp-shadow-card: 0 1px 2px rgba(30, 33, 56, .06), 0 10px 30px rgba(30, 33, 56, .14);
        --lp-add-bg: rgba(34, 197, 94, .14);
        --lp-del-bg: rgba(244, 63, 94, .12);
        --lp-font: 'Outfit', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      /* Dark overrides (class applied to the component root) */
      .ai-theme-dark {
        --lp-bg: #14162B;
        --lp-surface: #1E2140;
        --lp-surface-alt: #262A4D;
        --lp-border: rgba(255, 255, 255, .08);
        --lp-text: #F1F3FF;
        --lp-text-sec: #9CA3C7;
        --lp-primary: #7C8CFF;
        --lp-secondary: #A78BFA;
        --lp-success: #3DD66F;
        --lp-error: #FB5C76;
        --lp-warning: #FBB033;
        --lp-gradient: linear-gradient(135deg, #6C7FFF, #A78BFA);
        --lp-shadow-primary: 0 6px 18px rgba(108, 127, 255, .40);
        --lp-shadow-card: 0 1px 2px rgba(0, 0, 0, .25), 0 12px 34px rgba(0, 0, 0, .45);
        --lp-add-bg: rgba(61, 214, 111, .18);
        --lp-del-bg: rgba(251, 92, 118, .16);
      }

      @keyframes ai-lp-rise {
        from { opacity: 0; transform: translateY(8px); }
        to { opacity: 1; transform: translateY(0); }
      }

      .ai-translator-icon {
        position: absolute !important;
        width: 32px !important;
        height: 32px !important;
        background: var(--lp-gradient) !important;
        color: #fff !important;
        box-shadow: var(--lp-shadow-primary) !important;
        cursor: pointer !important;
        display: none !important;
        align-items: center !important;
        justify-content: center !important;
        z-index: 2147483647 !important;
        transition: transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
        border: none !important;
        border-radius: 10px !important;
        user-select: none !important;
        padding: 0 !important;
      }
      .ai-translator-icon svg {
        width: 18px !important;
        height: 18px !important;
        pointer-events: none !important;
      }
      .ai-translator-icon:hover {
        transform: scale(1.12) !important;
      }

      .ai-translator-popup {
        position: absolute !important;
        width: 374px !important;
        max-width: 92vw !important;
        background: var(--lp-bg) !important;
        color: var(--lp-text) !important;
        border-radius: 22px !important;
        box-shadow: var(--lp-shadow-card) !important;
        z-index: 2147483647 !important;
        display: none !important;
        border: 1px solid var(--lp-border) !important;
        font-family: var(--lp-font) !important;
        overflow: hidden !important;
        animation: ai-lp-rise 0.24s ease !important;
      }

      .ai-translator-popup-header {
        display: flex !important;
        justify-content: space-between !important;
        align-items: center !important;
        padding: 12px 14px !important;
        background: var(--lp-surface) !important;
        border-bottom: 1px solid var(--lp-border) !important;
      }
      .ai-lp-brand {
        display: flex !important;
        align-items: center !important;
        gap: 10px !important;
      }
      .ai-lp-logo {
        width: 34px !important;
        height: 34px !important;
        border-radius: 10px !important;
        background: var(--lp-gradient) !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        color: #fff !important;
        box-shadow: var(--lp-shadow-primary) !important;
        flex-shrink: 0 !important;
      }
      .ai-lp-logo svg { width: 18px !important; height: 18px !important; }
      .ai-lp-brand-text { display: flex !important; flex-direction: column !important; line-height: 1.1 !important; }
      .ai-translator-popup-title {
        font-weight: 700 !important;
        font-size: 14.5px !important;
        color: var(--lp-text) !important;
      }
      .ai-lp-subtitle {
        font-size: 11px !important;
        font-weight: 500 !important;
        color: var(--lp-text-sec) !important;
      }

      .ai-translator-popup-controls {
        display: flex !important;
        gap: 6px !important;
        align-items: center !important;
      }

      .ai-translator-popup-icon-btn {
        background: var(--lp-surface-alt) !important;
        border: 1px solid var(--lp-border) !important;
        color: var(--lp-text-sec) !important;
        cursor: pointer !important;
        padding: 0 !important;
        width: 32px !important;
        height: 32px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        border-radius: 10px !important;
        transition: all 0.2s !important;
      }
      .ai-translator-popup-icon-btn svg { width: 16px !important; height: 16px !important; }
      .ai-translator-popup-icon-btn:hover {
        color: var(--lp-primary) !important;
        border-color: var(--lp-primary) !important;
      }
      .ai-translator-popup-speak-header.playing {
        color: var(--lp-primary) !important;
        border-color: var(--lp-primary) !important;
        background: color-mix(in srgb, var(--lp-primary) 14%, var(--lp-surface)) !important;
      }

      .ai-spinner {
        width: 14px !important;
        height: 14px !important;
        border: 2px solid rgba(128, 128, 128, 0.3) !important;
        border-top-color: currentColor !important;
        border-radius: 50% !important;
        animation: ai-spin 0.7s linear infinite !important;
        display: inline-block !important;
      }
      @keyframes ai-spin {
        to { transform: rotate(360deg); }
      }
      .lp-spin { animation: ai-spin 0.8s linear infinite !important; }

      .ai-translator-popup-content {
        padding: 14px !important;
      }

      .ai-translator-popup-result {
        padding: 14px !important;
        background: var(--lp-surface) !important;
        border: 1px solid var(--lp-border) !important;
        border-radius: 16px !important;
        font-size: 15px !important;
        line-height: 1.6 !important;
        color: var(--lp-text) !important;
        min-height: 54px !important;
        max-height: 320px !important;
        overflow-y: auto !important;
        white-space: pre-wrap !important;
        box-shadow: var(--lp-shadow-card) !important;
      }
      .ai-translator-popup-result::-webkit-scrollbar { width: 6px !important; }
      .ai-translator-popup-result::-webkit-scrollbar-thumb { background: var(--lp-border) !important; border-radius: 3px !important; }
      .ai-lp-result-word {
        font-weight: 600 !important;
        font-size: 16px !important;
        color: var(--lp-text) !important;
        display: block !important;
        margin-bottom: 4px !important;
      }

      .ai-translator-popup-source {
        font-size: 11.5px !important;
        font-weight: 600 !important;
        color: var(--lp-text-sec) !important;
        display: flex !important;
        align-items: center !important;
        gap: 6px !important;
        margin-top: 10px !important;
        padding: 0 2px !important;
      }
      .ai-translator-popup-source:empty { display: none !important; }
      .ai-lp-source-badge {
        display: inline-flex !important;
        align-items: center !important;
        gap: 5px !important;
        padding: 4px 10px !important;
        border-radius: 999px !important;
        font-size: 11px !important;
        font-weight: 700 !important;
      }
      .ai-lp-source-badge svg { width: 12px !important; height: 12px !important; }
      .ai-lp-source-ai { background: var(--lp-gradient) !important; color: #fff !important; }
      .ai-lp-source-mymemory { background: color-mix(in srgb, var(--lp-secondary) 16%, var(--lp-surface)) !important; color: var(--lp-secondary) !important; }
      .ai-lp-source-google { background: var(--lp-surface-alt) !important; color: var(--lp-text-sec) !important; }

      .ai-translator-popup-actions {
        display: flex !important;
        gap: 8px !important;
        margin-top: 12px !important;
      }

      .ai-translator-popup-btn {
        flex: 1 !important;
        padding: 9px 12px !important;
        border: 1px solid var(--lp-border) !important;
        border-radius: 999px !important;
        font-size: 12.5px !important;
        font-weight: 600 !important;
        cursor: pointer !important;
        background: var(--lp-surface) !important;
        color: var(--lp-text) !important;
        transition: all 0.2s ease !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 6px !important;
        min-width: 0 !important;
        white-space: nowrap !important;
        font-family: var(--lp-font) !important;
      }
      .ai-translator-popup-btn svg { width: 15px !important; height: 15px !important; }
      .ai-translator-popup-btn:hover {
        background: var(--lp-surface-alt) !important;
        transform: translateY(-1px) !important;
      }

      .ai-translator-popup-btn#ai-translator-popup-save {
        color: var(--lp-warning) !important;
      }
      .ai-translator-popup-btn#ai-translator-popup-save.saved {
        background: color-mix(in srgb, var(--lp-warning) 16%, var(--lp-surface)) !important;
        border-color: transparent !important;
      }
      .ai-translator-popup-btn#ai-translator-popup-save.saved svg { fill: currentColor !important; }

      .ai-translator-popup-btn#ai-translator-popup-ai {
        background: var(--lp-gradient) !important;
        color: #fff !important;
        border-color: transparent !important;
        box-shadow: var(--lp-shadow-primary) !important;
      }
      .ai-translator-popup-btn#ai-translator-popup-ai:hover {
        filter: saturate(1.05) !important;
        transform: translateY(-1px) !important;
      }

      .ai-dict-container {
        margin-top: 12px !important;
        border-top: 1px solid var(--lp-border) !important;
        padding-top: 12px !important;
        display: flex !important;
        flex-direction: column !important;
        gap: 12px !important;
      }
      .ai-dict-group { display: flex !important; flex-direction: column !important; gap: 6px !important; }
      .ai-dict-type {
        font-size: 11px !important;
        color: var(--lp-text-sec) !important;
        font-weight: 700 !important;
        text-transform: uppercase !important;
        letter-spacing: 0.05em !important;
      }
      .ai-dict-item {
        display: flex !important;
        align-items: flex-start !important;
        gap: 8px !important;
        font-size: 13px !important;
        line-height: 1.4 !important;
      }
      .ai-dict-badge {
        background: var(--lp-gradient) !important;
        color: white !important;
        padding: 2px 8px !important;
        border-radius: 999px !important;
        font-weight: 600 !important;
        white-space: nowrap !important;
      }
      .ai-dict-related {
        color: var(--lp-text-sec) !important;
        padding-top: 2px !important;
      }

      /* ===== GRAMMAR MODAL ===== */
      .ai-grammar-modal {
        position: fixed !important;
        inset: 0 !important;
        z-index: 2147483646 !important;
        background: rgba(15, 18, 40, 0.55) !important;
        backdrop-filter: blur(3px) !important;
        -webkit-backdrop-filter: blur(3px) !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        padding: 16px !important;
        font-family: var(--lp-font) !important;
      }
      .ai-grammar-card {
        background: var(--lp-surface) !important;
        color: var(--lp-text) !important;
        border: 1px solid var(--lp-border) !important;
        border-radius: 20px !important;
        padding: 22px !important;
        max-width: 560px !important;
        width: 100% !important;
        max-height: 82vh !important;
        overflow: auto !important;
        box-shadow: var(--lp-shadow-card) !important;
        animation: ai-lp-rise 0.24s ease !important;
      }
      .ai-grammar-head {
        display: flex !important;
        justify-content: space-between !important;
        align-items: center !important;
        gap: 12px !important;
        margin-bottom: 16px !important;
      }
      .ai-grammar-title {
        margin: 0 !important;
        font-size: 16px !important;
        font-weight: 700 !important;
        color: var(--lp-text) !important;
        display: flex !important;
        align-items: center !important;
        gap: 8px !important;
      }
      .ai-grammar-count {
        font-size: 11.5px !important;
        font-weight: 700 !important;
        padding: 4px 10px !important;
        border-radius: 999px !important;
        background: color-mix(in srgb, var(--lp-warning) 16%, var(--lp-surface)) !important;
        color: var(--lp-warning) !important;
      }
      .ai-grammar-close {
        background: var(--lp-surface-alt) !important;
        border: 1px solid var(--lp-border) !important;
        color: var(--lp-text-sec) !important;
        cursor: pointer !important;
        width: 32px !important;
        height: 32px !important;
        border-radius: 10px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        flex-shrink: 0 !important;
        transition: all 0.2s !important;
      }
      .ai-grammar-close:hover { color: var(--lp-error) !important; border-color: var(--lp-error) !important; }
      .ai-grammar-close svg { width: 16px !important; height: 16px !important; }
      .ai-grammar-diff {
        background: var(--lp-surface-alt) !important;
        border: 1px solid var(--lp-border) !important;
        border-radius: 14px !important;
        padding: 14px 16px !important;
        font-size: 15.5px !important;
        line-height: 1.7 !important;
        color: var(--lp-text) !important;
        margin-bottom: 18px !important;
      }
      .ai-grammar-diff .lp-del {
        color: var(--lp-error) !important;
        text-decoration: line-through 1.5px !important;
        opacity: 0.8 !important;
      }
      .ai-grammar-diff .lp-add {
        color: var(--lp-success) !important;
        background: var(--lp-add-bg) !important;
        border-radius: 5px !important;
        padding: 1px 4px !important;
        font-weight: 600 !important;
      }
      .ai-grammar-actions { display: flex !important; gap: 10px !important; }
      .ai-grammar-btn {
        flex: 1 !important;
        padding: 11px 16px !important;
        border-radius: 999px !important;
        font-size: 13.5px !important;
        font-weight: 700 !important;
        cursor: pointer !important;
        border: 1px solid var(--lp-border) !important;
        background: var(--lp-surface) !important;
        color: var(--lp-text) !important;
        transition: all 0.2s !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 6px !important;
        font-family: var(--lp-font) !important;
      }
      .ai-grammar-btn svg { width: 15px !important; height: 15px !important; }
      .ai-grammar-btn:hover { background: var(--lp-surface-alt) !important; }
      .ai-grammar-btn-primary {
        background: var(--lp-gradient) !important;
        color: #fff !important;
        border-color: transparent !important;
        box-shadow: var(--lp-shadow-primary) !important;
      }
      .ai-grammar-btn-primary:hover { filter: saturate(1.05) !important; background: var(--lp-gradient) !important; }

      /* ===== TOAST NOTIFICATION ===== */
      .ai-lingo-toast {
        position: fixed !important;
        top: 24px !important;
        right: 24px !important;
        max-width: 380px !important;
        min-width: 300px !important;
        padding: 16px 18px !important;
        background: var(--lp-surface) !important;
        color: var(--lp-text) !important;
        border-radius: 16px !important;
        border: 1px solid var(--lp-border) !important;
        box-shadow: var(--lp-shadow-card) !important;
        z-index: 2147483647 !important;
        font-family: var(--lp-font) !important;
        animation: ai-lp-rise 0.3s ease !important;
      }
      .ai-lingo-toast-row { display: flex !important; align-items: flex-start !important; gap: 12px !important; }
      .ai-lingo-toast-icon {
        width: 34px !important;
        height: 34px !important;
        border-radius: 10px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        flex-shrink: 0 !important;
      }
      .ai-lingo-toast-icon svg { width: 18px !important; height: 18px !important; }
      .ai-lingo-toast-icon.ok { background: color-mix(in srgb, var(--lp-success) 16%, var(--lp-surface)) !important; color: var(--lp-success) !important; }
      .ai-lingo-toast-icon.err { background: color-mix(in srgb, var(--lp-error) 16%, var(--lp-surface)) !important; color: var(--lp-error) !important; }
      .ai-lingo-toast-title { font-weight: 700 !important; font-size: 14.5px !important; color: var(--lp-text) !important; margin-bottom: 3px !important; }
      .ai-lingo-toast-msg { font-size: 13px !important; line-height: 1.45 !important; color: var(--lp-text-sec) !important; }
      .ai-lingo-toast-close {
        background: none !important;
        border: none !important;
        cursor: pointer !important;
        color: var(--lp-text-sec) !important;
        padding: 0 !important;
        margin-left: 6px !important;
        display: flex !important;
        align-items: center !important;
        flex-shrink: 0 !important;
      }
      .ai-lingo-toast-close svg { width: 16px !important; height: 16px !important; }

      /* ===== GRAMMAR INDICATOR ===== */
      .ai-grammar-indicator {
        background: var(--lp-gradient) !important;
        color: #fff !important;
        border: none !important;
        box-shadow: var(--lp-shadow-primary) !important;
        width: 26px !important;
        height: 26px !important;
        border-radius: 999px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
      }
      .ai-grammar-indicator svg { width: 15px !important; height: 15px !important; }

      /* ===== HOVER TOOLTIP ===== */
      .ai-hover-tooltip {
        position: absolute !important;
        width: max-content !important;
        min-width: 160px !important;
        max-width: 360px !important;
        background: var(--lp-surface) !important;
        color: var(--lp-text) !important;
        border: 1px solid var(--lp-border) !important;
        border-radius: 14px !important;
        box-shadow: var(--lp-shadow-card) !important;
        z-index: 2147483647 !important;
        padding: 11px 13px !important;
        font-family: var(--lp-font) !important;
        font-size: 13px !important;
        line-height: 1.5 !important;
        pointer-events: auto !important;
        display: none !important;
        animation: ai-lp-rise 0.15s ease-out !important;
      }
      .ai-hover-tooltip-word {
        font-size: 11px !important;
        color: var(--lp-text-sec) !important;
        font-weight: 500 !important;
        margin-bottom: 4px !important;
        letter-spacing: 0.02em !important;
      }
      .ai-hover-tooltip-translation {
        font-weight: 500 !important;
        font-size: 13.5px !important;
        line-height: 1.6 !important;
        color: var(--lp-text) !important;
      }
      .ai-hover-tooltip-dict {
        margin-top: 8px !important;
        padding-top: 8px !important;
        border-top: 1px solid var(--lp-border) !important;
        display: flex !important;
        flex-direction: column !important;
        gap: 4px !important;
      }
      .ai-hover-tooltip-dict-type {
        font-size: 10px !important;
        color: var(--lp-text-sec) !important;
        text-transform: uppercase !important;
        letter-spacing: 0.05em !important;
        font-weight: 700 !important;
      }
      .ai-hover-tooltip-dict-words {
        font-size: 12px !important;
        color: var(--lp-text) !important;
      }
      .ai-hover-tooltip-loading {
        color: var(--lp-text-sec) !important;
        font-style: italic !important;
      }

    `;
        document.head.appendChild(style);
    }

    translateIcon.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        showTranslatePopup();
    });

    document.body.appendChild(translateIcon);
    console.log('[AI Translator] Translate icon added to body');
}

function showTranslateIcon() {
    if (!translateIcon) {
        createTranslateIcon();
        if (!translateIcon) return;
    }

    const selection = window.getSelection();
    const selectedText = selection.toString().trim();

    if (!selectedText || selectedText.length === 0) {
        if (translateIcon) {
            translateIcon.style.setProperty('display', 'none', 'important');
        }
        return;
    }

    if (!inlineTranslationEnabled) {
        return;
    }

    try {
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();

        const iconLeft = rect.right + window.scrollX + 8;
        const iconTop = rect.bottom + window.scrollY + 8;

        translateIcon.style.left = iconLeft + 'px';
        translateIcon.style.top = iconTop + 'px';
        translateIcon.style.setProperty('display', 'flex', 'important');

        console.log('[AI Translator] Icon shown at:', iconLeft, iconTop);
    } catch (e) {
        console.error('[AI Translator] Error showing icon:', e);
    }
}

function hideTranslateIcon() {
    if (translateIcon) {
        translateIcon.style.setProperty('display', 'none', 'important');
    }
}

// ========== TRANSLATE POPUP ==========

function createTranslatePopup() {
    if (translatePopup) return;
    if (!document.body) {
        setTimeout(createTranslatePopup, 100);
        return;
    }

    console.log('[AI Translator] Creating translate popup...');

    translatePopup = document.createElement('div');
    translatePopup.id = 'ai-translator-popup';
    translatePopup.className = 'ai-translator-popup';
    translatePopup.innerHTML = `
    <div class="ai-translator-popup-header">
      <div class="ai-lp-brand">
        <div class="ai-lp-logo">${icon('languages', { size: 18 })}</div>
        <div class="ai-lp-brand-text">
          <span class="ai-translator-popup-title">Lingo</span>
          <span class="ai-lp-subtitle">AI Translator</span>
        </div>
      </div>
      <div class="ai-translator-popup-controls">
        <button class="ai-translator-popup-icon-btn" id="ai-translator-popup-theme" title="Đổi giao diện sáng/tối">${icon('moon', { size: 16 })}</button>
        <button class="ai-translator-popup-icon-btn ai-translator-popup-speak-header" id="ai-translator-popup-speak" title="Nghe" style="display: none;">${icon('volume', { size: 16 })}</button>
        <button class="ai-translator-popup-icon-btn" id="ai-translator-popup-close" title="Đóng">${icon('x', { size: 16 })}</button>
      </div>
    </div>
    <div class="ai-translator-popup-content">
      <div class="ai-translator-popup-result" id="ai-translator-popup-result">Đang dịch…</div>
      <div id="ai-translator-popup-source" class="ai-translator-popup-source"></div>
      <div class="ai-translator-popup-actions">
        <button class="ai-translator-popup-btn" id="ai-translator-popup-copy">${icon('copy', { size: 15 })} Copy</button>
        <button class="ai-translator-popup-btn" id="ai-translator-popup-save">${icon('star', { size: 15 })} Lưu</button>
        <button class="ai-translator-popup-btn" id="ai-translator-popup-ai" style="display: none;">${icon('sparkle', { size: 15 })} Dịch AI</button>
      </div>
    </div>
  `;

    document.body.appendChild(translatePopup);

    // Keep clicks inside the popup from reaching the document "click outside to close"
    // listener. Without this, buttons that re-render their own innerHTML on click
    // (theme toggle, save, AI) detach e.target, making the contains() check fail and
    // closing the popup unexpectedly.
    translatePopup.addEventListener('click', (e) => e.stopPropagation());

    // Event listeners
    document
        .getElementById('ai-translator-popup-close')
        .addEventListener('click', hideTranslatePopup);
    document
        .getElementById('ai-translator-popup-copy')
        .addEventListener('click', copyTranslation);
    document
        .getElementById('ai-translator-popup-speak')
        .addEventListener('click', speakPopupText);

    // Theme toggle and sync
    function setContentTheme(theme) {
        // Default to dark since dark is the default premium theme
        const isDark = theme !== 'light'; 
        const svgBtn = document.getElementById('ai-translator-popup-theme');
        
        if (!svgBtn) return;
        
        if (isDark) {
            translatePopup.classList.add('ai-theme-dark');
            svgBtn.innerHTML = icon('sun', { size: 16 });
        } else {
            translatePopup.classList.remove('ai-theme-dark');
            svgBtn.innerHTML = icon('moon', { size: 16 });
        }
    }

    document
        .getElementById('ai-translator-popup-theme')
        .addEventListener('click', () => {
            const isDark = translatePopup.classList.contains('ai-theme-dark');
            const newTheme = isDark ? 'light' : 'dark';
            chrome.storage.local.set({ globalTheme: newTheme });
            setContentTheme(newTheme); // Apply locally immediately
        });
        
    // Listen for storage changes from other tabs/popups
    const themeStorageListener = (changes) => {
        if (changes.globalTheme && document.getElementById('ai-translator-popup-theme')) {
            setContentTheme(changes.globalTheme.newValue);
        }
    };
    chrome.storage.onChanged.addListener(themeStorageListener);
    translatePopup._themeStorageListener = themeStorageListener;
        
    // Load saved theme initially
    chrome.storage.local.get(['globalTheme'], (data) => {
        const defaultTheme = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
        const theme = data.globalTheme || defaultTheme;
        setContentTheme(theme);
    });

    translatePopup._setContentTheme = setContentTheme;

    // Save Flashcard listener
    document
        .getElementById('ai-translator-popup-save')
        .addEventListener('click', async () => {
             const resultDiv = document.getElementById('ai-translator-popup-result');
             const saveBtn = document.getElementById('ai-translator-popup-save');
             const originalHTML = saveBtn.innerHTML;

             // Prefer the headline translation word; fall back to first line of result
             const wordEl = resultDiv.querySelector('.ai-lp-result-word');
             let transText = wordEl ? wordEl.innerText.trim() : resultDiv.innerText.split('\n')[0].trim();

             if (!lastSelectedText || !transText || transText.includes('Đang dịch')) return;

             saveBtn.innerHTML = `${icon('loader', { size: 15, className: 'lp-spin' })} Đang lưu…`;

             chrome.runtime.sendMessage({
                 action: 'saveFlashcard',
                 data: {
                     word: lastSelectedText,
                     translation: transText,
                     context: window.location.href,
                     example: lastSelectedContext,
                     dictionary: lastDictionaryData || [] // save dictionary data
                 }
             }, (response) => {
                 if (response && response.success) {
                     saveBtn.classList.add('saved');
                     saveBtn.innerHTML = `${icon('check', { size: 15 })} Đã lưu`;
                     setTimeout(() => { saveBtn.classList.remove('saved'); saveBtn.innerHTML = originalHTML; }, 2000);
                 } else {
                     saveBtn.innerHTML = `${icon('alert-triangle', { size: 15 })} Lỗi`;
                     setTimeout(() => { saveBtn.innerHTML = originalHTML; }, 2000);
                 }
             });
        });

    // AI Translate button listener
    document
        .getElementById('ai-translator-popup-ai')
        .addEventListener('click', async () => {
            const resultDiv = document.getElementById('ai-translator-popup-result');
            const aiBtn = document.getElementById('ai-translator-popup-ai');

            resultDiv.textContent = 'Đang dịch bằng AI…';
            aiBtn.disabled = true;
            aiBtn.innerHTML = `${icon('loader', { size: 15, className: 'lp-spin' })} Đang dịch…`;

            try {
                const { apiKey, savedTargetLang } = await chrome.storage.local.get([
                    'apiKey',
                    'savedTargetLang',
                ]);

                // Force AI translation
                const translationData = await translateText(
                    lastSelectedText,
                    savedTargetLang || 'vi',
                    apiKey,
                    true, // forceAI
                    lastSelectedContext
                );

                resultDiv.innerHTML = translationData.data || translationData; // Handle object or string
                const sourceDiv = document.getElementById('ai-translator-popup-source');
                if (sourceDiv) sourceDiv.innerHTML = renderSourceBadge('ai');

                aiBtn.style.display = 'none'; // Hide button after success
                aiBtn.disabled = false;
                aiBtn.innerHTML = `${icon('sparkle', { size: 15 })} Dịch AI`;
            } catch (error) {
                resultDiv.textContent = 'Dịch AI thất bại: ' + error.message;
                aiBtn.disabled = false;
                aiBtn.innerHTML = `${icon('sparkle', { size: 15 })} Dịch AI`;
            }
        });

    // Close popup when clicking outside (but not immediately after opening)
    document.addEventListener('click', (e) => {
        if (translatePopup && translatePopup.style.display === 'block') {
            // Don't close if just opened (within 200ms)
            if (justOpenedPopup) return;

            if (
                !translatePopup.contains(e.target) &&
                (!translateIcon || !translateIcon.contains(e.target))
            ) {
                hideTranslatePopup();
            }
        }
    });

    console.log('[AI Translator] Translate popup added to body');
}

async function showTranslatePopup() {
    console.log(
        '[AI Translator] showTranslatePopup called, lastSelectedText:',
        lastSelectedText
    );

    if (!lastSelectedText) {
        console.error('[AI Translator] No text to translate');
        return;
    }

    if (!translatePopup) {
        console.log('[AI Translator] Creating translate popup...');
        createTranslatePopup();
    }

    const selection = window.getSelection();
    let rect;

    try {
        if (selection.rangeCount > 0) {
            rect = selection.getRangeAt(0).getBoundingClientRect();
        } else if (lastSelectionRange) {
            rect = lastSelectionRange.getBoundingClientRect();
        } else {
            rect = { top: 100, left: 100, width: 0 };
        }
    } catch (e) {
        rect = { top: 100, left: 100, width: 0 };
    }

    // Position popup
    const popupWidth = 360;
    const popupHeight = 200;

    let top = rect.top + window.scrollY - popupHeight - 10;
    let left = rect.left + window.scrollX + rect.width / 2 - popupWidth / 2;

    // Keep popup in viewport
    if (top < 10) top = rect.bottom + window.scrollY + 10;
    if (left < 10) left = 10;
    if (left + popupWidth > window.innerWidth - 10)
        left = window.innerWidth - popupWidth - 10;

    // Set flag to prevent immediate closing
    justOpenedPopup = true;
    if (popupCloseTimeout) clearTimeout(popupCloseTimeout);

    translatePopup.style.top = top + 'px';
    translatePopup.style.left = left + 'px';
    translatePopup.style.setProperty('display', 'block', 'important');

    console.log('[AI Translator] Popup displayed at:', top, left);

    // Reset the flag after a short delay
    popupCloseTimeout = setTimeout(() => {
        justOpenedPopup = false;
        console.log('[AI Translator] Popup can now be closed by clicking outside');
    }, 300);

    // Re-attach theme storage listener each time popup opens (was removed on close)
    if (translatePopup._setContentTheme && !translatePopup._themeStorageListener) {
        const listener = (changes) => {
            if (changes.globalTheme && translatePopup._setContentTheme) {
                translatePopup._setContentTheme(changes.globalTheme.newValue);
            }
        };
        chrome.storage.onChanged.addListener(listener);
        translatePopup._themeStorageListener = listener;
    }

    const resultDiv = document.getElementById('ai-translator-popup-result');
    const aiBtn = document.getElementById('ai-translator-popup-ai');
    const speakBtn = document.getElementById('ai-translator-popup-speak');

    // Reset UI state
    resultDiv.innerHTML = `<span class="ai-hover-tooltip-loading">${icon('loader', { size: 14, className: 'lp-spin' })} Đang dịch…</span>`;
    const sourceDiv = document.getElementById('ai-translator-popup-source');
    if (sourceDiv) sourceDiv.textContent = '';
    aiBtn.style.display = 'none';
    aiBtn.disabled = false;
    aiBtn.innerHTML = `${icon('sparkle', { size: 15 })} Dịch AI`;
    const saveBtn = document.getElementById('ai-translator-popup-save');
    if (saveBtn) { saveBtn.classList.remove('saved'); saveBtn.innerHTML = `${icon('star', { size: 15 })} Lưu`; }
    speakBtn.style.setProperty('display', 'none', 'important');
    speakBtn.classList.remove('playing');
    if (window.speechSynthesis) window.speechSynthesis.cancel();

    try {
        const { apiKey, savedTargetLang } = await chrome.storage.local.get([
            'apiKey',
            'savedTargetLang',
        ]);

        const translationResponse = await translateText(
            lastSelectedText,
            savedTargetLang || 'vi',
            apiKey,
            false, // forceAI — keep cascade; context is used when it falls back to AI
            lastSelectedContext
        );

        let htmlContent = '';
        let source = '';

        if (typeof translationResponse === 'object' && translationResponse.data) {
            source = translationResponse.source;
            const resData = translationResponse.data;

            if (typeof resData === 'object' && resData.dictionary) {
                // Capture dictionary data for save flashcard
                lastDictionaryData = resData.dictionary || [];
                // Render Dictionary UI
                htmlContent = `<span class="ai-lp-result-word">${escapeHtml(resData.translation)}</span>`;

                if (resData.dictionary.length > 0) {
                    htmlContent += `<div class="ai-dict-container">`;
                    resData.dictionary.forEach((group) => {
                        htmlContent += `
                             <div class="ai-dict-group">
                                 <div class="ai-dict-type">${escapeHtml(group.type)}</div>
                         `;
                        group.meanings.forEach((item) => {
                            const relatedText =
                                item.related && item.related.length > 0
                                    ? `<div class="ai-dict-related">- ${escapeHtml(item.related.join(', '))}</div>`
                                    : '';
                            htmlContent += `
                                 <div class="ai-dict-item">
                                     <div class="ai-dict-badge">${escapeHtml(item.word)}</div>
                                     ${relatedText}
                                 </div>
                             `;
                        });
                        htmlContent += `</div>`;
                    });
                    htmlContent += `</div>`;
                }
            } else {
                // Fallback normal string
                lastDictionaryData = null;
                htmlContent = String(resData).replace(/\n/g, '<br>');
            }
        } else {
            lastDictionaryData = null;
            htmlContent = String(translationResponse).replace(/\n/g, '<br>');
        }

        resultDiv.innerHTML = htmlContent;
        const sourceDiv = document.getElementById('ai-translator-popup-source');
        
        // Show AI button if source is mymemory
        if (source === 'mymemory') {
            if (sourceDiv) sourceDiv.innerHTML = renderSourceBadge('mymemory');
            aiBtn.style.display = 'flex';
            // Track MyMemory usage (chars)
            await trackMyMemoryUsage(lastSelectedText.length);
        } else if (source === 'google_dict') {
            if (sourceDiv) sourceDiv.innerHTML = renderSourceBadge('google');
        } else {
            if (sourceDiv) sourceDiv.innerHTML = renderSourceBadge('ai');
            // Track AI usage (requests)
            await trackUsage('aiTranslateCount', 'aiTranslateLastDate');
        }
        // Reveal the listen (TTS) control now that we have a result
        if (speakBtn) speakBtn.style.setProperty('display', 'flex', 'important');
    } catch (error) {
        resultDiv.innerHTML = `
      <div style="text-align: center; padding: 14px 8px;">
        <div style="color: var(--lp-error); display: flex; justify-content: center; margin-bottom: 8px;">${icon('alert-triangle', { size: 28 })}</div>
        <div style="font-weight: 700; color: var(--lp-text);">Dịch thất bại</div>
        <div style="color: var(--lp-text-sec); font-size: 13px; margin-top: 6px;">${escapeHtml(error.message)}</div>
      </div>
    `;
    }
}

function hideTranslatePopup() {
    if (translatePopup) {
        translatePopup.style.setProperty('display', 'none', 'important');
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        const speakBtn = document.getElementById('ai-translator-popup-speak');
        if (speakBtn) {
            speakBtn.classList.remove('playing');
        }
        if (translatePopup._themeStorageListener) {
            chrome.storage.onChanged.removeListener(translatePopup._themeStorageListener);
            translatePopup._themeStorageListener = null;
        }
    }
}

async function copyTranslation() {
    const resultDiv = document.getElementById('ai-translator-popup-result');
    const text = resultDiv.textContent;

    if (!text) return;

    try {
        await navigator.clipboard.writeText(text);
        const copyBtn = document.getElementById('ai-translator-popup-copy');
        const originalHTML = copyBtn.innerHTML;
        copyBtn.innerHTML = `${icon('check', { size: 15 })} Đã copy`;
        setTimeout(() => {
            copyBtn.innerHTML = originalHTML;
        }, 1500);
    } catch (error) {
        console.error('[AI Translator] Failed to copy:', error);
    }
}

function speakPopupText() {
    const resultDiv = document.getElementById('ai-translator-popup-result');
    const speakBtn = document.getElementById('ai-translator-popup-speak');

    if (speakBtn.classList.contains('playing')) {
        window.speechSynthesis.cancel();
        speakBtn.classList.remove('playing');
        return;
    }

    window.speechSynthesis.cancel();

    // In content popup, we often translate FROM English (or auto) TO user target lang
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
                if (/[\uac00-\ud7a3]/.test(cleanText)) lang = 'ko-KR';
                else if (/[\u3040-\u30ff]/.test(cleanText)) lang = 'ja-JP';
                else if (/[\u4e00-\u9fff]/.test(cleanText)) lang = 'zh-CN';
                else if (targetLang === 'en') lang = 'vi-VN';
            }

            const utterance = new SpeechSynthesisUtterance(cleanText);
            utterance.lang = lang;

            utterance.onstart = () => {
                speakBtn.classList.add('playing');
            };

            utterance.onend = () => {
                speakBtn.classList.remove('playing');
            };

            utterance.onerror = () => {
                speakBtn.classList.remove('playing');
                showNotification('Lỗi', 'Không thể đọc văn bản này.');
            };

            window.speechSynthesis.speak(utterance);
        });
    });
}

// ========== TRANSLATION API ==========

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
    if (translateIcon && !translateIcon.contains(e.target)) {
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

// Listen for messages from extension
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('[AI Translator] Received message:', request.action);

    if (request.action === 'getSelectedText') {
        sendResponse({ text: lastSelectedText });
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
        console.log('[AI Translator] translateFromShortcut received');
        console.log(
            '[AI Translator] Current selection:',
            window.getSelection().toString()
        );
        console.log('[AI Translator] lastSelectedText:', lastSelectedText);

        let text = window.getSelection().toString().trim();

        // Fallback to last selected text if current selection is empty
        if (!text && lastSelectedText) {
            console.log(
                '[AI Translator] No current selection, using last selected text'
            );
            text = lastSelectedText;
        }

        console.log('[AI Translator] Text to translate:', text);

        if (text) {
            lastSelectedText = text;
            // Try to update range if it's a fresh selection
            if (window.getSelection().rangeCount > 0) {
                try {
                    lastSelectionRange = window
                        .getSelection()
                        .getRangeAt(0)
                        .cloneRange();
                } catch (err) {
                    // Ignore
                }
            }
            console.log('[AI Translator] Calling showTranslatePopup...');
            showTranslatePopup();
        } else {
            console.log('[AI Translator] No text to translate');
            showNotification(
                'No Text Selected',
                'Please select some text first to translate.'
            );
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
        showNotification(
            'No Text Selected',
            'Please select some text to check grammar.'
        );
        return;
    }

    showNotification('Checking Grammar', 'Checking grammar...');

    try {
        const result = await checkGrammar(text);

        if (result.data !== text) {
            showGrammarDiff(text, result.data, result.source);
        } else {
            showNotification('No Grammar Errors', 'Your text looks good!');
        }
    } catch (error) {
        console.error('[AI Translator] Grammar check error:', error);
        showNotification('Grammar Check Failed', error.message);
    }
}

async function checkGrammar(text, forceAI = false) {
    // Note: We don't block on missing apiKey here anymore because LanguageTool works without it.
    // The background script will handle missing key error if it needs to fallback to AI.

    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(
            {
                action: 'callGrammarCheckAPI',
                text: text,
                forceAI: forceAI,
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

function showNotification(title, message) {
    const existing = document.getElementById('ai-notification');
    if (existing) existing.remove();

    const notification = document.createElement('div');
    notification.id = 'ai-notification';
    notification.className = 'ai-lingo-toast';
    if (currentTheme !== 'light') notification.classList.add('ai-theme-dark');

    // Choose icon based on title/context (simple heuristic)
    const lowerTitle = title.toLowerCase();
    // It is an error if it contains 'failed' OR ('error' provided it's NOT 'No Grammar Errors')
    const isError =
        lowerTitle.includes('failed') ||
        (lowerTitle.includes('error') && !lowerTitle.includes('no grammar errors'));

    const isSuccess = !isError;
    const iconName = isSuccess ? 'check-circle' : 'alert-triangle';

    notification.innerHTML = `
    <div class="ai-lingo-toast-row">
      <div class="ai-lingo-toast-icon ${isSuccess ? 'ok' : 'err'}">${icon(iconName, { size: 18 })}</div>
      <div style="flex: 1;">
        <div class="ai-lingo-toast-title">${escapeHtml(title)}</div>
        <div class="ai-lingo-toast-msg">${escapeHtml(message)}</div>
      </div>
      <button class="ai-notification-close ai-lingo-toast-close">${icon('x', { size: 16 })}</button>
    </div>
  `;
    notification.querySelector('.ai-notification-close').addEventListener('click', () => notification.remove());

    document.body.appendChild(notification);

    setTimeout(() => {
        if (notification.parentElement) {
            notification.style.opacity = '0';
            notification.style.transform = 'translateY(-10px)';
            notification.style.transition = 'all 0.3s ease';
            setTimeout(() => notification.remove(), 300);
        }
    }, 5000);
}

function showGrammarDiff(original, corrected, source = 'languagetool') {
    const existing = document.getElementById('ai-grammar-diff');
    if (existing) existing.remove();

    // Generate diff
    const diff = diffWords(original, corrected);

    // Build a single combined diff stream: kept text + deletions + additions
    let diffHtml = '';
    let corrections = 0;
    diff.forEach((part) => {
        const escapedValue = escapeHtml(part.value);
        if (part.added) {
            diffHtml += `<span class="lp-add">${escapedValue}</span> `;
            corrections++;
        } else if (part.removed) {
            diffHtml += `<span class="lp-del">${escapedValue}</span> `;
        } else {
            diffHtml += escapedValue + ' ';
        }
    });

    const isAI = source === 'ai';
    const aiButtonHtml = isAI
        ? ''
        : `<button id="ai-deep-check" class="ai-grammar-btn ai-grammar-btn-primary">${icon('sparkle', { size: 15 })} Kiểm tra sâu (AI)</button>`;

    const dialog = document.createElement('div');
    dialog.id = 'ai-grammar-diff';
    dialog.className = 'ai-grammar-modal';
    if (currentTheme !== 'light') dialog.classList.add('ai-theme-dark');

    dialog.innerHTML = `
    <div class="ai-grammar-card">
      <div class="ai-grammar-head">
        <h2 class="ai-grammar-title">
          ${icon('check-circle', { size: 18 })} Gợi ý ngữ pháp
          ${isAI ? `<span class="ai-lp-source-badge ai-lp-source-ai">${icon('sparkle', { size: 12 })} AI</span>` : ''}
          <span class="ai-grammar-count">${corrections} chỗ cần sửa</span>
        </h2>
        <button id="ai-grammar-close-btn" class="ai-grammar-close">${icon('x', { size: 16 })}</button>
      </div>
      <div class="ai-grammar-diff">${diffHtml}</div>
      <div class="ai-grammar-actions">
        <button id="ai-copy-corrected" class="ai-grammar-btn">${icon('copy', { size: 15 })} Copy bản đã sửa</button>
        ${aiButtonHtml}
      </div>
    </div>
  `;

    document.body.appendChild(dialog);

    // Close on backdrop click (click outside the card)
    dialog.addEventListener('click', (e) => {
        if (e.target === dialog) dialog.remove();
    });

    dialog.querySelector('#ai-grammar-close-btn').addEventListener('click', () => dialog.remove());

    document
        .getElementById('ai-copy-corrected')
        .addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(corrected);
                const btn = document.getElementById('ai-copy-corrected');
                btn.innerHTML = `${icon('check', { size: 15 })} Đã copy`;
                setTimeout(() => dialog.remove(), 1200);
            } catch (error) {
                console.error('[AI Translator] Failed to copy:', error);
            }
        });

    if (!isAI) {
        document
            .getElementById('ai-deep-check')
            .addEventListener('click', async () => {
                const btn = document.getElementById('ai-deep-check');
                btn.innerHTML = `${icon('loader', { size: 15, className: 'lp-spin' })} Đang kiểm tra…`;
                btn.disabled = true;

                try {
                    // Check if API key exists first? No, let checkGrammar handle error
                    const result = await checkGrammar(original, true); // forceAI = true

                    // Remove current dialog and show new one
                    dialog.remove();
                    showGrammarDiff(original, result.data, result.source);
                } catch (error) {
                    btn.innerHTML = `${icon('alert-triangle', { size: 15 })} Lỗi: ${escapeHtml(error.message)}`;
                }
            });
    }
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

    element.addEventListener('input', () => {
        if (!grammarCheckEnabled) return;

        // Remove existing indicator if any
        removeGrammarIndicator(element);

        const text = element.value?.trim() || element.textContent?.trim() || '';
        if (text.length < 5) return; // Reduced min length

        if (grammarTimeouts.has(element)) {
            clearTimeout(grammarTimeouts.get(element));
        }

        // Reduced debounce to 1.5s as requested
        const timeout = setTimeout(async () => {
            try {
                const result = await checkGrammar(text);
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

function showGrammarIndicator(element, original, corrected, source) {
    removeGrammarIndicator(element); // Ensure clean slate

    const indicator = document.createElement('div');
    indicator.className = 'ai-grammar-indicator';
    if (currentTheme !== 'light') indicator.classList.add('ai-theme-dark');
    indicator.innerHTML = icon('sparkle', { size: 15 });
    indicator.title = 'Có gợi ý ngữ pháp từ AI';

    // Position fixed so it stays anchored even when page is scrolled
    const rect = element.getBoundingClientRect();

    Object.assign(indicator.style, {
        position: 'fixed',
        top: `${rect.top + 4}px`,
        left: `${rect.right - 32}px`,
        cursor: 'pointer',
        zIndex: '2147483647',
    });

    indicator.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        showGrammarDiff(original, corrected, source);
        indicator.remove();
    });

    // Store reference on element for easy removal
    element.dataset.aiGrammarId = Date.now();
    indicator.dataset.forElementId = element.dataset.aiGrammarId;

    document.body.appendChild(indicator);
}

function removeGrammarIndicator(element) {
    if (element.dataset.aiGrammarId) {
        const existing = document.querySelector(
            `.ai-grammar-indicator[data-for-element-id="${element.dataset.aiGrammarId}"]`
        );
        if (existing) existing.remove();
    }
}

// ========== HOVER TRANSLATION ==========

const HOVER_CACHE_TTL = 5 * 60 * 1000; // 5 phút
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
        if (parent.closest('.ai-hover-tooltip, .ai-translator-popup, .ai-translator-icon, .ai-grammar-diff, #ai-notification')) return null;

        // Find nearest block-level ancestor to get full sentence context
        let blockEl = parent;
        while (blockEl.parentElement && !HOVER_BLOCK_TAGS.has(blockEl.tagName)) {
            blockEl = blockEl.parentElement;
        }

        // Walk text nodes in blockEl to find cursor's global char offset
        const treeWalker = document.createTreeWalker(blockEl, NodeFilter.SHOW_TEXT);
        let charOffset = 0;
        let cursorGlobalOffset = null;
        let node;

        while ((node = treeWalker.nextNode())) {
            if (node === textNode) {
                cursorGlobalOffset = charOffset + range.startOffset;
                break;
            }
            charOffset += node.textContent.length;
        }

        if (cursorGlobalOffset === null) return null;

        const fullText = (blockEl.innerText || blockEl.textContent || '').replace(/\s+/g, ' ').trim();
        if (!fullText || fullText.length < 3) return null;

        // Find sentence boundaries (split on . ? ! newlines)
        const sentenceEndRe = /[.?!。！？]/;
        let start = cursorGlobalOffset;
        let end = cursorGlobalOffset;

        while (start > 0 && !sentenceEndRe.test(fullText[start - 1]) && fullText[start - 1] !== '\n') start--;
        while (end < fullText.length && !sentenceEndRe.test(fullText[end]) && fullText[end] !== '\n') end++;
        if (end < fullText.length && sentenceEndRe.test(fullText[end])) end++; // include ending punctuation

        const sentence = fullText.slice(start, end).trim();
        if (!sentence || sentence.length < 3 || sentence.length > 600) return null;

        // Use cursor position for tooltip placement
        const rect = range.getBoundingClientRect();
        return { sentence, rect, element: blockEl };
    } catch (e) {
        return null;
    }
}

function createHoverTooltip() {
    if (hoverTooltip) return;
    if (!document.body) return;

    hoverTooltip = document.createElement('div');
    hoverTooltip.className = 'ai-hover-tooltip';
    hoverTooltip.innerHTML = `
        <div class="ai-hover-tooltip-word"></div>
        <div class="ai-hover-tooltip-translation"></div>
    `;
    document.body.appendChild(hoverTooltip);
}

function showHoverTooltip(sentence, rect, data) {
    if (!hoverTooltip) createHoverTooltip();
    if (!hoverTooltip) return;

    // Apply current theme
    if (currentTheme !== 'light') hoverTooltip.classList.add('ai-theme-dark');
    else hoverTooltip.classList.remove('ai-theme-dark');

    const wordEl = hoverTooltip.querySelector('.ai-hover-tooltip-word');
    const transEl = hoverTooltip.querySelector('.ai-hover-tooltip-translation');

    wordEl.style.display = 'none';

    if (data === null) {
        transEl.innerHTML = `<span class="ai-hover-tooltip-loading">${icon('loader', { size: 13, className: 'lp-spin' })} Đang dịch…</span>`;
    } else {
        const translation = data && typeof data === 'object' ? data.translation : String(data);
        transEl.innerHTML = `${icon('sparkle', { size: 13 })} ${escapeHtml(translation)}`;
    }

    // Measure actual size before positioning (hidden off-screen)
    hoverTooltip.style.visibility = 'hidden';
    hoverTooltip.style.setProperty('display', 'block', 'important');
    const tooltipW = hoverTooltip.offsetWidth;
    const tooltipH = hoverTooltip.offsetHeight;
    hoverTooltip.style.visibility = '';

    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const gap = 8;

    let top = rect.bottom + scrollY + gap;
    let left = rect.left + scrollX;

    // Flip above if going off-screen below
    if (rect.bottom + tooltipH + gap > window.innerHeight) {
        top = rect.top + scrollY - tooltipH - gap;
    }
    // Keep within horizontal bounds
    if (left + tooltipW > window.innerWidth - 10) {
        left = window.innerWidth - tooltipW - 10;
    }
    if (left < 10) left = 10;

    hoverTooltip.style.top = top + 'px';
    hoverTooltip.style.left = left + 'px';
}

function hideHoverTooltip() {
    clearTimeout(hoverDebounceTimer);
    hoverDebounceTimer = null;
    if (hoverTooltip) {
        hoverTooltip.style.setProperty('display', 'none', 'important');
    }
    lastHoveredWord = '';
    currentHoveredElement = null;
}

async function translateHoveredSentence(sentence, rect) {
    // Check cache first
    const cached = hoverCache.get(sentence);
    if (cached && Date.now() - cached.timestamp < HOVER_CACHE_TTL) {
        if (lastHoveredWord !== sentence) return;
        showHoverTooltip(sentence, rect, cached.data);
        return;
    }

    // Show loading state
    showHoverTooltip(sentence, rect, null);

    try {
        const { savedTargetLang } = await chrome.storage.local.get(['savedTargetLang']);
        const targetLang = savedTargetLang || 'vi';

        chrome.runtime.sendMessage(
            { action: 'callTranslateAPI', text: sentence, targetLang, skipHistory: true },
            (response) => {
                if (chrome.runtime.lastError) return;
                // Discard if user moved away before response arrived
                if (lastHoveredWord !== sentence) return;

                if (response && response.success) {
                    const resData = response.data;
                    const displayData = typeof resData === 'object' ? resData : { translation: String(resData) };
                    hoverCache.set(sentence, { data: displayData, timestamp: Date.now() });
                    showHoverTooltip(sentence, rect, displayData);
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
    if (lastHoveredWord && !(hoverTooltip && hoverTooltip.contains(e.target))) {
        hideHoverTooltip();
    }
}, true);

// Hide tooltip when mouse leaves the page
window.addEventListener('blur', hideHoverTooltip);
document.addEventListener('mouseleave', hideHoverTooltip);

// Main hover listener — no Alt required, fires on plain hover
document.addEventListener('mousemove', (e) => {
    if (!hoverTranslationEnabled) return;

    // If tooltip is showing and cursor left the tracked element, hide immediately
    // (but not if cursor moved onto the tooltip itself)
    if (lastHoveredWord && currentHoveredElement && !currentHoveredElement.contains(e.target)) {
        if (hoverTooltip && hoverTooltip.contains(e.target)) return;
        hideHoverTooltip();
        return;
    }

    clearTimeout(hoverDebounceTimer);
    hoverDebounceTimer = setTimeout(() => {
        const result = getSentenceAtPoint(e.clientX, e.clientY);
        if (!result) {
            hideHoverTooltip();
            return;
        }
        if (result.sentence === lastHoveredWord) return; // same sentence, tooltip already showing
        lastHoveredWord = result.sentence;
        currentHoveredElement = result.element;
        translateHoveredSentence(result.sentence, result.rect);
    }, 300);
});

// ========== INITIALIZATION ==========

// Initialize when DOM is ready
function init() {
    console.log('[AI Translator] Initializing...');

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
