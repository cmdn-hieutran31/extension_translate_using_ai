// Thẻ từ page. Card text is always set via textContent (never innerHTML) — card data comes from arbitrary web pages.
document.addEventListener('DOMContentLoaded', () => {
    renderIcons();
    lpInitTheme(document.getElementById('themeToggleBtn'));

    const $ = (id) => document.getElementById(id);
    const grid = $('flashcardGrid');
    const searchInput = $('searchInput');
    const pagination = $('pagination');
    const studyBtn = $('studyBtn');
    const exportBtn = $('exportBtn');
    const importFileInput = $('importFileInput');
    const drawer = $('drawer');
    const scrim = $('drawerScrim');

    const PAGE_SIZE = 12;
    const UNDO_MS = 5000;
    const DAY = 86400000;

    let allCards = [];
    let filteredCards = [];
    let currentPage = 1;
    let dueCount = 0;
    let searchTimer = null;
    let drawerCard = null;
    let drawerReturnFocus = null;
    const pendingDeletes = new Map(); // id → timer (deferred delete so "Hoàn tác" is lossless)

    // ---------- Data ----------
    function loadCards() {
        showState('loading');
        chrome.runtime.sendMessage({ action: 'getFlashcards' }, (response) => {
            if (!response || !response.success) console.error('Failed to load flashcards:', response?.error);
            allCards = (response && response.success && response.data) || [];
            currentPage = 1;
            render();
        });
    }

    const isDue = (c, nowIso) => (c.nextReviewAt || c.createdAt) <= nowIso;

    // Status from FSRS fields: New → Due → Learning/Relearning → "Ôn sau N ngày".
    function cardStatus(c) {
        const now = Date.now();
        if (c.state === 0 || (c.state == null && !c.lastReviewedAt && !c.repetitions)) {
            return { cls: '', label: 'Mới' };
        }
        if (isDue(c, new Date(now).toISOString())) return { cls: 'badge-status--due', label: 'Đến hạn' };
        if (c.state === 1 || c.state === 3) return { cls: 'badge-status--learning', label: 'Đang học' };
        const days = Math.max(1, Math.ceil((Date.parse(c.nextReviewAt) - now) / DAY));
        return { cls: 'badge-status--plain', label: `Ôn sau ${days} ngày`, icon: 'clock' };
    }

    function statusBadge(c) {
        const s = cardStatus(c);
        const el = document.createElement('span');
        el.className = `badge-status ${s.cls}`.trim();
        if (s.icon) el.innerHTML = icon(s.icon, { size: 12 });
        el.append(s.label);
        return el;
    }

    function hostOf(url) {
        try { return new URL(url).hostname; } catch { return ''; }
    }

    const meaningText = (m) => (typeof m === 'string' ? m : m && m.word) || '';

    // Writes `text` into `el`, wrapping occurrences of `word` in <mark> (DOM nodes, no HTML parsing).
    function setHighlighted(el, text, word) {
        el.textContent = '';
        if (!word || text.length <= word.length) { el.textContent = text; return; }
        const re = new RegExp(word.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&'), 'gi');
        let last = 0;
        for (const m of text.matchAll(re)) {
            el.append(text.slice(last, m.index));
            const mark = document.createElement('mark');
            mark.textContent = m[0];
            el.append(mark);
            last = m.index + m[0].length;
        }
        el.append(text.slice(last));
    }

    // ---------- Filtering / page state ----------
    function render() {
        const nowIso = new Date().toISOString();
        dueCount = allCards.filter((c) => isDue(c, nowIso)).length;
        const q = searchInput.value.trim().toLowerCase();
        filteredCards = !q ? allCards : allCards.filter((c) =>
            [c.word, c.translation, c.example, c.context, hostOf(c.context)]
                .some((v) => (v || '').toLowerCase().includes(q)));

        const totalPages = Math.max(1, Math.ceil(filteredCards.length / PAGE_SIZE));
        currentPage = Math.min(Math.max(1, currentPage), totalPages);

        updateToolbar();

        if (!allCards.length) return showState('empty');
        if (!filteredCards.length) return showState('noResults');

        const start = (currentPage - 1) * PAGE_SIZE;
        const items = filteredCards.slice(start, start + PAGE_SIZE);
        grid.replaceChildren(...items.map(buildCard));
        showState('grid');
        renderPagination(start, items.length, totalPages);
    }

    function updateToolbar() {
        const total = allCards.length;
        const text = filteredCards.length !== total ? `${filteredCards.length} / ${total} thẻ` : `${total} thẻ`;
        document.querySelectorAll('[data-count]').forEach((el) => { el.textContent = text; });
        document.querySelectorAll('[data-due-badge]').forEach((el) => {
            el.hidden = dueCount === 0;
            el.textContent = dueCount > 99 ? '99+' : dueCount;
        });

        const empty = total === 0;
        searchInput.disabled = empty;
        exportBtn.disabled = empty;
        studyBtn.disabled = empty;
        // Nothing due → proactive review of every card (study.html?mode=all).
        $('studyLabel').textContent = empty ? 'Học ngay'
            : dueCount > 0 ? `Học ngay · ${dueCount} thẻ đến hạn` : 'Ôn lại tất cả';
    }

    function showState(state) {
        $('loadingState').hidden = state !== 'loading';
        $('emptyState').hidden = state !== 'empty';
        $('noResultsState').hidden = state !== 'noResults';
        grid.hidden = state !== 'grid';
        pagination.hidden = state !== 'grid';
    }

    // 1 … cur-1 cur cur+1 … last
    function pageList(total, cur) {
        const set = new Set([1, total, cur - 1, cur, cur + 1].filter((n) => n >= 1 && n <= total));
        const sorted = [...set].sort((a, b) => a - b);
        const out = [];
        sorted.forEach((n, i) => {
            if (i && n - sorted[i - 1] > 1) out.push('…');
            out.push(n);
        });
        return out;
    }

    function renderPagination(start, count, totalPages) {
        $('pageInfo').textContent = `Hiển thị ${start + 1}–${start + count} trong ${filteredCards.length} thẻ`;
        const wrap = $('pageButtons');
        wrap.replaceChildren();
        const nav = (iconName, label, page, disabled) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'btn btn--ghost btn--sm btn-icon';
            b.setAttribute('aria-label', label);
            b.innerHTML = icon(iconName, { size: 14 });
            b.disabled = disabled;
            b.addEventListener('click', () => goToPage(page));
            return b;
        };
        wrap.append(nav('chevron-left', 'Trang trước', currentPage - 1, currentPage === 1));
        pageList(totalPages, currentPage).forEach((p) => {
            if (p === '…') {
                const s = document.createElement('span');
                s.className = 'fc-page-gap';
                s.textContent = '…';
                return wrap.append(s);
            }
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'fc-page-btn';
            b.textContent = p;
            b.setAttribute('aria-label', `Trang ${p}`);
            if (p === currentPage) b.setAttribute('aria-current', 'page');
            b.addEventListener('click', () => goToPage(p));
            wrap.append(b);
        });
        wrap.append(nav('chevron-right', 'Trang sau', currentPage + 1, currentPage === totalPages));
    }

    function goToPage(p) {
        currentPage = p;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // ---------- Card ----------
    const CARD_ACTIONS = `
        <div class="fc-actions">
            <button class="btn btn--ghost btn--xs btn-icon" type="button" data-act="speak" aria-label="Nghe">${icon('volume-2', { size: 14 })}</button>
            <button class="btn btn--ghost btn--xs btn-icon" type="button" data-act="edit" aria-label="Sửa thẻ">${icon('pencil', { size: 14 })}</button>
            <button class="btn btn--ghost btn--xs btn-icon" type="button" data-act="delete" aria-label="Xoá thẻ">${icon('trash-2', { size: 14 })}</button>
        </div>`;

    function buildCard(card) {
        const el = document.createElement('div');
        el.className = 'fc-card';
        el.dataset.id = card.id;
        el.innerHTML = `
            <div class="fc-inner">
                <div class="fc-face fc-front" tabindex="0" role="group">
                    <div class="fc-top">${CARD_ACTIONS}</div>
                    <button class="fc-word" type="button" title="Xem chi tiết"></button>
                    <div class="fc-example"></div>
                    <div class="fc-example-tr" hidden></div>
                    <div class="fc-hint">${icon('repeat', { size: 11 })}Bấm để lật</div>
                </div>
                <div class="fc-face fc-back" tabindex="0" role="group" inert>
                    <div class="fc-top">${CARD_ACTIONS}</div>
                    <div class="fc-back-body">
                        <span class="fc-pos" hidden></span>
                        <div class="fc-meaning"></div>
                        <div class="fc-back-word"></div>
                    </div>
                    <div class="fc-hint">${icon('repeat', { size: 11 })}Mặt sau · bấm để lật lại</div>
                </div>
            </div>`;

        el.querySelectorAll('.fc-top').forEach((top) => top.prepend(statusBadge(card)));
        el.querySelector('.fc-front').setAttribute('aria-label', `Thẻ ${card.word}. Enter để lật`);
        el.querySelector('.fc-word').textContent = card.word;
        renderExample(el, card);
        const pos = card.dictionary?.[0]?.type;
        if (pos) {
            el.querySelector('.fc-pos').textContent = pos;
            el.querySelector('.fc-pos').hidden = false;
        }
        el.querySelector('.fc-meaning').textContent = card.translation || '';
        el.querySelector('.fc-back-word').textContent = card.word;

        el.addEventListener('click', (e) => {
            const act = e.target.closest('[data-act]')?.dataset.act;
            if (act === 'speak') return speakWord(card.word);
            if (act === 'edit') return openCardDialog(card);
            if (act === 'delete') return deleteCard(card);
            if (e.target.closest('.fc-word')) return openDrawer(card, e.target.closest('.fc-word'));
            if (e.target.closest('button')) return;
            flip(el);
        });
        el.addEventListener('keydown', (e) => {
            if (e.target.classList.contains('fc-face') && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                flip(el);
            }
        });
        return el;
    }

    function renderExample(el, card) {
        const ex = el.querySelector('.fc-example');
        if (card.example) {
            ex.classList.remove('is-empty');
            setHighlighted(ex, card.example, card.word);
        } else {
            ex.classList.add('is-empty');
            ex.textContent = 'Chưa có câu ví dụ';
        }
        const tr = el.querySelector('.fc-example-tr');
        tr.textContent = card.example ? card.exampleTranslation || '' : '';
        tr.hidden = !tr.textContent;
    }

    function flip(el, force) {
        const flipped = el.classList.toggle('is-flipped', force);
        const front = el.querySelector('.fc-front');
        const back = el.querySelector('.fc-back');
        const hadFocus = el.contains(document.activeElement);
        front.inert = flipped; // hidden face: not focusable / clickable
        back.inert = !flipped;
        if (hadFocus) (flipped ? back : front).focus();
    }

    // ---------- Add / edit dialog (word, meaning, example) ----------
    const cardDialog = $('cardDialog');
    const cardWord = $('cardWord');
    const cardTranslation = $('cardTranslation');
    const cardExample = $('cardExample');
    const cardExampleTranslation = $('cardExampleTranslation');
    const genExampleBtn = $('cardGenExample');
    let editingCard = null; // null → adding a new card

    function setGenLabel(text) {
        genExampleBtn.lastElementChild.textContent = text;
    }

    function openCardDialog(card = null) {
        editingCard = card;
        $('cardDialogTitle').textContent = card ? 'Sửa thẻ' : 'Thêm thẻ mới';
        $('cardSubmit').textContent = card ? 'Lưu' : 'Thêm';
        cardWord.value = card?.word || '';
        cardTranslation.value = card?.translation || '';
        cardExample.value = card?.example || '';
        cardExampleTranslation.value = card?.exampleTranslation || '';
        setGenLabel(card?.exampleTranslation ? 'Tạo lại bằng AI' : 'Tạo bằng AI');
        cardDialog.showModal();
        (card ? cardTranslation : cardWord).focus();
    }

    $('addCardBtn').addEventListener('click', () => openCardDialog());

    // Background just wrote an AI example for a freshly saved card (autoGenerateExample).
    chrome.storage.onChanged.addListener((changes, area) => {
        const u = area === 'local' && changes.flashcardExampleUpdate?.newValue;
        const card = u && allCards.find((c) => c.id === u.id);
        if (!card) return;
        card.example = u.example;
        card.exampleTranslation = u.exampleTranslation;
        render();
    });

    // Gemini writes a short, easy sentence for the word in this meaning (+ its translation).
    // Only fills the fields: nothing is saved until the user presses Lưu.
    genExampleBtn.addEventListener('click', () => {
        const word = cardWord.value.trim();
        const translation = cardTranslation.value.trim();
        if (!word || !translation) {
            lpToast('Nhập từ và nghĩa trước', { type: 'info', desc: 'AI cần biết nghĩa để viết câu ví dụ đúng.' });
            return;
        }
        genExampleBtn.disabled = true;
        genExampleBtn.classList.add('loading');
        setGenLabel('Đang tạo…');
        // The current example (often the sentence from the web page) helps pick the right sense.
        const context = editingCard?.example || cardExample.value.trim();
        chrome.runtime.sendMessage({ action: 'generateExample', word, translation, context }, (response) => {
            genExampleBtn.disabled = false;
            genExampleBtn.classList.remove('loading');
            if (response?.success) {
                cardExample.value = response.data.example;
                cardExampleTranslation.value = response.data.exampleTranslation;
                setGenLabel('Tạo lại bằng AI');
                return;
            }
            setGenLabel('Tạo bằng AI');
            if (response?.error === 'NO_API_KEY') {
                lpToast('Cần Gemini API key', {
                    type: 'error',
                    desc: 'Thêm key trong Cài đặt để tạo ví dụ bằng AI.',
                    action: { label: 'Mở Cài đặt', onClick: () => chrome.tabs.create({ url: 'pages/settings/settings.html' }) },
                });
            } else {
                lpToast('Không tạo được câu ví dụ', { type: 'error', desc: response?.error || '' });
            }
        });
    });
    $('cardCancel').addEventListener('click', () => cardDialog.close());
    $('cardForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const data = {
            word: cardWord.value.trim(),
            translation: cardTranslation.value.trim(),
            example: cardExample.value.trim(),
            exampleTranslation: cardExampleTranslation.value.trim(),
        };
        if (!data.example) data.exampleTranslation = '';
        if (!data.word || !data.translation) return;
        const card = editingCard;
        const msg = card
            ? { action: 'updateFlashcard', id: card.id, data }
            : { action: 'saveFlashcard', data: { ...data, context: 'manual', dictionary: [] } };
        chrome.runtime.sendMessage(msg, (response) => {
            if (!response || !response.success) {
                lpToast('Không lưu được thẻ', { type: 'error', desc: response?.error || '' });
                return;
            }
            cardDialog.close();
            if (card) {
                Object.assign(card, data);
                lpToast('Đã lưu thẻ');
            } else if (response.duplicate) {
                lpToast('Từ này đã có trong thẻ từ', { desc: data.word });
            } else {
                allCards.unshift(response.data);
                lpToast('Đã thêm thẻ', { desc: data.word });
            }
            render();
        });
    });

    // ---------- Delete with undo (no native confirm) ----------
    function commitDelete(id, card, index) {
        pendingDeletes.delete(id);
        chrome.runtime.sendMessage({ action: 'deleteFlashcard', id }, (response) => {
            if (response && response.success) return;
            allCards.splice(Math.min(index, allCards.length), 0, card);
            render();
            lpToast('Không xoá được thẻ', { type: 'error', desc: response?.error || '' });
        });
    }

    function deleteCard(card) {
        const index = allCards.indexOf(card);
        if (index < 0) return;
        if (drawerCard === card) closeDrawer();
        allCards.splice(index, 1);
        render();
        const timer = setTimeout(() => commitDelete(card.id, card, index), UNDO_MS);
        pendingDeletes.set(card.id, { timer, card, index });
        lpToast(`Đã xoá “${card.word}”`, {
            type: 'info',
            duration: UNDO_MS,
            action: {
                label: 'Hoàn tác',
                onClick: () => {
                    clearTimeout(timer);
                    pendingDeletes.delete(card.id);
                    allCards.splice(Math.min(index, allCards.length), 0, card);
                    render();
                },
            },
        });
    }

    // Closing the tab inside the undo window still deletes.
    window.addEventListener('pagehide', () => {
        pendingDeletes.forEach(({ timer }, id) => {
            clearTimeout(timer);
            chrome.runtime.sendMessage({ action: 'deleteFlashcard', id });
        });
        pendingDeletes.clear();
    });

    // ---------- TTS ----------
    function speakWord(text) {
        // Same script detection as study.js's detectSpeechLang.
        const lang = /[가-힣]/.test(text) ? 'ko-KR'
            : /[぀-ヿ]/.test(text) ? 'ja-JP'
            : /[一-鿿]/.test(text) ? 'zh-CN'
            : /[ăđơưĩũẠ-ỹ]/i.test(text) ? 'vi-VN'
            : 'en-US';
        TTS.speak(text, { lang });
    }

    // ---------- Detail drawer ----------
    const fmtDate = (iso, withYear) => {
        const d = new Date(iso);
        if (isNaN(d)) return '';
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        return withYear ? `${dd}/${mm}/${d.getFullYear()}` : `${dd}/${mm}`;
    };

    function node(tag, cls, text) {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        if (text != null) el.textContent = text;
        return el;
    }

    function section(label, ...children) {
        const s = node('section', 'fc-d-section');
        s.append(node('div', 'label-caps', label), ...children);
        return s;
    }

    function openDrawer(card, returnFocus) {
        drawerCard = card;
        drawerReturnFocus = returnFocus || document.activeElement;
        const body = $('drawerBody');
        body.replaceChildren();

        // Word + speak + status
        const head = node('div', 'fc-d-head');
        const wordRow = node('div', 'fc-d-word-row');
        const word = node('h2', 'fc-d-word', card.word);
        word.id = 'drawerWord';
        const speak = node('button', 'btn btn--secondary btn--sm btn-icon');
        speak.type = 'button';
        speak.setAttribute('aria-label', 'Nghe');
        speak.innerHTML = icon('volume-2', { size: 14 });
        speak.addEventListener('click', () => speakWord(card.word));
        wordRow.append(word, speak);
        const badges = node('div', 'fc-d-badges');
        badges.append(statusBadge(card));
        head.append(wordRow, badges);
        body.append(head);

        // Meaning: translation, then dictionary groups (type → meanings)
        const meaning = node('div', 'fc-d-list');
        const dictWords = (card.dictionary || []).flatMap((g) => (g.meanings || []).map(meaningText));
        // Skip the headline when the dictionary already lists it (Google dict: translation = first meaning).
        if (card.translation && !dictWords.includes(card.translation)) {
            meaning.append(node('div', 'fc-d-translation', card.translation));
        }
        const related = new Set();
        (card.dictionary || []).forEach((group) => {
            const meanings = (group.meanings || []).map(meaningText).filter(Boolean);
            (group.meanings || []).forEach((m) => (m?.related || []).forEach((r) => r && related.add(r)));
            if (!meanings.length) return;
            const row = node('div', 'fc-d-row');
            if (group.type) row.append(node('span', 'fc-pos', group.type));
            row.append(node('span', 'fc-d-meanings', meanings.join('; ')));
            meaning.append(row);
        });
        body.append(section('Nghĩa', meaning));

        // Example
        const ex = node('div', card.example ? 'fc-d-example' : 'fc-d-example is-empty');
        if (card.example) setHighlighted(ex, card.example, card.word);
        else ex.textContent = 'Chưa có câu ví dụ — bấm biểu tượng bút để thêm hoặc tạo bằng AI.';
        const exWrap = node('div');
        exWrap.append(ex);
        if (card.example && card.exampleTranslation) exWrap.append(node('div', 'fc-d-example-tr', card.exampleTranslation));
        body.append(section('Ví dụ', exWrap));

        // Related words from the dictionary
        if (related.size) {
            const chips = node('div', 'fc-d-chips');
            [...related].slice(0, 12).forEach((r) => chips.append(node('span', 'fc-chip', r)));
            body.append(section('Từ đồng nghĩa', chips));
        }

        // Schedule
        const stats = node('div', 'fc-d-stats');
        const stat = (label, value) => {
            const s = node('div', 'fc-d-stat');
            s.append(node('div', 'fc-d-stat-label', label), node('div', 'fc-d-stat-value', value));
            stats.append(s);
        };
        stat('Nhớ liên tiếp', `${card.repetitions || 0} lần`);
        stat('Khoảng cách', `${card.interval || 0} ngày`);
        stat('Lần tới', fmtDate(card.nextReviewAt || card.createdAt) || '—');
        body.append(section('Lịch ôn', stats));

        // Source
        const host = hostOf(card.context);
        const saved = fmtDate(card.createdAt, true);
        const sourceText = [host ? `Lưu từ ${host}` : card.context ? `Lưu từ ${card.context}` : 'Đã lưu', saved].filter(Boolean).join(' · ');
        const src = node('div', 'fc-d-source');
        src.innerHTML = icon('globe', { size: 13 });
        src.append(node('span', '', sourceText));
        if (host) src.title = card.context;
        body.append(src);

        scrim.hidden = false;
        drawer.hidden = false;
        requestAnimationFrame(() => {
            scrim.classList.add('is-open');
            drawer.classList.add('is-open');
        });
        document.body.style.overflow = 'hidden';
        $('drawerClose').focus();
    }

    function closeDrawer() {
        if (!drawerCard) return;
        drawerCard = null;
        scrim.classList.remove('is-open');
        drawer.classList.remove('is-open');
        document.body.style.overflow = '';
        setTimeout(() => {
            if (drawerCard) return; // reopened meanwhile
            scrim.hidden = true;
            drawer.hidden = true;
        }, 260);
        if (drawerReturnFocus && document.contains(drawerReturnFocus)) drawerReturnFocus.focus();
    }

    $('drawerClose').addEventListener('click', closeDrawer);
    scrim.addEventListener('click', closeDrawer);
    $('drawerDelete').addEventListener('click', () => drawerCard && deleteCard(drawerCard));
    $('drawerEdit').addEventListener('click', () => {
        const card = drawerCard;
        if (!card) return;
        closeDrawer();
        openCardDialog(card);
    });
    // Keep Tab focus inside the drawer.
    drawer.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab') return;
        const items = [...drawer.querySelectorAll('button:not([disabled])')];
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (drawerCard) return closeDrawer();
            if (!$('moreMenu').hidden) return toggleMenu(false);
        }
        // "/" focuses search (outside text fields).
        if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !drawerCard
            && !e.target.closest('input, textarea, [contenteditable="true"]')) {
            e.preventDefault();
            searchInput.focus();
        }
    });

    // ---------- Toolbar ----------
    searchInput.addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => { currentPage = 1; render(); }, 200);
    });
    $('clearSearchBtn').addEventListener('click', () => {
        searchInput.value = '';
        currentPage = 1;
        render();
        searchInput.focus();
    });

    studyBtn.addEventListener('click', () => {
        const url = dueCount > 0 ? 'pages/flashcards/study.html' : 'pages/flashcards/study.html?mode=all';
        chrome.tabs.create({ url: chrome.runtime.getURL(url) });
    });

    // Mobile "…" menu (Nhập / Xuất)
    const moreBtn = $('moreBtn');
    const moreMenu = $('moreMenu');
    function toggleMenu(open = moreMenu.hidden) {
        moreMenu.hidden = !open;
        moreBtn.setAttribute('aria-expanded', String(open));
        moreMenu.querySelector('[data-act="export"]').disabled = !allCards.length;
        if (open) moreMenu.querySelector('button:not([disabled])')?.focus();
    }
    moreBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(); });
    moreMenu.addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        toggleMenu(false);
        if (act === 'import') importFileInput.click();
        if (act === 'export') exportCards();
    });
    document.addEventListener('click', (e) => {
        if (!moreMenu.hidden && !e.target.closest('.fc-more')) toggleMenu(false);
    });

    // ---------- Export / Import (JSON backup) ----------
    function exportCards() {
        chrome.runtime.sendMessage({ action: 'getFlashcards' }, (response) => {
            const cards = response && response.success ? response.data || [] : [];
            if (!cards.length) return lpToast('Không có thẻ để xuất', { type: 'error' });
            const stamp = new Date().toISOString().slice(0, 10);
            const blob = new Blob([JSON.stringify(cards, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `flashcards-${stamp}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            lpToast(`Đã xuất ${cards.length} thẻ`);
        });
    }
    exportBtn.addEventListener('click', exportCards);

    ['importBtn', 'emptyImportBtn'].forEach((id) => $(id).addEventListener('click', () => importFileInput.click()));

    $('formatBtn').addEventListener('click', () => {
        lpToast('Định dạng file nhập', {
            type: 'info',
            duration: 8000,
            desc: 'Mảng JSON các thẻ: [{"word": "resilient", "translation": "kiên cường", "example": "…"}]. File “Xuất JSON” dùng đúng định dạng này.',
        });
    });

    importFileInput.addEventListener('change', () => {
        const file = importFileInput.files && importFileInput.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
            let cards;
            try {
                let text = String(reader.result || '');
                if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // strip BOM
                const data = JSON.parse(text);
                cards = Array.isArray(data) ? data : Array.isArray(data && data.cards) ? data.cards : null;
                if (!cards) throw new Error('JSON phải là một mảng thẻ');
            } catch (err) {
                lpToast('File không hợp lệ', { type: 'error', desc: err.message });
                importFileInput.value = '';
                return;
            }

            // Validation, coercion and dedupe happen in the background worker.
            chrome.runtime.sendMessage({ action: 'importFlashcards', cards }, (response) => {
                importFileInput.value = '';
                if (!response || !response.success) {
                    lpToast('Nhập thất bại', { type: 'error', desc: response ? response.error : 'Lỗi không xác định' });
                    return;
                }
                const { added, skipped } = response;
                lpToast(`Đã nhập ${added} thẻ`, {
                    type: added > 0 ? 'success' : 'error',
                    desc: skipped > 0 ? `Bỏ qua ${skipped} thẻ trùng hoặc không hợp lệ` : '',
                });
                if (added > 0) loadCards();
            });
        };
        reader.onerror = () => {
            lpToast('Không đọc được file', { type: 'error' });
            importFileInput.value = '';
        };
        reader.readAsText(file);
    });

    loadCards();
});
