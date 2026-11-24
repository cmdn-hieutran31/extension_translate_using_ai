// Popup + Side Panel — Lingo. Needs shared/icons.js + shared/ui.js.
// Design: design_handoff_lingo_redesign/screens/Popup.html

const $ = (id) => document.getElementById(id);
const sourceText = $('sourceText');
const targetLang = $('targetLang');
const mainBtn = $('mainBtn');
const translateResult = $('translateResult');
const grammarResult = $('grammarResult');
const imagePanel = $('imagePanel');
const imageInput = $('imageInput');
const tabList = $('tabList');
const MAX_CHARS = 5000;
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

// ===== Popup vs side panel =====
// getViews({type:'popup'}) only lists the toolbar popup; anything else (side panel, tab) gets the fluid layout.
const isPopup = chrome.extension.getViews({ type: 'popup' }).includes(window);
if (!isPopup) document.documentElement.classList.add('lp-panel');

// Resolve windowId up front: sidePanel.open must run synchronously in the click (user gesture).
let currentWindowId = null;
chrome.windows.getCurrent((win) => (currentWindowId = win.id));

$('openSidePanelBtn').addEventListener('click', () => {
    if (currentWindowId == null) return;
    chrome.sidePanel
        .open({ windowId: currentWindowId })
        .then(() => isPopup && window.close())
        .catch((error) => console.error('Failed to open side panel:', error));
});

// ===== State =====
let currentTab = 'translate';
let tr = { status: 'idle' }; // status: idle|loading|success|error; result {text, source, detectedLanguage, dictionary, elapsed, word, saved}
let gr = { status: 'idle' }; // result {original, corrected, source}
let ocr = { status: 'idle' }; // idle|loading|done|error; {url, name, size, text, source, error}

// ===== Helpers =====
function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// chrome.runtime.sendMessage → resolves the full response on success, rejects with its error.
function send(msg) {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(msg, (response) => {
            if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
            if (response && response.success) resolve(response);
            else reject(new Error((response && response.error) || 'Lỗi không xác định'));
        });
    });
}

const SOURCES = {
    google_dict: ['globe', 'Google'],
    mymemory: ['database', 'MyMemory'],
    ai: ['sparkles', 'Gemini AI'],
    languagetool: ['spell-check', 'LanguageTool'],
};
function sourceBadge(source) {
    const [ic, label] = SOURCES[source] || ['globe', source || 'Không rõ'];
    return `<span class="badge-src${source === 'ai' ? ' badge-src--ai' : ''}">${icon(ic, { size: 12 })}${escapeHtml(label)}</span>`;
}

const btnIcon = (act, ic, label) =>
    `<button class="btn btn--ghost btn--sm btn-icon" type="button" data-act="${act}" title="${label}" aria-label="${label}">${icon(ic, { size: 14 })}</button>`;
const btnText = (act, ic, label, variant = 'ghost', extra = '') =>
    `<button class="btn btn--${variant} btn--sm" type="button" data-act="${act}" ${extra}>${icon(ic, { size: 14 })}<span>${label}</span></button>`;

// Detected language may be a code ("en") or an English name ("English").
const LANG_CODES = { english: 'en', vietnamese: 'vi', spanish: 'es', french: 'fr', german: 'de', italian: 'it', portuguese: 'pt', russian: 'ru', japanese: 'ja', korean: 'ko', chinese: 'zh', arabic: 'ar', hindi: 'hi' };
function langName(lang) {
    if (!lang) return '';
    const code = LANG_CODES[String(lang).toLowerCase()] || lang;
    try {
        const name = new Intl.DisplayNames(['vi'], { type: 'language' }).of(code);
        return name ? name.charAt(0).toUpperCase() + name.slice(1) : lang;
    } catch {
        return lang;
    }
}

function flashIcon(btn, name = 'check') {
    const original = btn.innerHTML;
    btn.innerHTML = icon(name, { size: 14 }) + (btn.querySelector('span') ? btn.querySelector('span').outerHTML : '');
    setTimeout(() => (btn.innerHTML = original), 1400);
}

