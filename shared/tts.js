// Shared text-to-speech for the content script and extension pages: TTS.speak / stop / isSpeaking.
//
// Uses the extension API chrome.tts, not window.speechSynthesis. Web Speech utterances are queued behind
// whatever Chrome considers "currently speaking" browser-wide (any tab, any origin); a stuck one elsewhere
// left ours pending forever (measured in the user's Chrome: speak → no `start` at all, and cancel() can't
// clear another origin's utterance). chrome.tts.speak({ enqueue: false }) flushes the whole queue and
// speaks immediately. Content scripts have no chrome.tts, so they relay through the background worker.
(() => {
    const tts = globalThis.chrome?.tts; // extension pages / service worker only
    let token = 0; // id of the latest speak() call; older calls report themselves as interrupted
    let speaking = false;
    let voicesPromise = null;

    // Prefer a local voice for the language: starts instantly, no network.
    async function pickVoice(lang) {
        voicesPromise ??= new Promise((resolve) => tts.getVoices((v) => resolve(v || [])));
        const voices = await voicesPromise;
        const norm = (l) => String(l || '').replace('_', '-').toLowerCase();
        const want = lang.toLowerCase();
        let pool = voices.filter((v) => norm(v.lang) === want);
        if (!pool.length) pool = voices.filter((v) => norm(v.lang).split('-')[0] === want.split('-')[0]);
        return (pool.find((v) => !v.remote) || pool[0])?.voiceName;
    }

    // Resolves undefined on success, or { error: 'interrupted' | 'canceled' | message }.
    async function speakNow(text, lang, rate, onstart) {
        if (!tts) {
            onstart(); // the relay has no start event: show "playing" right away
            try {
                const res = await chrome.runtime.sendMessage({ action: 'ttsSpeak', text, lang, rate });
                return res?.success ? undefined : { error: res?.error || 'error' };
            } catch (e) {
                return { error: e.message };
            }
        }
        const voiceName = await pickVoice(lang);
        return new Promise((resolve) => {
            const opts = {
                lang,
                rate,
                enqueue: false,
                onEvent: (e) => {
                    if (e.type === 'start') onstart();
                    else if (e.type === 'end') resolve();
                    else if (e.type === 'interrupted') resolve({ error: 'interrupted' });
                    else if (e.type === 'cancelled') resolve({ error: 'canceled' });
                    else if (e.type === 'error') resolve({ error: e.errorMessage || 'error' });
                },
            };
            if (voiceName) opts.voiceName = voiceName;
            tts.speak(text, opts, () => {
                if (chrome.runtime.lastError) resolve({ error: chrome.runtime.lastError.message });
            });
        });
    }

    // onend(err) fires once when speech finishes, fails or is stopped; err is undefined on success.
    async function speak(text, { lang = 'en-US', rate = 1, onstart, onend } = {}) {
        if (!text) return onend?.({ error: 'empty' });
        const id = ++token;
        speaking = true;
        const err = await speakNow(text, lang, rate, () => id === token && onstart?.());
        if (id !== token) return onend?.(err || { error: 'interrupted' }); // replaced or stopped meanwhile
        speaking = false;
        onend?.(err);
    }

    function stop() {
        const wasSpeaking = speaking;
        token++;
        speaking = false;
        if (tts) tts.stop();
        // Content script calls stop() on every popup close; only bother the background when something plays.
        else if (wasSpeaking) chrome.runtime.sendMessage({ action: 'ttsStop' }).catch(() => {});
    }

    // True for errors caused by a stop/replace, which shouldn't be shown to the user.
    const isInterruption = (err) => err?.error === 'interrupted' || err?.error === 'canceled';

    globalThis.TTS = { speak, stop, isSpeaking: () => speaking, isInterruption };
})();
