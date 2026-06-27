// Background service worker

// Helper function to fetch with timeout
async function fetchWithTimeout(resource, options = {}) {
    const { timeout = 8000 } = options;

    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);

    try {
        const response = await fetch(resource, {
            ...options,
            signal: controller.signal,
        });
        clearTimeout(id);
        return response;
    } catch (error) {
        clearTimeout(id);
        throw error;
    }
}

// Helper: Get selected Gemini model from storage
async function getGeminiModel() {
    const data = await chrome.storage.local.get('geminiModel');
    return data.geminiModel || 'gemini-1.5-flash-lite';
}

// ========== GEMINI API KEY MANAGER (multi-key + auto rotation) ==========
// Users can store several Gemini keys. Requests are spread across them
// round-robin (so daily quota adds up = "translate more"), and a key that
// returns 429 / invalid is put on a short cooldown and skipped automatically
// so the next request transparently uses another key (no 1-2 min wait).

const KEY_COOLDOWN_RATE_LIMIT = 60 * 1000; // 429 → rest this key for 60s
const KEY_COOLDOWN_INVALID = 10 * 60 * 1000; // bad / unauthorized key → rest 10 min

// Returns the configured Gemini keys, migrating a legacy single `apiKey`.
async function getApiKeys() {
    const data = await chrome.storage.local.get(['apiKeys', 'apiKey']);
    let keys = Array.isArray(data.apiKeys) ? data.apiKeys : [];
    if (keys.length === 0 && data.apiKey) {
        keys = [data.apiKey];
        await chrome.storage.local.set({ apiKeys: keys });
    }
    // Trim, drop empties, de-duplicate while preserving order.
    return [...new Set(keys.map((k) => String(k).trim()).filter(Boolean))];
}

async function hasApiKey() {
    return (await getApiKeys()).length > 0;
}

// Order keys for a request: round-robin start point, cooled-down keys last.
async function getKeysForRequest() {
    const keys = await getApiKeys();
    if (keys.length === 0) return [];

    const st = await chrome.storage.local.get(['geminiKeyIndex', 'geminiKeyCooldowns']);
    const start = (st.geminiKeyIndex || 0) % keys.length;
    const cooldowns = st.geminiKeyCooldowns || {};
    const now = Date.now();

    // Advance the round-robin pointer for the next request (fire-and-forget).
    chrome.storage.local.set({ geminiKeyIndex: (start + 1) % keys.length });

    const rotated = keys.slice(start).concat(keys.slice(0, start));
    const fresh = rotated.filter((k) => !(cooldowns[k] > now));
    const cooled = rotated.filter((k) => cooldowns[k] > now);
    return fresh.concat(cooled); // try cooled keys only as a last resort
}

async function markKeyCooldown(key, ms) {
    const st = await chrome.storage.local.get('geminiKeyCooldowns');
    const cd = st.geminiKeyCooldowns || {};
    cd[key] = Date.now() + ms;
    // Garbage-collect expired entries so the object stays small.
    const now = Date.now();
    for (const k of Object.keys(cd)) if (cd[k] <= now) delete cd[k];
    await chrome.storage.local.set({ geminiKeyCooldowns: cd });
}

