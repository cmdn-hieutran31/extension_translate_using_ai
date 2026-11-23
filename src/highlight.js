// Content script: marks words already saved as flashcards on the page you're reading.
// Uses the CSS Custom Highlight API (CSS.highlights + ::highlight), so the host page's DOM is never
// modified: no wrapper <span>s, no layout shift, nothing for React/Vue pages to fight over.
(() => {
    if (!globalThis.CSS?.highlights || globalThis.__lingoSavedHighlight) return; // unsupported / injected twice
    globalThis.__lingoSavedHighlight = true;

    const NAME = 'lingo-saved';
    const SETTING = 'savedWordHighlightEnabled';
    const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'CODE', 'PRE', 'TEMPLATE']);
    const CJK = /[぀-ヿ㐀-鿿가-힯]/; // scripts written without spaces

    const highlight = new Highlight();
    CSS.highlights.set(NAME, highlight);
    // ::highlight() must be styled in the page's own document; the shadow-root sheet doesn't reach page text.
    // Only color/background/text-decoration are allowed in ::highlight.
    const style = document.createElement('style');
    style.textContent = `::highlight(${NAME}) {
        background-color: rgba(250, 204, 21, 0.3);
        text-decoration: underline dotted rgba(202, 138, 4, 0.95);
        text-decoration-thickness: 2px;
    }`;
    (document.head || document.documentElement).appendChild(style);

    let enabled = true;
    let matcher = null;
    let generation = 0; // bumps on every refresh so an older, still-running scan stops
    let scanned = new WeakSet(); // text nodes already matched — rescanning would stack duplicate ranges

    const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // One case-insensitive regex for all saved words, longest first ("look up" before "look").
    // Whole-word boundaries, except for CJK words (no spaces between words in those scripts).
    function buildMatcher(words) {
        const uniq = [...new Set(words.map((w) => String(w).trim().toLowerCase()).filter((w) => w.length >= 2))];
        if (!uniq.length) return null;
        const alts = uniq
            .sort((a, b) => b.length - a.length)
            .map((w) => {
                const body = escapeRegex(w).replace(/\s+/g, '\\s+');
                return CJK.test(w) ? body : `(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`;
            });
        return new RegExp(alts.join('|'), 'giu');
    }

    const yieldToMain = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((r) => setTimeout(r, 0)));

    // Walk text nodes under root and add a Range per match. Time-sliced so big pages stay responsive.
    async function scan(root, gen) {
        if (!matcher || !root?.isConnected) return;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                const p = node.parentElement;
                if (scanned.has(node) || !p || SKIP_TAGS.has(p.tagName) || p.isContentEditable) return NodeFilter.FILTER_REJECT;
                return node.data.trim().length >= 2 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
            },
        });
        let budget = performance.now();
        let node;
        while ((node = walker.nextNode())) {
            if (gen !== generation) return;
            scanned.add(node);
            for (const m of node.data.matchAll(matcher)) {
                const range = new Range();
                range.setStart(node, m.index);
                range.setEnd(node, m.index + m[0].length);
                highlight.add(range);
            }
            if (performance.now() - budget > 8) {
                await yieldToMain();
                budget = performance.now();
            }
        }
    }

    async function refresh() {
        const gen = ++generation;
        highlight.clear();
        scanned = new WeakSet();
        if (!enabled) return;
        let res = null;
        try {
            res = await chrome.runtime.sendMessage({ action: 'getSavedWords' });
        } catch {
            return; // extension reloaded: this orphaned script can't reach the background anymore
        }
        if (gen !== generation) return;
        matcher = res?.success ? buildMatcher(res.data || []) : null;
        scan(document.body, gen);
    }

    // New content (SPAs, infinite feeds): scan only what was added, and drop ranges of removed nodes.
    let pending = new Set();
    let debounce = null;
    new MutationObserver((mutations) => {
        if (!enabled || !matcher) return;
        for (const m of mutations) m.addedNodes.forEach((n) => pending.add(n));
        clearTimeout(debounce);
        debounce = setTimeout(() => {
            const nodes = pending;
            pending = new Set();
            for (const r of highlight) if (!r.startContainer.isConnected) highlight.delete(r);
            const gen = generation;
            nodes.forEach((n) => {
                if (n.nodeType === Node.ELEMENT_NODE) scan(n, gen);
                else if (n.nodeType === Node.TEXT_NODE && n.parentNode) scan(n.parentNode, gen);
            });
        }, 500);
    }).observe(document.body, { childList: true, subtree: true });

    // Re-highlight when cards change anywhere (background bumps flashcardsChangedAt) or the toggle flips.
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        if (SETTING in changes) enabled = changes[SETTING].newValue !== false;
        if (SETTING in changes || 'flashcardsChangedAt' in changes) refresh();
    });

    chrome.storage.local.get(SETTING, (data) => {
        enabled = data?.[SETTING] !== false; // default on
        refresh();
    });
})();