async function copyText(text, btn) {
    try {
        await navigator.clipboard.writeText(text);
        flashIcon(btn);
    } catch (error) {
        lpToast('Không sao chép được', { type: 'error', desc: error.message });
    }
}

async function hasGeminiKey() {
    const { apiKey, apiKeys } = await chrome.storage.local.get(['apiKey', 'apiKeys']);
    const list = Array.isArray(apiKeys) ? apiKeys.filter(Boolean) : [];
    return list.length > 0 || !!apiKey;
}

async function requireKey() {
    if (await hasGeminiKey()) return true;
    lpToast('Cần Gemini API key', {
        type: 'error',
        desc: 'Thêm key trong Cài đặt để dùng AI.',
        action: { label: 'Mở Cài đặt', onClick: () => chrome.runtime.sendMessage({ action: 'openSettings' }) },
    });
    return false;
}

async function trackUsage(countKey, dateKey, amount = 1) {
    try {
        const data = await chrome.storage.local.get([countKey, dateKey]);
        const today = new Date().toDateString();
        await chrome.storage.local.set(
            data[dateKey] !== today
                ? { [countKey]: amount, [dateKey]: today }
                : { [countKey]: (data[countKey] || 0) + amount }
        );
    } catch (error) {
        console.error('Failed to track usage:', error);
    }
}

// LCS word diff (same algorithm as src/content.js diffWords), grouped into {same} / {del[], ins[]} runs.
function diffGroups(a, b) {
    const w1 = a.split(/\s+/);
    const w2 = b.split(/\s+/);
    const m = Array.from({ length: w1.length + 1 }, () => new Array(w2.length + 1).fill(0));
    for (let i = 1; i <= w1.length; i++)
        for (let j = 1; j <= w2.length; j++)
            m[i][j] = w1[i - 1] === w2[j - 1] ? m[i - 1][j - 1] + 1 : Math.max(m[i - 1][j], m[i][j - 1]);
    const parts = [];
    let i = w1.length;
    let j = w2.length;
    while (i > 0 || j > 0) {
        if (i > 0 && j > 0 && w1[i - 1] === w2[j - 1]) parts.unshift({ same: w1[--i] }), j--;
        else if (j > 0 && (i === 0 || m[i][j - 1] >= m[i - 1][j])) parts.unshift({ ins: w2[--j] });
        else parts.unshift({ del: w1[--i] });
    }
    const groups = [];
    let cur = null;
    for (const p of parts) {
        if (p.same !== undefined) {
            groups.push(p);
            cur = null;
        } else {
            if (!cur) groups.push((cur = { del: [], ins: [] }));
            if (p.del !== undefined) cur.del.push(p.del);
            else cur.ins.push(p.ins);
        }
    }
    return groups;
}

// ===== Theme / banner / model / due count =====
lpInitTheme($('themeToggleBtn'));

async function updateApiKeyBanner() {
    $('apiKeyBanner').hidden = await hasGeminiKey();
}
$('openSettingsFromBanner').addEventListener('click', () => chrome.runtime.sendMessage({ action: 'openSettings' }));

function formatModelName(modelId) {
    const parts = modelId.split('-');
    if (parts[0] !== 'gemini') return modelId;
    const rest = parts.slice(2);
    let suffix = '';
    if (rest[rest.length - 1] === 'preview') {
        suffix = ' (Preview)';
        rest.pop();
    }
    const name = rest.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
    return `Gemini ${parts[1] || ''} ${name}${suffix}`.replace(/\s+/g, ' ').trim();
}
function updateModelBadge(modelId) {
    const id = modelId || DEFAULT_MODEL;
    $('activeModelName').textContent = formatModelName(id);
    $('activeModelName').title = `Model: ${id} — bấm để đổi trong Cài đặt`;
}

async function updateDueBadge() {
    try {
        const { data } = await send({ action: 'getDueCards', limit: 1000 });
        const n = Array.isArray(data) ? data.length : 0;
        const badge = $('dueBadge');
        badge.hidden = n === 0;
        badge.textContent = n > 99 ? '99+' : String(n);
        $('openFlashcardsBtn').setAttribute('aria-label', n ? `Thẻ từ, ${n} thẻ đến hạn` : 'Thẻ từ');
    } catch {
        // badge just stays hidden
    }
}