// Calls Gemini generateContent, rotating through keys on rate-limit / invalid
// key. Returns parsed JSON on success; throws on total failure.
async function callGeminiAPI(body, { timeout = 15000 } = {}) {
    const keys = await getKeysForRequest();
    if (keys.length === 0) {
        const err = new Error('NO_API_KEY');
        err.code = 'NO_API_KEY';
        throw err;
    }

    const model = await getGeminiModel();
    let lastError = null;
    let sawRateLimit = false;

    for (const key of keys) {
        try {
            const response = await fetchWithTimeout(
                `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                    timeout,
                }
            );

            if (response.status === 429) {
                await markKeyCooldown(key, KEY_COOLDOWN_RATE_LIMIT);
                sawRateLimit = true;
                lastError = new Error('API Rate Limit Exceeded');
                continue; // try the next key
            }

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                const message = errorData.error?.message || `API error: ${response.status}`;
                // Invalid / unauthorized key → rest it longer and try another.
                if ([400, 401, 403].includes(response.status)) {
                    await markKeyCooldown(key, KEY_COOLDOWN_INVALID);
                    lastError = new Error(message);
                    continue;
                }
                // Server-side / transient error → also try the next key.
                lastError = new Error(message);
                continue;
            }

            const data = await response.json();
            if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
                lastError = new Error('Invalid response from API');
                continue;
            }
            return data; // success
        } catch (error) {
            // Network / timeout / abort → remember and try the next key.
            lastError = error;
            continue;
        }
    }

    if (sawRateLimit) {
        throw new Error('Tất cả API key đều đang bị giới hạn. Vui lòng đợi 1-2 phút hoặc thêm key mới.');
    }
    throw lastError || new Error('All API keys failed');
}

// ========== TRANSLATION CACHE (speed + fewer API calls) ==========
const TRANSLATION_CACHE_TTL = 10 * 60 * 1000; // 10 minutes
const TRANSLATION_CACHE_MAX = 300;
const translationCache = new Map(); // key → { response, ts }

function getCachedTranslation(cacheKey) {
    const hit = translationCache.get(cacheKey);
    if (!hit) return null;
    if (Date.now() - hit.ts > TRANSLATION_CACHE_TTL) {
        translationCache.delete(cacheKey);
        return null;
    }
    // Refresh LRU position.
    translationCache.delete(cacheKey);
    translationCache.set(cacheKey, hit);
    return hit.response;
}

function setCachedTranslation(cacheKey, response) {
    translationCache.set(cacheKey, { response, ts: Date.now() });
    if (translationCache.size > TRANSLATION_CACHE_MAX) {
        // Evict the oldest entry (first inserted).
        const oldest = translationCache.keys().next().value;
        translationCache.delete(oldest);
    }
}

// Helper function to translate text using Gemini API
async function translateTextWithGemini(text, targetLang, context = '') {
    const languageNames = {
        en: 'English',
        vi: 'Vietnamese',
        es: 'Spanish',
        fr: 'French',
        de: 'German',
        it: 'Italian',
        pt: 'Portuguese',
        ru: 'Russian',
        ja: 'Japanese',
        ko: 'Korean',
        zh: 'Chinese',
        ar: 'Arabic',
        hi: 'Hindi',
    };

    const targetLanguage = languageNames[targetLang] || 'Vietnamese';

    // Only include the context block if it actually adds information beyond the text itself.
    const cleanContext = (context || '').trim();
    const useContext =
        cleanContext &&
        cleanContext.toLowerCase() !== text.trim().toLowerCase() &&
        cleanContext.length <= 600;
    const contextBlock = useContext
        ? `\nSurrounding context (for disambiguation ONLY — do NOT translate or include it in the output, just use it to pick the correct meaning of ambiguous words):\n"""${cleanContext}"""\n`
        : '';

    const prompt = `You are an expert, native-level translator. Translate the text below into ${targetLanguage} and detect the source language.

Guidelines:
- Produce a natural, fluent translation that a native ${targetLanguage} speaker would actually write — convey the meaning, NOT a word-for-word literal rendering.
- Preserve the original tone and register (formal/casual/technical) and any nuance.
- Adapt idioms, slang, and wordplay to natural equivalents in ${targetLanguage} rather than translating them literally.
- Keep proper nouns, brand names, code, URLs, numbers, and placeholders unchanged.
- Preserve the original line breaks and basic formatting.
- Output ONLY the translation — no explanations, notes, alternatives, or quotation marks added.
${contextBlock}
Respond with ONLY a valid JSON object (no markdown, no code fences, no explanations) in this exact format:
{"translation": "<the translated text>", "detectedLanguage": "<source language name in English, e.g. English>"}

Text to translate:
${text}`;

    try {
        const data = await callGeminiAPI(
            {
                contents: [
                    {
                        parts: [{ text: prompt }],
                    },
                ],
                generationConfig: {
                    temperature: 0.3, // Low for accuracy, but enough headroom for natural phrasing
                    topK: 40,
                    topP: 0.95,
                    maxOutputTokens: 1024, // Reduced from 2048 to speed up finalization
                },
            },
            { timeout: 15000 }
        );

        const rawText = data.candidates[0].content.parts[0].text.trim();

        let translation = rawText;
        let detectedLanguage = null;

        try {
            const jsonText = rawText
                .replace(/^```(?:json)?\s*/i, '')
                .replace(/\s*```$/, '')
                .trim();
            const parsed = JSON.parse(jsonText);
            if (typeof parsed.translation === 'string') {
                translation = parsed.translation;
                detectedLanguage =
                    typeof parsed.detectedLanguage === 'string' ? parsed.detectedLanguage : null;
            }
        } catch (parseError) {
            // Fall back to using the raw text as the translation.
        }

        return {
            success: true,
            data: translation,
            detectedLanguage,
        };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// Helper: Translate using MyMemory API
async function translateWithMyMemory(text, targetLang) {
    const langMap = {
        en: 'en',
        vi: 'vi',
        es: 'es',
        fr: 'fr',
        de: 'de',
        it: 'it',
        pt: 'pt',
        ru: 'ru',
        ja: 'ja',
        ko: 'ko',
        zh: 'zh',
        ar: 'ar',
        hi: 'hi',
    };

    const sourceLang = 'autodetect';
    const target = langMap[targetLang] || 'vi';

    try {
        const response = await fetchWithTimeout(
            `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${sourceLang}|${target}`,
            { timeout: 3000 } // 3 seconds timeout for MyMemory
        );

        if (!response.ok) {
            throw new Error(`MyMemory API error: ${response.status}`);
        }

        const data = await response.json();

        if (data.responseStatus === 200 && data.responseData) {
            return {
                success: true,
                data: data.responseData.translatedText,
                source: 'mymemory',
            };
        }

        // Check for quota exceeded or other specific MyMemory errors
        if (data.responseStatus === 403 || data.responseStatus === 429) {
            throw new Error('MyMemory quota exceeded');
        }

        // For other non-200 statuses
        throw new Error(data.responseDetails || 'MyMemory translation failed');
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// Helper: Check Dictionary using Google Translate API (Free endpoint)
async function checkDictionaryWithGoogle(text, targetLang) {
    const langMap = {
        en: 'en',
        vi: 'vi',
        es: 'es',
        fr: 'fr',
        de: 'de',
        it: 'it',
        pt: 'pt',
        ru: 'ru',
        ja: 'ja',
        ko: 'ko',
        zh: 'zh',
        ar: 'ar',
        hi: 'hi',
    };
    const target = langMap[targetLang] || 'vi';

    try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${target}&dt=t&dt=bd&q=${encodeURIComponent(text)}`;
        const response = await fetchWithTimeout(url, { timeout: 2000 }); // 2 seconds for Dictionary

        if (!response.ok) {
            if (response.status === 429) {
                throw new Error(
                    'Google Dictionary API rate limit reached. Fallback triggered.'
                );
            }
            throw new Error(`Google API error: ${response.status}`);
        }

        const data = await response.json();

        // data[0] contains direct translation, data[1] contains dictionary entries
        let translation = '';
        let dictionary = [];

        // Add direct translation as the primary meaning
        if (data[0] && data[0][0] && data[0][0][0]) {
            translation = data[0][0][0];
        } else {
            throw new Error('No primary translation found from Google');
        }

        // Add dictionary details if available
        if (data[1] && Array.isArray(data[1])) {
            data[1].forEach((partOfSpeech) => {
                const type = partOfSpeech[0]; // e.g., "noun", "verb"
                const meanings = partOfSpeech[1] || []; // e.g., ["thăng chức", "quảng bá"]

                // Detailed meanings list for extra UX
                const detailedMeanings = [];
                if (partOfSpeech[2] && Array.isArray(partOfSpeech[2])) {
                    partOfSpeech[2].forEach((detail) => {
                        if (detail[0] && detail[1]) {
                            detailedMeanings.push({
                                word: detail[0],
                                related: detail[1],
                            });
                        }
                    });
                }

                // Map English parts of speech to Vietnamese for better UX
                const typeMap = {
                    noun: 'Danh từ',
                    verb: 'Động từ',
                    adjective: 'Tính từ',
                    adverb: 'Trạng từ',
                    pronoun: 'Đại từ',
                    preposition: 'Giới từ',
                    conjunction: 'Liên từ',
                    interjection: 'Thán từ',
                };
                const displayType = typeMap[type] || type;

                if (detailedMeanings.length > 0) {
                    dictionary.push({
                        type: displayType,
                        meanings: detailedMeanings,
                    });
                } else if (meanings.length > 0) {
                    dictionary.push({
                        type: displayType,
                        meanings: meanings.map((m) => ({ word: m, related: [] })),
                    });
                }
            });
        }

        return {
            success: true,
            data: { translation, dictionary },
            source: 'google_dict',
        };
    } catch (error) {
        console.error('[AI Translator] Google Dict Error:', error);
        return { success: false, error: error.message };
    }
}

// Helper function to check grammar using Gemini API
async function checkGrammarWithGemini(text) {
    const prompt = `You are a professional grammar checker. Your task is to:
1. Check ONLY grammar errors (subject-verb agreement, verb tense, sentence structure, articles, etc.)
2. Do NOT change capitalization - keep the original capitalization exactly as is
3. Do NOT add or remove punctuation unless it's a grammatical error
4. Fix only real grammar mistakes
5. Return ONLY the corrected version of the text, no explanations

Text to check:
${text}`;

    try {
        const data = await callGeminiAPI(
            {
                contents: [
                    {
                        parts: [{ text: prompt }],
                    },
                ],
                generationConfig: {
                    temperature: 0.3,
                    topK: 1,
                    topP: 1,
                    maxOutputTokens: 2048,
                },
            },
            { timeout: 15000 }
        );

        return {
            success: true,
            data: data.candidates[0].content.parts[0].text.trim(),
        };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// Helper: Extract text from image using Gemini Vision API
async function extractTextWithGemini(imageData) {
    const prompt = `Extract ALL text from this image accurately.
Rules:
1. Preserve the original structure and line breaks
2. Include ALL text visible in the image
3. If there are multiple languages, extract all of them
4. Return ONLY the extracted text, no explanations
5. Do not add any formatting or additional text`;

    try {
        const data = await callGeminiAPI(
            {
                contents: [
                    {
                        parts: [
                            { text: prompt },
                            {
                                inline_data: {
                                    mime_type: imageData.split(';')[0].split(':')[1],
                                    data: imageData.split(',')[1],
                                },
                            },
                        ],
                    },
                ],
                generationConfig: {
                    temperature: 0.1,
                    topK: 1,
                    topP: 1,
                    maxOutputTokens: 4096,
                },
            },
            { timeout: 15000 }
        );

        return {
            success: true,
            data: data.candidates[0].content.parts[0].text.trim(),
        };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// Handle extension installation
chrome.runtime.onInstalled.addListener(() => {
    console.log('AI Translator extension installed');

    // Create context menus
    chrome.contextMenus.create({
        id: 'translate-text',
        title: 'Translate with AI',
        contexts: ['selection'],
    });

    chrome.contextMenus.create({
        id: 'check-grammar',
        title: 'Check Grammar with AI',
        contexts: ['selection'],
    });

    chrome.contextMenus.create({
        id: 'separator',
        type: 'separator',
        contexts: ['selection'],
    });

    chrome.contextMenus.create({
        id: 'open-settings',
        title: 'Open AI Translator Settings',
        contexts: ['all'],
    });

    setupStudyReminderAlarm();
});

// ========== Study reminders (spaced-repetition notifications) ==========
const STUDY_ALARM_NAME = 'studyReminder';
const STUDY_NOTIFICATION_ID = 'studyReminderNotification';
// How often (minutes) to check for due cards while the browser is running.
const STUDY_CHECK_PERIOD_MIN = 60;
// Don't re-notify more than once per this window even if cards stay due.
const STUDY_RENOTIFY_COOLDOWN_MS = 3 * 60 * 60 * 1000; // 3 hours

function setupStudyReminderAlarm() {
    chrome.alarms.create(STUDY_ALARM_NAME, {
        delayInMinutes: 1,
        periodInMinutes: STUDY_CHECK_PERIOD_MIN,
    });
}

// Re-arm the alarm whenever the service worker / browser starts.
chrome.runtime.onStartup.addListener(setupStudyReminderAlarm);

chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === STUDY_ALARM_NAME) {
        checkAndNotifyDueCards().catch((e) =>
            console.error('[AI Translator] Study reminder check failed:', e)
        );
    }
});

async function checkAndNotifyDueCards() {
    const { studyReminderEnabled, lastStudyReminderAt } =
        await chrome.storage.local.get(['studyReminderEnabled', 'lastStudyReminderAt']);

    // Default ON when the user has never set the preference.
    if (studyReminderEnabled === false) return;

    // Respect the cooldown so we don't nag every hour.
    const last = lastStudyReminderAt ? new Date(lastStudyReminderAt).getTime() : 0;
    if (Date.now() - last < STUDY_RENOTIFY_COOLDOWN_MS) return;

    const due = await getDueFlashcards();
    if (!due || due.length === 0) return;

    const count = due.length;
    chrome.notifications.create(STUDY_NOTIFICATION_ID, {
        type: 'basic',
        iconUrl: chrome.runtime.getURL('assets/icons/icon128.png'),
        title: 'Đến giờ ôn từ vựng! 📚',
        message:
            count === 1
                ? 'Bạn có 1 thẻ đến hạn ôn tập. Bấm để luyện tập ngay.'
                : `Bạn có ${count} thẻ đến hạn ôn tập. Bấm để luyện tập ngay.`,
        priority: 2,
    });

    await chrome.storage.local.set({ lastStudyReminderAt: new Date().toISOString() });
}

// Clicking the reminder opens the study session.
chrome.notifications.onClicked.addListener((notificationId) => {
    if (notificationId === STUDY_NOTIFICATION_ID) {
        chrome.tabs.create({
            url: chrome.runtime.getURL('pages/flashcards/study.html'),
        });
        chrome.notifications.clear(STUDY_NOTIFICATION_ID);
    }
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'translate-text') {
        // Send message to content script to translate
        chrome.tabs.sendMessage(
            tab.id,
            {
                action: 'translateFromContextMenu',
                text: info.selectionText,
            },
            (response) => {
                if (chrome.runtime.lastError) {
                    console.error(
                        'Error sending message:',
                        chrome.runtime.lastError.message
                    );
                }
            }
        );
    } else if (info.menuItemId === 'check-grammar') {
        // Send message to content script to check grammar
        chrome.tabs.sendMessage(
            tab.id,
            {
                action: 'checkGrammarFromContextMenu',
                text: info.selectionText,
            },
            (response) => {
                if (chrome.runtime.lastError) {
                    console.error(
                        'Error sending message:',
                        chrome.runtime.lastError.message
                    );
                }
            }
        );
    } else if (info.menuItemId === 'open-settings') {
        // Open settings page
        chrome.tabs.create({ url: 'pages/settings/settings.html' });
    }
});

// Handle keyboard shortcuts
chrome.commands.onCommand.addListener((command) => {
    console.log('[AI Translator Background] Command received:', command);

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs || tabs.length === 0) {
            console.error('[AI Translator Background] No active tab found');
            return;
        }

        console.log(
            '[AI Translator Background] Sending command to tab:',
            tabs[0].id
        );

        if (command === 'open-settings') {
            chrome.tabs.create({ url: 'pages/settings/settings.html' });
            return;
        }
        if (command === 'open-flashcards') {
            chrome.tabs.create({ url: 'pages/flashcards/flashcards.html' });
            return;
        }
        if (command === 'open-history') {
            chrome.tabs.create({ url: 'pages/history/history.html' });
            return;
        }

        const actionMap = {
            'translate-selection': 'translateFromShortcut',
            'check-grammar': 'checkGrammarFromShortcut',
        };
        const action = actionMap[command];
        if (!action) return;

        // Try sending message; if content script isn't loaded, inject it first then retry
        chrome.tabs.sendMessage(tabs[0].id, { action }, (response) => {
            if (!chrome.runtime.lastError) return;

            console.warn(
                '[AI Translator Background] Content script not ready, injecting:',
                chrome.runtime.lastError.message
            );

            chrome.scripting.executeScript(
                { target: { tabId: tabs[0].id }, files: ['src/content.js'] },
                () => {
                    if (chrome.runtime.lastError) {
                        console.error(
                            '[AI Translator Background] Cannot inject content script:',
                            chrome.runtime.lastError.message
                        );
                        return;
                    }
                    // Retry after a short delay to let the script initialize
                    setTimeout(() => {
                        chrome.tabs.sendMessage(tabs[0].id, { action });
                    }, 300);
                }
            );
        });
    });
});

