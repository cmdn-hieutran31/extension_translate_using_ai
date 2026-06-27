// Popup logic — Lingo (AI Translator)
// See docs/superpowers/specs/2026-06-13-popup-redesign-design.md

// ===== DOM refs =====
const themeToggleBtn = document.getElementById('themeToggleBtn');
const themeIcon = document.getElementById('themeIcon');
const apiKeyBanner = document.getElementById('apiKeyBanner');
const openSettingsFromBanner = document.getElementById('openSettingsFromBanner');
const sourceText = document.getElementById('sourceText');
const charCount = document.getElementById('charCount');
const speakSourceBtn = document.getElementById('speakSourceBtn');
const clearBtn = document.getElementById('clearBtn');
const ocrToggleBtn = document.getElementById('ocrToggleBtn');
const ocrPanel = document.getElementById('ocrPanel');
const lpTabs = document.getElementById('lpTabs');
const translateAction = document.getElementById('translateAction');
const grammarAction = document.getElementById('grammarAction');
const translateResultCard = document.getElementById('translateResultCard');
const grammarResultCard = document.getElementById('grammarResultCard');
const targetLang = document.getElementById('targetLang');
const translateBtn = document.getElementById('translateBtn');
const grammarBtn = document.getElementById('grammarBtn');
const imageInput = document.getElementById('imageInput');
const activeModelBadge = document.getElementById('activeModelBadge');
const activeModelName = document.getElementById('activeModelName');
const openSettingsBtn = document.getElementById('openSettingsBtn');
const openFlashcardsBtn = document.getElementById('openFlashcardsBtn');
const openHistoryBtn = document.getElementById('openHistoryBtn');

// ===== State =====
let currentTab = 'translate';
let ocrState = 'idle'; // 'idle' | 'loading' | 'done'
let ocrFileName = '';
let ocrExtractedText = '';
let ocrError = '';
let lastTranslationResult = null; // { text, source, detectedLanguage, dictionary }
let lastGrammarResult = null; // { original, corrected }
let flashcardSaved = false;

// ===== Helpers =====
function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// LCS-based word diff (ported from src/content.js diffWords)
function diffWords(string1, string2) {
    const words1 = string1.split(/\s+/);
    const words2 = string2.split(/\s+/);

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

function setButtonLoading(btn, loading, label, iconName) {
    const iconEl = btn.querySelector('.lp-btn-icon');
    const labelEl = btn.querySelector('.lp-btn-label');
    if (loading) {
        setIcon(iconEl, 'loader', { size: 16, className: 'lp-spin' });
        labelEl.textContent = label;
        btn.disabled = true;
    } else {
        setIcon(iconEl, iconName, { size: 16 });
        labelEl.textContent = label;
        updateTranslateButtonState();
    }
}

// ===== Theme =====
function applyTheme(theme) {
    if (theme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        setIcon(themeIcon, 'sun', { size: 16 });
    } else {
        document.documentElement.removeAttribute('data-theme');
        setIcon(themeIcon, 'moon', { size: 16 });
    }
}

themeToggleBtn.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const newTheme = isDark ? 'light' : 'dark';
    applyTheme(newTheme);
    chrome.storage.local.set({ globalTheme: newTheme });
});

chrome.storage.onChanged.addListener((changes) => {
    if (changes.globalTheme) {
        applyTheme(changes.globalTheme.newValue);
    }
    if (changes.apiKey || changes.apiKeys) {
        updateApiKeyBanner();
    }
    if (changes.geminiModel) {
        updateModelBadge(changes.geminiModel.newValue);
    }
});

// ===== API key banner =====
async function hasGeminiKey() {
    const { apiKey, apiKeys } = await chrome.storage.local.get(['apiKey', 'apiKeys']);
    const list = Array.isArray(apiKeys) ? apiKeys.filter(Boolean) : [];
    return list.length > 0 || !!apiKey;
}

async function updateApiKeyBanner() {
    apiKeyBanner.style.display = (await hasGeminiKey()) ? 'none' : 'flex';
}

openSettingsFromBanner.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'openSettings' });
});