chrome.storage.onChanged.addListener((changes) => {
    if (changes.apiKey || changes.apiKeys) updateApiKeyBanner();
    if (changes.geminiModel) updateModelBadge(changes.geminiModel.newValue);
});

const openPage = (path) => chrome.tabs.create({ url: path });
$('openSettingsBtn').addEventListener('click', () => openPage('pages/settings/settings.html'));
$('activeModelName').addEventListener('click', () => openPage('pages/settings/settings.html'));
$('openFlashcardsBtn').addEventListener('click', () => openPage('pages/flashcards/flashcards.html'));
$('openHistoryBtn').addEventListener('click', () => openPage('pages/history/history.html'));
$('openNotesBtn').addEventListener('click', () => openPage('pages/notes/notes.html'));
$('openGrammarBtn').addEventListener('click', () => openPage('pages/grammar/grammar.html'));

// ===== Selected text from the active tab =====
async function getSelectedText() {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab || !tab.id) return '';
        if (tab.url && /^(chrome|chrome-extension|about):/.test(tab.url)) return '';
        if (chrome.scripting && chrome.scripting.executeScript) {
            try {
                const results = await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    func: () => window.getSelection().toString().trim(),
                });
                if (results && results[0] && results[0].result) return results[0].result;
            } catch {
                // fall through to message-based fallback
            }
        }
        try {
            const response = await chrome.tabs.sendMessage(tab.id, { action: 'getSelectedText' });
            if (response && response.text) return response.text;
        } catch {
            // no content script on this page
        }
        return '';
    } catch (error) {
        console.error('Error getting selected text:', error);
        return '';
    }
}

// ===== Input =====
function updateInputState() {
    const len = sourceText.value.length;
    const empty = !sourceText.value.trim();
    $('charCount').textContent = `${len} / ${MAX_CHARS}`;
    mainBtn.disabled = empty;
    $('speakSourceBtn').disabled = empty;
    $('clearBtn').disabled = len === 0;
}

function setSourceText(text) {
    sourceText.value = text.slice(0, MAX_CHARS);
    updateInputState();
}

let saveSourceTimeout;
sourceText.addEventListener('input', () => {
    updateInputState();
    clearTimeout(saveSourceTimeout);
    saveSourceTimeout = setTimeout(() => {
        if (sourceText.value.trim()) chrome.storage.local.set({ savedSourceText: sourceText.value });
        else chrome.storage.local.remove('savedSourceText');
    }, 500);
});

function clearInput() {
    setSourceText('');
    tr = { status: 'idle' };
    gr = { status: 'idle' };
    renderTranslate();
    renderGrammar();
    TTS.stop();
    chrome.storage.local.remove(['savedSourceText', 'savedTranslationResult']);
    sourceText.focus();
}
$('clearBtn').addEventListener('click', clearInput);