// Helper: Check grammar using LanguageTool API (Free)
async function checkGrammarWithLanguageTool(text) {
    try {
        const params = new URLSearchParams();
        params.append('text', text);
        params.append('language', 'auto'); // Auto-detect
        // params.append('enabledOnly', 'false'); // Optional

        const response = await fetchWithTimeout('https://api.languagetool.org/v2/check', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                Accept: 'application/json',
            },
            body: params,
            timeout: 8000,
        });

        if (!response.ok) {
            throw new Error(`LanguageTool API error: ${response.status}`);
        }

        const data = await response.json();

        // Process matches to construct corrected text
        if (!data.matches || data.matches.length === 0) {
            return {
                success: true,
                data: text, // No errors
                source: 'languagetool',
            };
        }

        // Apply corrections (reverse order to keep indices valid)
        let correctedText = text;
        const matches = data.matches.sort((a, b) => b.offset - a.offset);

        for (const match of matches) {
            if (match.replacements && match.replacements.length > 0) {
                const replacement = match.replacements[0].value;
                const prefix = correctedText.substring(0, match.offset);
                const suffix = correctedText.substring(match.offset + match.length);
                correctedText = prefix + replacement + suffix;
            }
        }

        return {
            success: true,
            data: correctedText,
            source: 'languagetool',
        };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// ==========================================