// ===== Model badge =====
function formatModelName(modelId) {
    if (!modelId) return '--';
    const parts = modelId.split('-');
    if (parts[0] !== 'gemini') return modelId;

    const version = parts[1] || '';
    const rest = parts.slice(2);
    let suffix = '';
    if (rest[rest.length - 1] === 'preview') {
        suffix = ' (Preview)';
        rest.pop();
    }
    const name = rest.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
    return `Gemini ${version} ${name}${suffix}`.replace(/\s+/g, ' ').trim();
}

function updateModelBadge(modelId) {
    activeModelName.textContent = formatModelName(modelId || 'gemini-1.5-flash-lite');
    activeModelBadge.title = modelId
        ? `Model: ${modelId}\nClick để đổi trong Settings`
        : '';
}

activeModelBadge.addEventListener('click', () => {
    chrome.tabs.create({ url: 'pages/settings/settings.html' });
});

// ===== Get selected text from active tab =====
async function getSelectedText() {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        if (!tab || !tab.id) return '';

        if (
            tab.url &&
            (tab.url.startsWith('chrome://') ||
                tab.url.startsWith('chrome-extension://') ||
                tab.url.startsWith('about:'))
        ) {
            return '';
        }

        if (chrome.scripting && chrome.scripting.executeScript) {
            try {
                const results = await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    func: () => window.getSelection().toString().trim(),
                });

                if (results && results[0] && results[0].result) {
                    return results[0].result;
                }
            } catch (scriptError) {
                // fall through to message-based fallback
            }
        }

        try {
            const response = await chrome.tabs.sendMessage(tab.id, {
                action: 'getSelectedText',
            });
            if (response && response.text) {
                return response.text;
            }
        } catch (msgError) {
            // no content script available on this page
        }

        return '';
    } catch (error) {
        console.error('Error getting selected text:', error);
        return '';
    }
}

// ===== Source card =====
function updateCharCount() {
    const len = sourceText.value.length;
    charCount.textContent = len > 0 ? `${len} ký tự` : 'Trống';
}

function updateTranslateButtonState() {
    const hasText = sourceText.value.trim().length > 0;
    translateBtn.disabled = !hasText;
    grammarBtn.disabled = !hasText;
}

let saveSourceTimeout;
sourceText.addEventListener('input', () => {
    updateCharCount();
    updateTranslateButtonState();
    clearTimeout(saveSourceTimeout);
    saveSourceTimeout = setTimeout(() => {
        const text = sourceText.value;
        if (text.trim()) {
            chrome.storage.local.set({ savedSourceText: text });
        } else {
            chrome.storage.local.remove('savedSourceText');
        }
    }, 500);
});

sourceText.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'Enter') {
        if (currentTab === 'translate') translateBtn.click();
        else grammarBtn.click();
    }
});

clearBtn.addEventListener('click', () => {
    sourceText.value = '';
    updateCharCount();
    updateTranslateButtonState();

    lastTranslationResult = null;
    lastGrammarResult = null;
    flashcardSaved = false;
    translateResultCard.style.display = 'none';
    translateResultCard.innerHTML = '';
    grammarResultCard.style.display = 'none';
    grammarResultCard.innerHTML = '';

    if (window.speechSynthesis) window.speechSynthesis.cancel();

    ocrState = 'idle';
    ocrExtractedText = '';
    ocrError = '';
    ocrFileName = '';
    imageInput.value = '';
    ocrPanel.style.display = 'none';
    ocrToggleBtn.classList.remove('active');

    chrome.storage.local.remove(['savedSourceText', 'savedTranslationResult']);
    sourceText.focus();
});

// ===== Text to speech =====
function speakText(text, lang, buttonEl) {
    if (!text || !window.speechSynthesis) return;

    if (buttonEl.classList.contains('playing')) {
        window.speechSynthesis.cancel();
        buttonEl.classList.remove('playing');
        return;
    }

    window.speechSynthesis.cancel();
    document.querySelectorAll('.playing').forEach((el) => el.classList.remove('playing'));

    const cleanText = text.replace(/<[^>]*>?/gm, '');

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

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = langMap[lang] || 'en-US';

    utterance.onstart = () => buttonEl.classList.add('playing');
    utterance.onend = () => buttonEl.classList.remove('playing');
    utterance.onerror = () => buttonEl.classList.remove('playing');

    window.speechSynthesis.speak(utterance);
}

