// On-device Chrome built-in AI (Translator, LanguageDetector, LanguageModel / Gemini Nano).
// Window contexts only (not service workers) — background reaches it via the offscreen document.
// Every function returns null when the API/model isn't ready, so callers fall back to cloud engines.
const LocalAI = (() => {
    const has = (name) => name in self;
    // Prompt API (Gemini Nano) only supports these languages.
    const PROMPT_LANGS = ['en', 'ja', 'es', 'de', 'fr'];
    const GRAMMAR_SCHEMA = {
        type: 'object',
        properties: { corrected: { type: 'string' } },
        required: ['corrected'],
    };
    const GRAMMAR_PROMPT =
        'You are a grammar checker. Fix only real grammar mistakes (agreement, tense, articles, sentence structure). ' +
        'Keep capitalization, punctuation, wording and meaning unless grammatically wrong. ' +
        'Return the full corrected text in "corrected" (unchanged if there are no errors).';

    const translators = new Map();
    let detector = null;
    const grammarSessions = new Map();

    const lmOptions = (lang) => ({
        expectedInputs: [{ type: 'text', languages: [lang] }],
        expectedOutputs: [{ type: 'text', languages: [lang] }],
    });

    // allowDownload: only from a user gesture (settings page) — create() may start a download.
    async function getDetector(allowDownload = false) {
        if (detector) return detector;
        if (!has('LanguageDetector')) return null;
        const status = await LanguageDetector.availability();
        if (status !== 'available' && !(allowDownload && status !== 'unavailable')) return null;
        detector = await LanguageDetector.create();
        return detector;
    }

    async function detect(text) {
        const d = await getDetector();
        if (!d) return null;
        const [top] = await d.detect(text);
        // Short text is unreliable — let cloud engines auto-detect instead.
        return top && top.confidence >= 0.6 && top.detectedLanguage !== 'und' ? top.detectedLanguage : null;
    }

    async function getTranslator(sourceLanguage, targetLanguage, allowDownload = false) {
        const key = `${sourceLanguage}>${targetLanguage}`;
        if (translators.has(key)) return translators.get(key);
        if (!has('Translator')) return null;
        const status = await Translator.availability({ sourceLanguage, targetLanguage });
        if (status !== 'available' && !(allowDownload && status !== 'unavailable')) return null;
        const t = await Translator.create({ sourceLanguage, targetLanguage });
        translators.set(key, t);
        return t;
    }

    async function translate(text, targetLang) {
        const source = await detect(text);
        if (!source || source === targetLang) return null;
        const t = await getTranslator(source, targetLang);
        if (!t) return null;
        const translation = await t.translate(text);
        return translation ? { translation, detectedLanguage: source } : null;
    }

    async function getGrammarSession(lang, allowDownload = false) {
        if (grammarSessions.has(lang)) return grammarSessions.get(lang);
        if (!has('LanguageModel')) return null;
        const status = await LanguageModel.availability(lmOptions(lang));
        if (status !== 'available' && !(allowDownload && status !== 'unavailable')) return null;
        const session = await LanguageModel.create({
            ...lmOptions(lang),
            initialPrompts: [{ role: 'system', content: GRAMMAR_PROMPT }],
        });
        grammarSessions.set(lang, session);
        return session;
    }

    async function checkGrammar(text) {
        const lang = await detect(text);
        if (!PROMPT_LANGS.includes(lang)) return null;
        const base = await getGrammarSession(lang);
        if (!base) return null;
        // Clone so each check starts from the system prompt, not previous texts.
        const session = await base.clone();
        try {
            const out = JSON.parse(await session.prompt(text, { responseConstraint: GRAMMAR_SCHEMA }));
            return typeof out.corrected === 'string' && out.corrected.trim() ? out.corrected : null;
        } finally {
            session.destroy();
        }
    }

    // For the settings page: what's supported / ready for the user's target language.
    async function status(targetLang) {
        const safe = (p) => p.catch(() => 'unavailable');
        return {
            detector: has('LanguageDetector') ? await safe(LanguageDetector.availability()) : 'unsupported',
            translator: has('Translator')
                ? await safe(Translator.availability({ sourceLanguage: 'en', targetLanguage: targetLang }))
                : 'unsupported',
            grammar: has('LanguageModel') ? await safe(LanguageModel.availability(lmOptions('en'))) : 'unsupported',
        };
    }

    // Must run inside a user gesture. Downloads detector, en→target translator and Gemini Nano (en).
    async function download(targetLang) {
        const results = {};
        const attempt = async (name, fn) => {
            try {
                results[name] = (await fn()) ? 'available' : 'unavailable';
            } catch (e) {
                results[name] = `error: ${e.message}`;
            }
        };
        await attempt('detector', () => getDetector(true));
        if (targetLang !== 'en') await attempt('translator', () => getTranslator('en', targetLang, true));
        await attempt('grammar', () => getGrammarSession('en', true));
        return results;
    }

    return { translate, checkGrammar, status, download };
})();