// ===== Text to speech =====
const TTS_LANGS = { en: 'en-US', vi: 'vi-VN', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT', pt: 'pt-PT', ru: 'ru-RU', ja: 'ja-JP', ko: 'ko-KR', zh: 'zh-CN', ar: 'ar-SA', hi: 'hi-IN' };
function speakText(text, lang, btn) {
    if (!text) return;
    // Stop only if really playing; a stale aria-pressed must not swallow the click.
    const playing = btn.getAttribute('aria-pressed') === 'true' && TTS.isSpeaking();
    TTS.stop();
    document.querySelectorAll('[aria-pressed="true"][data-tts]').forEach((el) => el.setAttribute('aria-pressed', 'false'));
    if (playing) return;
    btn.dataset.tts = '1';
    TTS.speak(text, {
        lang: TTS_LANGS[lang] || 'en-US',
        onstart: () => btn.setAttribute('aria-pressed', 'true'),
        onend: () => btn.setAttribute('aria-pressed', 'false'),
    });
}

$('speakSourceBtn').addEventListener('click', (e) => {
    const text = sourceText.value.trim();
    if (!text) return;
    const btn = e.currentTarget;
    chrome.i18n.detectLanguage(text, (result) => {
        let lang = 'en';
        if (result && result.languages && result.languages.length > 0) lang = result.languages[0].language;
        else if (/[가-힣]/.test(text)) lang = 'ko';
        else if (/[぀-ヿ]/.test(text)) lang = 'ja';
        else if (/[一-鿿]/.test(text)) lang = 'zh';
        speakText(text, lang, btn);
    });
});

// ===== Tabs =====
const TABS = ['translate', 'grammar', 'image'];
function setTab(tab, focusTab = false) {
    currentTab = tab;
    tabList.querySelectorAll('[role="tab"]').forEach((el) => {
        const on = el.dataset.tab === tab;
        el.setAttribute('aria-selected', String(on));
        el.tabIndex = on ? 0 : -1;
        if (on && focusTab) el.focus();
    });
    $('pp-main').setAttribute('aria-labelledby', `tab-${tab}`);
    $('langRow').hidden = tab !== 'translate';
    $('inputCard').hidden = tab === 'image';
    mainBtn.hidden = tab === 'image';
    $('mainBtnLabel').textContent = tab === 'grammar' ? 'Kiểm tra' : 'Dịch';
    translateResult.hidden = tab !== 'translate';
    grammarResult.hidden = tab !== 'grammar';
    imagePanel.hidden = tab !== 'image';
    sourceText.setAttribute('aria-label', tab === 'grammar' ? 'Văn bản cần kiểm tra' : 'Văn bản cần dịch');
    if (tab === 'image') renderImage();
}
tabList.addEventListener('click', (e) => {
    const t = e.target.closest('[role="tab"]');
    if (t) setTab(t.dataset.tab);
});
tabList.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const i = TABS.indexOf(currentTab) + (e.key === 'ArrowRight' ? 1 : -1);
    setTab(TABS[(i + TABS.length) % TABS.length], true);
});

// ===== Shared result fragments =====
const skeletonHtml = (label) => `
    <div class="pp-skel">
        <span class="skeleton" style="width:88%"></span>
        <span class="skeleton" style="width:64%"></span>
        <div class="pp-skel-foot"><span class="skeleton"></span><span>${label}</span></div>
    </div>`;

const errorHtml = (title, message, secondBtn) => `
    <div class="pp-error" role="alert">
        <span>${icon('circle-alert', { size: 16 })}</span>
        <div>
            <div class="pp-error-title">${title}</div>
            <div class="pp-error-desc">${escapeHtml(message)}</div>
            <div class="pp-error-actions">
                ${btnText('retry', 'rotate-cw', 'Thử lại', 'secondary')}
                ${secondBtn}
            </div>
        </div>
    </div>`;

const emptyHtml = (ic, title, desc) => `
    <div class="pp-empty">
        <div class="empty-icon">${icon(ic, { size: 18 })}</div>
        <div class="empty-title">${title}</div>
        <div class="empty-desc">${desc}</div>
    </div>`;

function setBusy(container, busy) {
    container.setAttribute('aria-busy', String(busy));
    mainBtn.classList.toggle('pp-busy', busy);
}

// ===== Translate =====
targetLang.addEventListener('change', () => chrome.storage.local.set({ savedTargetLang: targetLang.value }));

// Swap: translation becomes the input, detected source language becomes the target. Popup-only —
// not saved, so hover/quick-popup keep translating into the user's usual language.
const swapBtn = document.querySelector('.pp-swap');
swapBtn.addEventListener('click', () => {
    const r = tr.result;
    if (tr.status !== 'success' || !r) return;
    chrome.i18n.detectLanguage(sourceText.value, (res) => {
        const from = (r.detectedLanguage || res?.languages?.[0]?.language || '').split('-')[0];
        const supported = [...targetLang.options].some((o) => o.value === from);
        if (!supported || from === targetLang.value) {
            lpToast('Không đảo chiều được', { type: 'error', desc: 'Không xác định được ngôn ngữ nguồn.' });
            return;
        }
        setSourceText(r.text);
        targetLang.value = from;
        runTranslate();
    });
});