// FLASHCARD INDEXEDDB MANAGEMENT
// ==========================================
const DB_NAME = 'AITranslatorDB';
const DB_VERSION = 3;
const STORE_NAME = 'flashcards';
const HISTORY_STORE = 'history';
const HISTORY_MAX = 200;

// SRS defaults (SM-2)
const SRS_DEFAULTS = {
    easeFactor: 2.5,
    interval: 0,
    repetitions: 0,
    lastReviewedAt: null,
};

// Helper: Open Database
function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onerror = (event) => {
            console.error('Database error:', event.target.error);
            reject('Database error: ' + event.target.error);
        };

        request.onsuccess = (event) => {
            resolve(event.target.result);
        };

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            const tx = event.target.transaction;

            if (!db.objectStoreNames.contains(STORE_NAME)) {
                const objectStore = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                objectStore.createIndex('createdAt', 'createdAt', { unique: false });
            }
            if (!db.objectStoreNames.contains(HISTORY_STORE)) {
                const historyStore = db.createObjectStore(HISTORY_STORE, { keyPath: 'id' });
                historyStore.createIndex('translatedAt', 'translatedAt', { unique: false });
            }

            // v2 -> v3: add SRS fields + nextReviewAt index
            if (event.oldVersion < 3 && db.objectStoreNames.contains(STORE_NAME)) {
                const cardStore = tx.objectStore(STORE_NAME);
                if (!cardStore.indexNames.contains('nextReviewAt')) {
                    cardStore.createIndex('nextReviewAt', 'nextReviewAt', { unique: false });
                }
                cardStore.openCursor().onsuccess = (e) => {
                    const cursor = e.target.result;
                    if (!cursor) return;
                    const card = cursor.value;
                    if (card.nextReviewAt === undefined) {
                        Object.assign(card, SRS_DEFAULTS, {
                            nextReviewAt: card.createdAt || new Date().toISOString(),
                        });
                        cursor.update(card);
                    }
                    cursor.continue();
                };
            }
        };
    });
}