speakSourceBtn.addEventListener('click', () => {
    const text = sourceText.value.trim();
    if (!text) return;

    chrome.i18n.detectLanguage(text, (result) => {
        let lang = 'en';
        if (result && result.languages && result.languages.length > 0) {
            lang = result.languages[0].language;
        } else {
            if (/[가-힣]/.test(text)) lang = 'ko';
            else if (/[぀-ヿ]/.test(text)) lang = 'ja';
            else if (/[一-鿿]/.test(text)) lang = 'zh';
        }
        speakText(text, lang, speakSourceBtn);
    });
});

// ===== OCR inline panel (idle / loading / done) =====
ocrToggleBtn.addEventListener('click', () => {
    const isOpen = ocrPanel.style.display !== 'none';
    if (isOpen) {
        ocrPanel.style.display = 'none';
        ocrToggleBtn.classList.remove('active');
    } else {
        ocrPanel.style.display = 'block';
        ocrToggleBtn.classList.add('active');
        renderOcrPanel();
    }
});

function renderOcrPanel() {
    if (ocrState === 'loading') {
        ocrPanel.innerHTML = `
            <div class="lp-ocr-dropzone loading">
                <div class="lp-ocr-icon-box"><span data-icon="loader" data-icon-size="22" data-icon-class="lp-spin"></span></div>
                <div class="lp-ocr-title">Đang trích xuất văn bản…</div>
                <div class="lp-ocr-sub">${escapeHtml(ocrFileName)}</div>
            </div>
        `;
    } else if (ocrState === 'done') {
        ocrPanel.innerHTML = `
            <div class="lp-ocr-done">
                <div class="lp-ocr-done-header">
                    <span class="lp-ocr-badge"><span data-icon="check" data-icon-size="13"></span>Đã trích xuất</span>
                    <button class="lp-btn-ghost" id="ocrChangeImageBtn" type="button">
                        <span data-icon="image" data-icon-size="14"></span>Chọn ảnh khác
                    </button>
                </div>
                <div class="lp-ocr-text">${escapeHtml(ocrExtractedText)}</div>
                <button class="lp-btn-primary lp-primary-sm lp-btn-full" id="ocrFillBtn" type="button">
                    <span data-icon="arrow-right" data-icon-size="15"></span>
                    Điền vào ô văn bản
                </button>
            </div>
        `;
    } else {
        ocrPanel.innerHTML = `
            <div class="lp-ocr-dropzone" id="ocrDropzone">
                <div class="lp-ocr-icon-box"><span data-icon="upload" data-icon-size="22"></span></div>
                <div class="lp-ocr-title">Kéo &amp; thả hoặc dán ảnh</div>
                <div class="lp-ocr-sub${ocrError ? ' lp-ocr-error' : ''}">${
                    ocrError ? escapeHtml(ocrError) : 'Hỗ trợ JPG, PNG, WEBP, GIF — tối đa 10MB'
                }</div>
            </div>
        `;
    }

    renderIcons(ocrPanel);
    attachOcrPanelListeners();
}

function attachOcrPanelListeners() {
    if (ocrState === 'idle') {
        const dropzone = document.getElementById('ocrDropzone');
        if (!dropzone) return;

        dropzone.addEventListener('click', () => imageInput.click());

        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropzone.classList.add('drag-over');
        });

        dropzone.addEventListener('dragleave', (e) => {
            e.preventDefault();
            dropzone.classList.remove('drag-over');
        });

        dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropzone.classList.remove('drag-over');

            const file = e.dataTransfer.files[0];
            if (file && file.type.startsWith('image/')) {
                handleImageFile(file);
            } else {
                ocrError = 'Vui lòng thả một file ảnh hợp lệ';
                renderOcrPanel();
            }
        });
    } else if (ocrState === 'done') {
        document.getElementById('ocrChangeImageBtn')?.addEventListener('click', () => {
            ocrState = 'idle';
            ocrError = '';
            imageInput.value = '';
            renderOcrPanel();
        });

        document.getElementById('ocrFillBtn')?.addEventListener('click', () => {
            sourceText.value = ocrExtractedText;
            updateCharCount();
            updateTranslateButtonState();
            chrome.storage.local.set({ savedSourceText: sourceText.value });

            ocrState = 'idle';
            ocrPanel.style.display = 'none';
            ocrToggleBtn.classList.remove('active');
            sourceText.focus();
        });
    }
}

imageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleImageFile(file);
});

document.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (const item of items) {
        if (item.type.startsWith('image/')) {
            e.preventDefault();
            const file = item.getAsFile();
            if (file) {
                ocrPanel.style.display = 'block';
                ocrToggleBtn.classList.add('active');
                handleImageFile(file);
            }
            return;
        }
    }
});

function handleImageFile(file) {
    if (file.size > 10 * 1024 * 1024) {
        ocrState = 'idle';
        ocrError = 'Kích thước ảnh phải nhỏ hơn 10MB';
        renderOcrPanel();
        return;
    }

    ocrFileName = file.name || '';

    const reader = new FileReader();

    reader.onload = (e) => {
        ocrState = 'loading';
        ocrError = '';
        renderOcrPanel();
        extractTextFromImage(e.target.result);
    };

    reader.onerror = () => {
        ocrState = 'idle';
        ocrError = 'Không thể đọc file ảnh';
        renderOcrPanel();
    };

    reader.readAsDataURL(file);
}

async function extractTextFromImage(imageData) {
    try {
        const text = await extractTextWithGemini(imageData);
        if (text && text.trim()) {
            ocrExtractedText = text.trim();
            ocrState = 'done';
        } else {
            ocrState = 'idle';
            ocrError = 'Không tìm thấy văn bản trong ảnh';
        }
    } catch (error) {
        ocrState = 'idle';
        ocrError = error.message || 'Trích xuất ảnh thất bại';
    }
    renderOcrPanel();
}

function extractTextWithGemini(imageData) {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(
            { action: 'callExtractTextAPI', imageData },
            (response) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }
                if (response && response.success) {
                    resolve(response.data);
                } else {
                    reject(new Error(response ? response.error : 'Unknown error'));
                }
            }
        );
    });
}

// ===== Tabs =====
lpTabs.querySelectorAll('.lp-tab').forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.tab));
});

function setTab(tab) {
    currentTab = tab;
    lpTabs.querySelectorAll('.lp-tab').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    translateAction.style.display = tab === 'translate' ? 'flex' : 'none';
    grammarAction.style.display = tab === 'grammar' ? 'flex' : 'none';

    translateResultCard.style.display =
        tab === 'translate' && lastTranslationResult ? 'block' : 'none';
    grammarResultCard.style.display =
        tab === 'grammar' && lastGrammarResult ? 'block' : 'none';
}

// ===== Translate flow =====
targetLang.addEventListener('change', () => {
    chrome.storage.local.set({ savedTargetLang: targetLang.value });
});

translateBtn.addEventListener('click', async () => {
    const text = sourceText.value.trim();
    if (!text) return;

    setButtonLoading(translateBtn, true, 'Đang dịch…');

    try {
        const response = await translateText(text, targetLang.value);
        await applyTranslationResponse(response, text);
    } catch (error) {
        lastTranslationResult = null;
        renderTranslateResult({ state: 'error', message: error.message });
    } finally {
        setButtonLoading(translateBtn, false, 'Dịch', 'languages');
    }
});

// Parse a translate API response, render it, track usage and persist state.
// Shared by the main translate flow and the "Dịch lại bằng AI" button.
async function applyTranslationResponse(response, text) {
    const source = response.source;
    const detectedLanguage = response.detectedLanguage || null;
    const resData = response.data;

    let resultText = '';
    let dictionary = null;
    if (typeof resData === 'object' && resData.dictionary) {
        resultText = resData.translation;
        dictionary = resData.dictionary;
    } else {
        resultText = String(resData);
    }

    lastTranslationResult = { text: resultText, source, detectedLanguage, dictionary };
    flashcardSaved = false;
    renderTranslateResult({ state: 'result', ...lastTranslationResult });

    if (source === 'mymemory') {
        await trackMyMemoryUsage(text.length);
    } else if (source === 'ai') {
        await trackUsage('aiTranslateCount', 'aiTranslateLastDate');
    }

    await chrome.storage.local.set({
        savedTranslationResult: lastTranslationResult,
        savedSourceText: text,
        savedTargetLang: targetLang.value,
    });
}