function renderTranslate() {
    swapBtn.disabled = tr.status !== 'success';
    const el = translateResult;
    el.setAttribute('aria-busy', String(tr.status === 'loading'));
    if (tr.status === 'loading') el.innerHTML = skeletonHtml('Đang dịch…');
    else if (tr.status === 'error') el.innerHTML = errorHtml('Không dịch được', tr.error, btnText('ai', 'sparkles', 'Dịch bằng AI'));
    else if (tr.status === 'success') el.innerHTML = translateCardHtml(tr.result);
    else
        el.innerHTML = emptyHtml(
            'languages',
            'Dịch nhanh mọi đoạn chữ',
            'Gõ hoặc dán văn bản vào ô trên. Trên trang web, chỉ cần bôi đen chữ để dịch.'
        );
}

function translateCardHtml(r) {
    const isWord = Array.isArray(r.dictionary) && r.dictionary.length > 0;
    const elapsed = r.elapsed >= 100 ? `${(r.elapsed / 1000).toLocaleString('vi', { maximumFractionDigits: 1 })} giây` : '';
    const meta = (isWord ? ['Từ đơn'] : [langName(r.detectedLanguage), elapsed]).filter(Boolean).join(' · ');

    const main = isWord
        ? `<div class="pp-word-head">
               <span class="pp-word">${escapeHtml(r.word)}</span>
               <div class="pp-translation">${escapeHtml(r.text)}</div>
           </div>
           <div class="pp-pos">
               ${r.dictionary
                   .map(
                       (g) => `<div class="pp-pos-row">
                           <span class="pp-pos-tag">${escapeHtml(g.type)}</span>
                           <span class="pp-pos-text">${escapeHtml((g.meanings || []).slice(0, 4).map((m) => (typeof m === 'string' ? m : m.word)).join(', '))}</span>
                       </div>`
                   )
                   .join('')}
           </div>`
        : `<div class="pp-translation">${escapeHtml(r.text)}</div>`;

    const saveBtn = r.saved
        ? btnText('save', 'bookmark-check', 'Đã lưu', 'secondary', 'disabled')
        : btnText('save', 'bookmark-plus', 'Lưu thẻ', 'secondary');

    return `
        <div class="pp-card">
            <div class="pp-card-body">
                ${main}
                <div class="pp-meta">${sourceBadge(r.source)}<span class="pp-meta-text">${escapeHtml(meta)}</span></div>
            </div>
            <div class="pp-card-actions">
                ${btnIcon('speak', 'volume-2', 'Nghe')}
                ${btnIcon('copy', 'copy', 'Sao chép')}
                <div class="pp-spacer"></div>
                ${r.source !== 'ai' ? btnText('reai', 'sparkles', 'Dịch lại bằng AI') : ''}
                ${saveBtn}
            </div>
        </div>`;
}

// inline = re-translate from the result card: keep the current result visible on failure.
async function runTranslate(forceAI = false, inline = null) {
    const text = sourceText.value.trim();
    if (!text || tr.status === 'loading') return;
    if (forceAI && !(await requireKey())) return;

    const lang = targetLang.value;
    if (inline) inline.classList.add('loading');
    else {
        tr = { status: 'loading' };
        renderTranslate();
    }
    setBusy(translateResult, true);
    const t0 = performance.now();
    try {
        const response = await send({ action: 'callTranslateAPI', text, targetLang: lang, forceAI });
        const data = response.data;
        const isObj = data && typeof data === 'object';
        const result = {
            text: isObj ? data.translation : String(data),
            dictionary: isObj ? data.dictionary || null : null,
            source: response.source,
            detectedLanguage: response.detectedLanguage || null,
            elapsed: Math.round(performance.now() - t0),
            word: text,
            saved: false,
        };
        tr = { status: 'success', result };
        if (result.source === 'mymemory') await trackUsage('myMemoryChars', 'myMemoryLastDate', text.length);
        else if (result.source === 'ai') await trackUsage('aiTranslateCount', 'aiTranslateLastDate');
        await chrome.storage.local.set({ savedTranslationResult: result, savedSourceText: text, savedTargetLang: lang });
    } catch (error) {
        if (inline) lpToast('Dịch bằng AI thất bại', { type: 'error', desc: error.message });
        else tr = { status: 'error', error: error.message };
    } finally {
        setBusy(translateResult, false);
        renderTranslate();
    }
}