// Add Flashcard
async function addFlashcard(cardData) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);

        const now = new Date().toISOString();
        const newCard = {
            id: crypto.randomUUID(),
            word: cardData.word,
            translation: cardData.translation,
            context: cardData.context || '',
            example: cardData.example || '',
            dictionary: cardData.dictionary || [],
            createdAt: now,
            ...SRS_DEFAULTS,
            nextReviewAt: now,
        };

        const request = store.add(newCard);

        request.onsuccess = () => resolve(newCard);
        request.onerror = (e) => reject('Error saving card: ' + e.target.error);
    });
}

// Get all Flashcards
async function getAllFlashcards() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();

        request.onsuccess = () => resolve(request.result || []);
        request.onerror = (e) => reject('Error getting cards: ' + e.target.error);
    });
}

// Delete Flashcard
async function deleteFlashcard(id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.delete(id);

        request.onsuccess = () => resolve(true);
        request.onerror = (e) => reject('Error deleting card: ' + e.target.error);
    });
}

// Update Flashcard
async function updateFlashcard(id, updatedData) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);

        // Get the existing card first
        const getRequest = store.get(id);

        getRequest.onsuccess = () => {
            const card = getRequest.result;
            if (!card) {
                reject('Card not found');
                return;
            }

            // Merge updated data
            const newCard = {
                ...card,
                ...updatedData,
                updatedAt: new Date().toISOString(),
            };
            const putRequest = store.put(newCard);

            putRequest.onsuccess = () => resolve(newCard);
            putRequest.onerror = (e) =>
                reject('Error updating card: ' + e.target.error);
        };

        getRequest.onerror = (e) => reject('Error getting card: ' + e.target.error);
    });
}