function translateText(text, targetLangCode, forceAI = false) {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(
            { action: 'callTranslateAPI', text, targetLang: targetLangCode, forceAI },
            (response) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }
                if (response && response.success) {
                    resolve(response);
                } else {
                    reject(new Error(response ? response.error : 'Unknown error'));
                }
            }
        );
    });
}

async function trackMyMemoryUsage(charsUsed) {
    try {
        const data = await chrome.storage.local.get(['myMemoryChars', 'myMemoryLastDate']);
        const today = new Date().toDateString();

        if (data.myMemoryLastDate !== today) {
            await chrome.storage.local.set({
                myMemoryChars: charsUsed,
                myMemoryLastDate: today,
            });
        } else {
            await chrome.storage.local.set({
                myMemoryChars: (data.myMemoryChars || 0) + charsUsed,
            });
        }
    } catch (error) {
        console.error('Failed to track MyMemory usage:', error);
    }
}

async function trackUsage(countKey, dateKey) {
    try {
        const data = await chrome.storage.local.get([countKey, dateKey]);
        const today = new Date().toDateString();

        if (data[dateKey] !== today) {
            await chrome.storage.local.set({ [countKey]: 1, [dateKey]: today });
        } else {
            await chrome.storage.local.set({ [countKey]: (data[countKey] || 0) + 1 });
        }
    } catch (error) {
        console.error('Failed to track usage:', error);
    }
}

function renderTranslateResult({ state, text, source, detectedLanguage, dictionary, message }) {
    if (state === 'error') {
        translateResultCard.innerHTML = `
            <div class="lp-result-error">
                <span class="lp-result-error-icon" data-icon="alert-triangle" data-icon-size="16"></span>
                <span>${escapeHtml(message)}</span>
            </div>
        `;
        translateResultCard.style.display = 'block';
        renderIcons(translateResultCard);
        return;
    }

    const badgeClass =
        source === 'mymemory' ? 'lp-badge-mymemory' : source === 'google_dict' ? 'lp-badge-google' : 'lp-badge-ai';
    const badgeLabel =
        source === 'mymemory' ? 'MyMemory' : source === 'google_dict' ? 'Google Dictionary' : 'AI';

    let dictHtml = '';
    if (dictionary && dictionary.length > 0) {
        dictHtml = '<div class="lp-dict">';
        dictionary.forEach((group) => {
            dictHtml += `<div class="lp-dict-group"><div class="lp-dict-type">${escapeHtml(group.type)}</div>`;
            group.meanings.forEach((item) => {
                const related =
                    item.related && item.related.length > 0
                        ? `<div class="lp-dict-related">${escapeHtml(item.related.join(', '))}</div>`
                        : '';
                dictHtml += `
                    <div class="lp-dict-item">
                        <div class="lp-dict-badge">${escapeHtml(item.word)}</div>
                        ${related}
                    </div>
                `;
            });
            dictHtml += '</div>';
        });
        dictHtml += '</div>';
    }

    const targetName = targetLang.selectedOptions[0]?.textContent || targetLang.value;
    const sourceName = detectedLanguage || 'Tự động';

    // Offer an AI re-translation when the result came from a non-AI source.
    const aiBtnHtml =
        source !== 'ai'
            ? `<button class="lp-btn-ghost lp-retranslate-btn" id="retranslateBtn" type="button">
                    <span data-icon="sparkle" data-icon-size="14" data-icon-fill="currentColor"></span>
                    <span class="lp-retranslate-label">Dịch lại bằng AI</span>
                </button>`
            : '';

    translateResultCard.innerHTML = `
        <div class="lp-result-header">
            <span class="lp-badge ${badgeClass}">${badgeLabel}</span>
            <div class="lp-result-actions">
                <button class="lp-icon-btn" id="speakResultBtn" type="button" title="Nghe">
                    <span data-icon="volume" data-icon-size="18"></span>
                </button>
                <button class="lp-icon-btn" id="copyResultBtn" type="button" title="Sao chép">
                    <span data-icon="copy" data-icon-size="18"></span>
                </button>
                <button class="lp-save-btn${flashcardSaved ? ' saved' : ''}" id="saveFlashcardBtn" type="button" title="Lưu Flashcard">
                    <span data-icon="star" data-icon-size="18" data-icon-fill="${flashcardSaved ? 'currentColor' : 'none'}"></span>
                </button>
            </div>
        </div>
        <div class="lp-result-body">${escapeHtml(text).replace(/\n/g, '<br>')}</div>
        ${dictHtml}
        <div class="lp-result-footer">
            <span>${escapeHtml(sourceName)} → ${escapeHtml(targetName)}</span>
            <span id="flashcardSavedLabel" class="lp-result-saved" style="${flashcardSaved ? '' : 'display:none'}">✓ Đã lưu Flashcard</span>
        </div>
        ${aiBtnHtml}
    `;

    translateResultCard.style.display = 'block';
    renderIcons(translateResultCard);
    attachTranslateResultListeners(text);
}