async function saveCurrentFlashcard(btn) {
    const r = tr.result;
    if (!r || r.saved) return;
    btn.classList.add('loading');
    try {
        const res = await send({
            action: 'saveFlashcard',
            data: { word: r.word, translation: r.text, context: 'popup', example: '', dictionary: r.dictionary || [] },
        });
        r.saved = true;
        chrome.storage.local.set({ savedTranslationResult: r });
        renderTranslate();
        updateDueBadge();
        if (res.duplicate) lpToast('Từ này đã có trong thẻ từ', { desc: r.word });
    } catch (error) {
        btn.classList.remove('loading');
        lpToast('Không lưu được thẻ', { type: 'error', desc: error.message });
    }
}

translateResult.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'retry') runTranslate(false);
    else if (act === 'ai') runTranslate(true);
    else if (act === 'reai') runTranslate(true, btn);
    else if (act === 'speak') speakText(tr.result.text, targetLang.value, btn);
    else if (act === 'copy') copyText(tr.result.text, btn);
    else if (act === 'save') saveCurrentFlashcard(btn);
});

// ===== Grammar =====
function renderGrammar() {
    const el = grammarResult;
    el.setAttribute('aria-busy', String(gr.status === 'loading'));
    if (gr.status === 'loading') el.innerHTML = skeletonHtml('Đang kiểm tra…');
    else if (gr.status === 'error') el.innerHTML = errorHtml('Không kiểm tra được', gr.error, btnText('ai', 'sparkles', 'Kiểm tra bằng AI'));
    else if (gr.status === 'success') el.innerHTML = grammarCardHtml(gr.result);
    else
        el.innerHTML = emptyHtml(
            'spell-check',
            'Kiểm tra ngữ pháp',
            'Gõ hoặc dán câu vào ô trên rồi bấm Kiểm tra. Chỗ sai sẽ được gạch và gợi ý sửa.'
        );
}

function grammarCardHtml({ original, corrected, source }) {
    const groups = diffGroups(original, corrected);
    const changes = groups.filter((g) => g.same === undefined);
    const words = (arr) => escapeHtml(arr.join(' '));
    const diff = groups
        .map((g) =>
            g.same !== undefined
                ? escapeHtml(g.same)
                : [g.del.length && `<del>${words(g.del)}</del>`, g.ins.length && `<ins>${words(g.ins)}</ins>`].filter(Boolean).join(' ')
        )
        .join(' ');
    const issues = changes
        .map(
            (g) =>
                `<div class="pp-issue"><div>${g.del.length ? `<s>${words(g.del)}</s>` : 'Thêm'} → ${
                    g.ins.length ? `<b>${words(g.ins)}</b>` : 'bỏ'
                }</div></div>`
        )
        .join('');
    const head = changes.length
        ? `<span>${changes.length} lỗi</span>`
        : `<span class="pp-gram-ok">Không có lỗi</span>`;

    return `
        <div class="pp-card">
            <div class="pp-card-body" style="padding-bottom:12px">
                <div class="pp-gram-head">${head}<div class="pp-spacer"></div>${sourceBadge(source)}</div>
                <div class="pp-diff diff">${diff}</div>
                ${issues ? `<div>${issues}</div>` : ''}
            </div>
            <div class="pp-card-actions pp-card-actions--gram">
                ${btnText('copy', 'copy', 'Sao chép bản sửa', 'secondary')}
                <div class="pp-spacer"></div>
                ${source !== 'ai' ? btnText('ai', 'sparkles', 'Kiểm tra sâu bằng AI') : ''}
            </div>
        </div>`;
}