// Fixed-ladder spaced repetition: correct answers advance through
// 1 → 7 → 14 → 30 days; afterwards every review stays at 30 days.
// quality: 0=Again (wrong), 3=Hard, 4=Good, 5=Easy.
const REVIEW_LADDER_DAYS = [1, 7, 14, 30];

function scheduleNext(card, quality) {
    const reps = typeof card.repetitions === 'number' ? card.repetitions : 0;
    const now = Date.now();

    let nextRepetitions, nextIntervalDays, nextReviewMs;

    if (quality < 3) {
        // Lapse: reset progress, retry in 10 minutes.
        nextRepetitions = 0;
        nextIntervalDays = 0;
        nextReviewMs = now + 10 * 60 * 1000;
    } else {
        // Pick the interval for the current step, then advance the step.
        const step = Math.min(reps, REVIEW_LADDER_DAYS.length - 1);
        nextIntervalDays = REVIEW_LADDER_DAYS[step];
        nextRepetitions = reps + 1;
        nextReviewMs = now + nextIntervalDays * 24 * 60 * 60 * 1000;
    }

    return {
        repetitions: nextRepetitions,
        interval: nextIntervalDays,
        lastReviewedAt: new Date(now).toISOString(),
        nextReviewAt: new Date(nextReviewMs).toISOString(),
    };
}

async function getDueFlashcards(limit = 50) {
    const cards = await getAllFlashcards();
    const nowIso = new Date().toISOString();
    return cards
        .filter(c => (c.nextReviewAt || c.createdAt) <= nowIso)
        .sort((a, b) => (a.nextReviewAt || a.createdAt).localeCompare(b.nextReviewAt || b.createdAt))
        .slice(0, limit);
}

async function reviewFlashcard(id, quality) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction([STORE_NAME], 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const getReq = store.get(id);
        getReq.onsuccess = () => {
            const card = getReq.result;
            if (!card) { reject('Card not found'); return; }
            const updates = scheduleNext(card, quality);
            const updated = { ...card, ...updates, updatedAt: new Date().toISOString() };
            const putReq = store.put(updated);
            putReq.onsuccess = () => resolve(updated);
            putReq.onerror = (e) => reject('Error updating card: ' + e.target.error);
        };
        getReq.onerror = (e) => reject('Error reading card: ' + e.target.error);
    });
}

// ==========================================
// HISTORY INDEXEDDB MANAGEMENT
// ==========================================

async function addHistory(entry) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction([HISTORY_STORE], 'readwrite');
        const store = tx.objectStore(HISTORY_STORE);
        const record = {
            id: crypto.randomUUID(),
            originalText: entry.originalText,
            translation: entry.translation,
            targetLang: entry.targetLang || 'vi',
            source: entry.source || 'unknown',
            pageUrl: entry.pageUrl || '',
            translatedAt: new Date().toISOString(),
        };
        const req = store.add(record);
        req.onsuccess = () => {
            resolve(record);
            trimHistory(db);
        };
        req.onerror = (e) => reject('Error saving history: ' + e.target.error);
    });
}

function trimHistory(db) {
    const tx = db.transaction([HISTORY_STORE], 'readwrite');
    const store = tx.objectStore(HISTORY_STORE);
    const countReq = store.count();
    countReq.onsuccess = () => {
        if (countReq.result <= HISTORY_MAX) return;
        const index = store.index('translatedAt');
        const cursorReq = index.openCursor(null, 'next');
        let toDelete = countReq.result - HISTORY_MAX;
        cursorReq.onsuccess = (e) => {
            const cursor = e.target.result;
            if (!cursor || toDelete <= 0) return;
            cursor.delete();
            toDelete--;
            cursor.continue();
        };
    };
}

async function getAllHistory() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction([HISTORY_STORE], 'readonly');
        const store = tx.objectStore(HISTORY_STORE);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = (e) => reject('Error getting history: ' + e.target.error);
    });
}

async function clearHistory() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction([HISTORY_STORE], 'readwrite');
        const store = tx.objectStore(HISTORY_STORE);
        const req = store.clear();
        req.onsuccess = () => resolve(true);
        req.onerror = (e) => reject('Error clearing history: ' + e.target.error);
    });
}

