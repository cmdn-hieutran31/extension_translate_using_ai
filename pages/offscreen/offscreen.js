// Bridge: background → LocalAI. Only answers messages addressed to it.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.target !== 'offscreen') return;
    const run =
        msg.action === 'localTranslate'
            ? LocalAI.translate(msg.text, msg.targetLang)
            : msg.action === 'localGrammar'
              ? LocalAI.checkGrammar(msg.text)
              : Promise.resolve(null);
    run.then(
        (data) => sendResponse({ success: data != null, data }),
        (e) => sendResponse({ success: false, error: e.message })
    );
    return true;
});