function attachTranslateResultListeners(resultText) {
    const speakResultBtn = document.getElementById('speakResultBtn');
    const copyResultBtn = document.getElementById('copyResultBtn');
    const saveFlashcardBtn = document.getElementById('saveFlashcardBtn');

    speakResultBtn.addEventListener('click', () => {
        speakText(resultText, targetLang.value, speakResultBtn);
    });

    copyResultBtn.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(resultText);
            setIcon(copyResultBtn.querySelector('span'), 'check', { size: 18 });
            setTimeout(() => {
                setIcon(copyResultBtn.querySelector('span'), 'copy', { size: 18 });
            }, 1400);
        } catch (error) {
            console.error('Copy failed:', error);
        }
    });

    const retranslateBtn = document.getElementById('retranslateBtn');
    if (retranslateBtn) {
        const flashBtnError = (msg) => {
            retranslateBtn.disabled = false;
            const label = retranslateBtn.querySelector('.lp-retranslate-label');
            if (!label) return;
            label.textContent = msg;
            setTimeout(() => {
                label.textContent = 'Dịch lại bằng AI';
            }, 2500);
        };

        retranslateBtn.addEventListener('click', async () => {
            const text = sourceText.value.trim();
            if (!text) return;

            if (!(await hasGeminiKey())) {
                flashBtnError('Cần API key — mở Cài đặt');
                return;
            }

            retranslateBtn.disabled = true;
            const label = retranslateBtn.querySelector('.lp-retranslate-label');
            if (label) label.textContent = 'Đang dịch bằng AI…';

            try {
                // Success re-renders the whole result card (AI button hides).
                const response = await translateText(text, targetLang.value, true);
                await applyTranslationResponse(response, text);
            } catch (error) {
                // Keep the existing translation, surface the error on the button.
                flashBtnError(`Lỗi: ${error.message}`);
            }
        });
    }

    saveFlashcardBtn.addEventListener('click', async () => {
        if (flashcardSaved) return;

        try {
            await saveFlashcard({
                word: sourceText.value.trim(),
                translation: resultText,
                context: 'popup',
                example: sourceText.value.trim(),
                dictionary: [],
            });

            flashcardSaved = true;
            saveFlashcardBtn.classList.add('saved');
            setIcon(saveFlashcardBtn.querySelector('span'), 'star', { size: 18, fill: 'currentColor' });
            const label = document.getElementById('flashcardSavedLabel');
            if (label) label.style.display = '';
        } catch (error) {
            console.error('Save flashcard failed:', error);
        }
    });
}

function saveFlashcard(data) {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ action: 'saveFlashcard', data }, (response) => {
            if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
                return;
            }
            if (response && response.success) {
                resolve(response.data);
            } else {
                reject(new Error(response ? response.error : 'Unknown error'));
            }
        });
    });
}

// ===== Grammar flow =====
grammarBtn.addEventListener('click', async () => {
    const text = sourceText.value.trim();
    if (!text) return;

    setButtonLoading(grammarBtn, true, 'Đang kiểm tra…');

    try {
        const correctedText = await checkGrammar(text);
        lastGrammarResult = { original: text, corrected: correctedText };
        renderGrammarResult({ state: 'result', ...lastGrammarResult });
    } catch (error) {
        lastGrammarResult = null;
        renderGrammarResult({ state: 'error', message: error.message });
    } finally {
        setButtonLoading(grammarBtn, false, 'Kiểm tra ngữ pháp', 'check');
    }
});