async function runGrammar(forceAI = false) {
    const text = sourceText.value.trim();
    if (!text || gr.status === 'loading') return;
    if (forceAI && !(await requireKey())) return;
    gr = { status: 'loading' };
    renderGrammar();
    setBusy(grammarResult, true);
    try {
        const response = await send({ action: 'callGrammarCheckAPI', text, forceAI });
        await trackUsage('grammarCheckCount', 'grammarLastDate');
        gr = { status: 'success', result: { original: text, corrected: String(response.data), source: response.source || (forceAI ? 'ai' : 'languagetool') } };
    } catch (error) {
        gr = { status: 'error', error: error.message };
    } finally {
        setBusy(grammarResult, false);
        renderGrammar();
    }
}

grammarResult.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'retry') runGrammar(false);
    else if (act === 'ai') runGrammar(true);
    else if (act === 'copy') copyText(gr.result.corrected, btn);
});

mainBtn.addEventListener('click', () => (currentTab === 'grammar' ? runGrammar() : runTranslate()));

// ===== Image (OCR) =====
const fmtSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

function renderImage() {
    const mod = $('modKey').textContent;
    let html = '';
    if (ocr.status === 'idle' || !ocr.url) {
        html = `
            <div class="pp-drop" id="dropzone" role="button" tabindex="0" aria-label="Chọn ảnh để trích xuất văn bản">
                <div class="empty-icon">${icon('image-up', { size: 18 })}</div>
                <div class="pp-drop-title">Kéo thả ảnh vào đây</div>
                <div class="pp-drop-sub">hoặc dán <span class="kbd">${mod}</span> <span class="kbd">V</span> · <button type="button" data-act="pick">chọn ảnh từ máy</button></div>
                <div class="pp-drop-hint">PNG, JPG, WebP · tối đa 10 MB</div>
            </div>`;
    } else {
        html = `
            <div class="pp-preview">
                <img src="${escapeHtml(ocr.url)}" alt="${escapeHtml(ocr.name)}" />
                <div class="pp-preview-bar">
                    <span>${icon('image', { size: 14 })}</span>
                    <span class="pp-preview-name">${escapeHtml(ocr.name)} · ${fmtSize(ocr.size)}</span>
                    <button class="btn btn--ghost btn--xs btn-icon" type="button" data-act="remove" title="Bỏ ảnh" aria-label="Bỏ ảnh">${icon('x', { size: 14 })}</button>
                </div>
            </div>`;
        if (ocr.status === 'loading') html += skeletonHtml('Đang trích xuất văn bản…');
        else if (ocr.status === 'done')
            html += `
                <div class="pp-ocr-label"><span class="label-caps">Văn bản trích xuất</span>${sourceBadge(ocr.source)}</div>
                <div class="pp-ocr-text">
                    <div>${escapeHtml(ocr.text)}</div>
                    <div class="pp-ocr-meta"><span>${ocr.text.length} ký tự</span>${btnIcon('copy', 'copy', 'Sao chép').replace('btn--sm', 'btn--xs')}</div>
                </div>
                <button class="btn btn--primary btn--block pp-primary" type="button" data-act="translate">${icon('languages', { size: 15 })}<span>Dịch văn bản này</span></button>`;
    }
    if (ocr.error) html += errorHtml('Không trích xuất được', ocr.error, btnText('pick', 'image', 'Chọn ảnh khác'));
    imagePanel.innerHTML = html;
    imagePanel.setAttribute('aria-busy', String(ocr.status === 'loading'));
}

imagePanel.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    const act = btn ? btn.dataset.act : e.target.closest('#dropzone') ? 'pick' : null;
    if (act === 'pick') imageInput.click();
    else if (act === 'remove') {
        ocr = { status: 'idle' };
        imageInput.value = '';
        renderImage();
    } else if (act === 'retry') ocr.url ? extractText() : imageInput.click();
    else if (act === 'copy') copyText(ocr.text, btn);
    else if (act === 'translate') {
        setSourceText(ocr.text);
        chrome.storage.local.set({ savedSourceText: sourceText.value });
        setTab('translate');
        runTranslate();
    }
});
imagePanel.addEventListener('keydown', (e) => {
    if (e.target.id === 'dropzone' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        imageInput.click();
    }
});
imagePanel.addEventListener('dragover', (e) => {
    e.preventDefault();
    $('dropzone')?.classList.add('is-over');
});
imagePanel.addEventListener('dragleave', () => $('dropzone')?.classList.remove('is-over'));
imagePanel.addEventListener('drop', (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) handleImageFile(file);
    else {
        ocr = { status: 'idle', error: 'Vui lòng thả một file ảnh hợp lệ.' };
        renderImage();
    }
});

imageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleImageFile(file);
});

document.addEventListener('paste', (e) => {
    for (const item of e.clipboardData?.items || []) {
        if (!item.type.startsWith('image/')) continue;
        const file = item.getAsFile();
        if (!file) return;
        e.preventDefault();
        setTab('image');
        handleImageFile(file);
        return;
    }
});

function handleImageFile(file) {
    if (file.size > 10 * 1024 * 1024) {
        ocr = { status: 'idle', error: 'Kích thước ảnh phải nhỏ hơn 10 MB.' };
        renderImage();
        return;
    }
    const reader = new FileReader();
    reader.onload = () => {
        ocr = { status: 'loading', url: reader.result, name: file.name || 'ảnh dán.png', size: file.size };
        extractText();
    };
    reader.onerror = () => {
        ocr = { status: 'idle', error: 'Không thể đọc file ảnh.' };
        renderImage();
    };
    reader.readAsDataURL(file);
}

let ocrRequestId = 0;
async function extractText() {
    const id = ++ocrRequestId;
    ocr = { ...ocr, status: 'loading', error: '' };
    renderImage();
    try {
        const response = await send({ action: 'callExtractTextAPI', imageData: ocr.url });
        if (id !== ocrRequestId) return; // a newer image replaced this one
        const text = String(response.data || '').trim();
        if (text) ocr = { ...ocr, status: 'done', text, source: response.source || 'ai' };
        else ocr = { ...ocr, status: 'error', error: 'Không tìm thấy văn bản trong ảnh.' };
    } catch (error) {
        if (id !== ocrRequestId) return;
        ocr = { ...ocr, status: 'error', error: error.message || 'Trích xuất ảnh thất bại.' };
    }
    renderImage();
}

// ===== Keyboard =====
document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (currentTab === 'image') imagePanel.querySelector('[data-act="translate"]')?.click();
        else mainBtn.click();
    } else if (e.key === 'Escape' && e.target === sourceText && sourceText.value) {
        e.preventDefault();
        clearInput();
    }
});

// ===== Init =====
document.addEventListener('DOMContentLoaded', async () => {
    renderIcons();
    if (!/Mac|iPhone|iPad/.test(navigator.platform)) $('modKey').textContent = 'Ctrl';

    updateApiKeyBanner();
    updateDueBadge();
    const { geminiModel, savedSourceText, savedTargetLang, savedTranslationResult } = await chrome.storage.local.get([
        'geminiModel',
        'savedSourceText',
        'savedTargetLang',
        'savedTranslationResult',
    ]);
    updateModelBadge(geminiModel);
    if (savedTargetLang) targetLang.value = savedTargetLang;

    const selectedText = await getSelectedText();
    let lastPicked = selectedText; // side panel: only react when the page selection actually changes
    if (selectedText) setSourceText(selectedText);
    else if (savedSourceText) {
        setSourceText(savedSourceText);
        if (savedTranslationResult && savedTranslationResult.text) {
            tr = { status: 'success', result: { word: savedSourceText.trim(), ...savedTranslationResult } };
        }
    }

    updateInputState();
    renderTranslate();
    renderGrammar();
    setTab('translate');
    sourceText.focus();
    if (selectedText) runTranslate(); // opened on a selection: translate right away

    // Side panel stays open: pick up a new page selection whenever the user comes back to it.
    if (!isPopup) {
        window.addEventListener('focus', async () => {
            const text = await getSelectedText();
            if (!text || text === lastPicked) return;
            lastPicked = text;
            if (text === sourceText.value.trim()) return;
            setSourceText(text);
            setTab('translate');
            runTranslate(); // replaces the old result, which belonged to the previous text
        });
    }
});