// Bulk-insert imported history entries, preserving their original
// translatedAt and skipping duplicates (same original+translation+time).
async function importHistoryEntries(entries) {
    const db = await openDatabase();

    const existing = await new Promise((resolve, reject) => {
        const tx = db.transaction([HISTORY_STORE], 'readonly');
        const req = tx.objectStore(HISTORY_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = (e) => reject('Error reading history: ' + e.target.error);
    });

    const dedupeKey = (e) =>
        `${(e.originalText || '').trim()}||${(e.translation || '').trim()}||${e.translatedAt || ''}`;
    const seen = new Set(existing.map(dedupeKey));

    let added = 0;
    let skipped = 0;

    await new Promise((resolve, reject) => {
        const tx = db.transaction([HISTORY_STORE], 'readwrite');
        const store = tx.objectStore(HISTORY_STORE);
        tx.oncomplete = () => resolve();
        tx.onerror = (e) => reject('Error importing history: ' + e.target.error);

        for (const entry of entries) {
            const originalText = (entry.originalText || '').toString();
            const translation = (entry.translation || '').toString();
            if (!originalText && !translation) {
                skipped++;
                continue;
            }

            let translatedAt = entry.translatedAt;
            if (!translatedAt || isNaN(new Date(translatedAt).getTime())) {
                translatedAt = new Date().toISOString();
            }

            const record = {
                id: crypto.randomUUID(),
                originalText,
                translation,
                targetLang: entry.targetLang || 'vi',
                source: entry.source || 'unknown',
                pageUrl: entry.pageUrl || '',
                translatedAt,
            };

            const key = dedupeKey(record);
            if (seen.has(key)) {
                skipped++;
                continue;
            }
            seen.add(key);
            store.add(record);
            added++;
        }
    });

    trimHistory(db);
    return { added, skipped };
}

// Handle messages from content scripts and popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'translateSelection') {
        console.log('Text to translate:', request.text);
        sendResponse({ success: true });
    } else if (request.action === 'openSettings') {
        chrome.tabs.create({ url: 'pages/settings/settings.html' });
        sendResponse({ success: true });
    } else if (request.action === 'updateUsageStats') {
        // Forward to settings page if open
        chrome.tabs.query({}, (tabs) => {
            tabs.forEach((tab) => {
                if (tab.url && tab.url.includes('pages/settings/settings.html')) {
                    chrome.tabs
                        .sendMessage(tab.id, { action: 'updateUsageStats' })
                        .catch(() => {});
                }
            });
        });
        sendResponse({ success: true });
    }

    // Flashcard DB Actions
    else if (request.action === 'getFlashcards') {
        (async () => {
            try {
                const cards = await getAllFlashcards();
                // Sort descending by date
                cards.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
                sendResponse({ success: true, data: cards });
            } catch (error) {
                sendResponse({ success: false, error: error.toString() });
            }
        })();
        return true;
    } else if (request.action === 'deleteFlashcard') {
        (async () => {
            try {
                await deleteFlashcard(request.id);
                sendResponse({ success: true });
            } catch (error) {
                sendResponse({ success: false, error: error.toString() });
            }
        })();
        return true;
    } else if (request.action === 'updateFlashcard') {
        (async () => {
            try {
                const updatedCard = await updateFlashcard(request.id, request.data);
                sendResponse({ success: true, data: updatedCard });
            } catch (error) {
                sendResponse({ success: false, error: error.toString() });
            }
        })();
        return true;
    } else if (request.action === 'saveFlashcard') {
        (async () => {
            try {
                const newCard = await addFlashcard(request.data);
                sendResponse({ success: true, data: newCard });
            } catch (error) {
                sendResponse({ success: false, error: error.toString() });
            }
        })();
        return true;
    } else if (request.action === 'getDueCards') {
        (async () => {
            try {
                const cards = await getDueFlashcards(request.limit || 50);
                sendResponse({ success: true, data: cards });
            } catch (error) {
                sendResponse({ success: false, error: error.toString() });
            }
        })();
        return true;
    } else if (request.action === 'reviewCard') {
        (async () => {
            try {
                const card = await reviewFlashcard(request.id, request.quality);
                sendResponse({ success: true, data: card });
            } catch (error) {
                sendResponse({ success: false, error: error.toString() });
            }
        })();
        return true;
    } else if (request.action === 'getHistory') {
        (async () => {
            try {
                const history = await getAllHistory();
                history.sort((a, b) => new Date(b.translatedAt) - new Date(a.translatedAt));
                sendResponse({ success: true, data: history });
            } catch (error) {
                sendResponse({ success: false, error: error.toString() });
            }
        })();
        return true;
    } else if (request.action === 'deleteHistoryEntry') {
        (async () => {
            try {
                const db = await openDatabase();
                await new Promise((resolve, reject) => {
                    const tx = db.transaction([HISTORY_STORE], 'readwrite');
                    const req = tx.objectStore(HISTORY_STORE).delete(request.id);
                    req.onsuccess = () => resolve();
                    req.onerror = (e) => reject(e.target.error);
                });
                sendResponse({ success: true });
            } catch (error) {
                sendResponse({ success: false, error: error.toString() });
            }
        })();
        return true;
    } else if (request.action === 'clearHistory') {
        (async () => {
            try {
                await clearHistory();
                sendResponse({ success: true });
            } catch (error) {
                sendResponse({ success: false, error: error.toString() });
            }
        })();
        return true;
    } else if (request.action === 'importHistory') {
        (async () => {
            try {
                const entries = Array.isArray(request.entries) ? request.entries : [];
                const result = await importHistoryEntries(entries);
                sendResponse({ success: true, ...result });
            } catch (error) {
                sendResponse({ success: false, error: error.toString() });
            }
        })();
        return true;
    }

    // Handle API calls via background script
    else if (request.action === 'callTranslateAPI') {
        (async () => {
            try {
                const targetLang = request.targetLang || 'vi';
                const { translationEngine } = await chrome.storage.local.get('translationEngine');
                const engine = request.forceAI ? 'ai' : (translationEngine || 'auto');
                const cacheKey = `${engine}|${targetLang}|${request.text}`;

                const saveEntry = (result) => {
                    if (!result.success || request.skipHistory) return;
                    const translation = typeof result.data === 'object'
                        ? (result.data.translation || '')
                        : String(result.data || '');
                    addHistory({
                        originalText: request.text,
                        translation,
                        targetLang,
                        source: result.source || 'unknown',
                        pageUrl: sender.tab?.url || '',
                    }).catch(() => {});
                };

                // Cache successful responses so repeats are instant and don't burn quota.
                const finish = (result) => {
                    if (result && result.success) setCachedTranslation(cacheKey, result);
                    sendResponse(result);
                    saveEntry(result);
                };

                const cached = getCachedTranslation(cacheKey);
                if (cached) {
                    sendResponse(cached);
                    saveEntry(cached); // saveEntry already respects skipHistory
                    return;
                }

                if (request.forceAI) {
                    if (!(await hasApiKey())) {
                        sendResponse({ success: false, error: 'Chưa có Gemini API key' });
                        return;
                    }
                    const result = await translateTextWithGemini(
                        request.text,
                        targetLang,
                        request.context
                    );
                    result.source = 'ai';
                    finish(result);
                } else {
                    // User-selected primary translation engine.
                    // 'auto' (default) keeps the smart cascade below.
                    if (engine !== 'auto') {
                        let primary;
                        try {
                            if (engine === 'ai') {
                                if (!(await hasApiKey())) {
                                    primary = { success: false, error: 'Chưa có Gemini API key' };
                                } else {
                                    primary = await translateTextWithGemini(
                                        request.text,
                                        targetLang,
                                        request.context
                                    );
                                    if (primary.success) primary.source = 'ai';
                                }
                            } else if (engine === 'google') {
                                primary = await checkDictionaryWithGoogle(
                                    request.text,
                                    targetLang
                                );
                            } else if (engine === 'mymemory') {
                                primary = await translateWithMyMemory(
                                    request.text,
                                    targetLang
                                );
                            }
                        } catch (engineError) {
                            primary = { success: false, error: engineError.message };
                        }

                        if (primary && primary.success) {
                            finish(primary);
                            return;
                        }
                        console.log(
                            `[AI Translator] Selected engine "${engine}" failed, falling back to auto cascade:`,
                            primary && primary.error
                        );
                        // Fall through to the auto cascade below.
                    }

                    const wordsCount = request.text.trim().split(/\s+/).length;

                    if (wordsCount <= 3) {
                        try {
                            const googleResult = await checkDictionaryWithGoogle(
                                request.text,
                                targetLang
                            );
                            if (googleResult.success) {
                                finish(googleResult);
                                return;
                            }
                        } catch (dictError) {
                            console.log('Google Dictionary failed, moving to AI:', dictError.message);
                        }
                    }

                    try {
                        const mmResult = await translateWithMyMemory(
                            request.text,
                            targetLang
                        );
                        if (mmResult.success) {
                            finish(mmResult);
                            return;
                        }
                    } catch (mmError) {
                        console.log('MyMemory failed, falling back to AI:', mmError.message);
                    }

                    if (!(await hasApiKey())) {
                        sendResponse({
                            success: false,
                            error: 'Dịch vụ dịch thất bại và chưa có Gemini API key để dự phòng.',
                        });
                        return;
                    }
                    const aiResult = await translateTextWithGemini(
                        request.text,
                        targetLang,
                        request.context
                    );
                    aiResult.source = 'ai';
                    finish(aiResult);
                }
            } catch (e) {
                console.error('[AI Translator] callTranslateAPI Error:', e);
                sendResponse({
                    success: false,
                    error: e.message || 'Internal error',
                });
            }
        })();
        return true;
    } else if (request.action === 'callGrammarCheckAPI') {
        (async () => {
            try {
                // If forceAI is true, skip LanguageTool and go straight to Gemini
                if (!request.forceAI) {
                    // Try LanguageTool first
                    const ltResult = await checkGrammarWithLanguageTool(
                        request.text
                    );

                    if (ltResult.success) {
                        sendResponse(ltResult);
                        return;
                    }

                    console.log(
                        'LanguageTool failed, fallback to Gemini:',
                        ltResult.error
                    );
                }

                // Fallback to Gemini or if forceAI is true
                if (!(await hasApiKey())) {
                    sendResponse({
                        success: false,
                        error:
                            (request.forceAI
                                ? 'AI Deep Check'
                                : 'LanguageTool fallback') + ' cần có Gemini API key.',
                    });
                    return;
                }

                const result = await checkGrammarWithGemini(request.text);
                result.source = 'ai';
                sendResponse(result);
            } catch (e) {
                sendResponse({ success: false, error: e.message });
            }
        })();
        return true; // Keep channel open
    } else if (request.action === 'callExtractTextAPI') {
        (async () => {
            try {
                if (!(await hasApiKey())) {
                    sendResponse({ success: false, error: 'Chưa có Gemini API key' });
                    return;
                }

                const result = await extractTextWithGemini(request.imageData);
                sendResponse(result);
            } catch (e) {
                sendResponse({ success: false, error: e.message });
            }
        })();
        return true; // Keep channel open
    }

    return true; // Keep message channel open for async response
});