function checkGrammar(text) {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ action: 'callGrammarCheckAPI', text }, async (response) => {
            if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
                return;
            }
            if (response && response.success) {
                await trackUsage('grammarCheckCount', 'grammarLastDate');
                resolve(response.data);
            } else {
                reject(new Error(response ? response.error : 'Unknown error'));
            }
        });
    });
}

function renderGrammarResult({ state, original, corrected, message }) {
    if (state === 'error') {
        grammarResultCard.innerHTML = `
            <div class="lp-result-error">
                <span class="lp-result-error-icon" data-icon="alert-triangle" data-icon-size="16"></span>
                <span>${escapeHtml(message)}</span>
            </div>
        `;
        grammarResultCard.style.display = 'block';
        renderIcons(grammarResultCard);
        return;
    }

    const diff = diffWords(original, corrected);
    let diffHtml = '';
    let changeCount = 0;
    let inChangeGroup = false;

    diff.forEach((part) => {
        const value = escapeHtml(part.value);
        if (part.added) {
            diffHtml += `<span class="lp-add">${value}</span> `;
            if (!inChangeGroup) {
                changeCount++;
                inChangeGroup = true;
            }
        } else if (part.removed) {
            diffHtml += `<span class="lp-del">${value}</span> `;
            if (!inChangeGroup) {
                changeCount++;
                inChangeGroup = true;
            }
        } else {
            diffHtml += value + ' ';
            inChangeGroup = false;
        }
    });

    const badgeHtml =
        changeCount > 0
            ? `<span class="lp-badge lp-badge-warning">${changeCount} chỗ cần sửa</span>`
            : `<span class="lp-badge lp-badge-success">Không có lỗi</span>`;

    grammarResultCard.innerHTML = `
        <div class="lp-result-header">
            ${badgeHtml}
            <div class="lp-result-actions">
                <button class="lp-btn-ghost" id="copyCorrectedBtn" type="button">
                    <span data-icon="copy" data-icon-size="14"></span>
                    Copy bản đã sửa
                </button>
            </div>
        </div>
        <div class="lp-result-body lp-diff">${diffHtml}</div>
    `;

    grammarResultCard.style.display = 'block';
    renderIcons(grammarResultCard);

    document.getElementById('copyCorrectedBtn').addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(corrected);
            const btn = document.getElementById('copyCorrectedBtn');
            setIcon(btn.querySelector('span'), 'check', { size: 14 });
            setTimeout(() => setIcon(btn.querySelector('span'), 'copy', { size: 14 }), 1400);
        } catch (error) {
            console.error('Copy failed:', error);
        }
    });
}

// ===== Footer nav =====
openSettingsBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: 'pages/settings/settings.html' });
});

openFlashcardsBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: 'pages/flashcards/flashcards.html' });
});

openHistoryBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: 'pages/history/history.html' });
});

// ===== Init =====
document.addEventListener('DOMContentLoaded', async () => {
    renderIcons();

    const { globalTheme } = await chrome.storage.local.get('globalTheme');
    applyTheme(globalTheme === 'dark' ? 'dark' : 'light');

    await updateApiKeyBanner();

    const { geminiModel } = await chrome.storage.local.get('geminiModel');
    updateModelBadge(geminiModel);

    const { savedSourceText, savedTargetLang, savedTranslationResult } = await chrome.storage.local.get([
        'savedSourceText',
        'savedTargetLang',
        'savedTranslationResult',
    ]);

    if (savedTargetLang) targetLang.value = savedTargetLang;

    const selectedText = await getSelectedText();
    if (selectedText) {
        sourceText.value = selectedText;
    } else if (savedSourceText) {
        sourceText.value = savedSourceText;
        if (savedTranslationResult) {
            lastTranslationResult = savedTranslationResult;
            renderTranslateResult({ state: 'result', ...lastTranslationResult });
        }
    }

    updateCharCount();
    updateTranslateButtonState();
    setTab('translate');
});
