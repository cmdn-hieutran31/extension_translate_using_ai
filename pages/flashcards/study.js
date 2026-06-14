document.addEventListener('DOMContentLoaded', () => {
    renderIcons();

    const loadingState = document.getElementById('loadingState');
    const emptyState = document.getElementById('emptyState');
    const doneState = document.getElementById('doneState');
    const exerciseStage = document.getElementById('exerciseStage');
    const typeBadge = document.getElementById('typeBadge');

    const panels = {
        choice: document.getElementById('panelChoice'),
        reverse: document.getElementById('panelReverse'),
        type: document.getElementById('panelType'),
        fill: document.getElementById('panelFill'),
        listen: document.getElementById('panelListen'),
        scramble: document.getElementById('panelScramble'),
        dictation: document.getElementById('panelDictation'),
        match: document.getElementById('panelMatch'),
    };

    const choiceWord = document.getElementById('choiceWord');
    const choiceGrid = document.getElementById('choiceGrid');
    const choiceSpeak = document.getElementById('choiceSpeak');

    const reversePrompt = document.getElementById('reversePrompt');
    const reverseGrid = document.getElementById('reverseGrid');

    const typeWord = document.getElementById('typeWord');
    const typeInput = document.getElementById('typeInput');
    const typeSubmit = document.getElementById('typeSubmit');
    const typeSpeak = document.getElementById('typeSpeak');

    const fillSentence = document.getElementById('fillSentence');
    const fillHint = document.getElementById('fillHint');
    const fillInput = document.getElementById('fillInput');
    const fillSubmit = document.getElementById('fillSubmit');

    const listenPlay = document.getElementById('listenPlay');
    const listenGrid = document.getElementById('listenGrid');

    const scrambleTiles = document.getElementById('scrambleTiles');
    const scrambleHint = document.getElementById('scrambleHint');
    const scrambleInput = document.getElementById('scrambleInput');
    const scrambleSubmit = document.getElementById('scrambleSubmit');

    const dictationPlay = document.getElementById('dictationPlay');
    const dictationInput = document.getElementById('dictationInput');
    const dictationSubmit = document.getElementById('dictationSubmit');

    const matchWords = document.getElementById('matchWords');
    const matchTranslations = document.getElementById('matchTranslations');

    const feedback = document.getElementById('feedback');
    const feedbackIcon = document.getElementById('feedbackIcon');
    const feedbackTitle = document.getElementById('feedbackTitle');
    const feedbackDetail = document.getElementById('feedbackDetail');
    const continueBtn = document.getElementById('continueBtn');
    const skipBtn = document.getElementById('skipBtn');

    const progressText = document.getElementById('progressText');
    const progressFill = document.getElementById('progressFill');
    const closeBtn = document.getElementById('closeBtn');
    const backToGridBtn = document.getElementById('backToGridBtn');
    const doneBackBtn = document.getElementById('doneBackBtn');
    const masteredText = document.getElementById('masteredText');
    const mistakesText = document.getElementById('mistakesText');
    const accuracyText = document.getElementById('accuracyText');
    const reviewLog = document.getElementById('reviewLog');

    const TYPE_LABELS = {
        choice: 'Trắc nghiệm',
        reverse: 'Trắc nghiệm ngược',
        type: 'Gõ bản dịch',
        fill: 'Điền từ',
        listen: 'Nghe',
        scramble: 'Xếp chữ',
        dictation: 'Chính tả',
        match: 'Ghép cặp',
    };

    // Types whose expected answer is the source word (vs the translation).
    const WORD_ANSWER_TYPES = new Set(['reverse', 'fill', 'listen', 'scramble', 'dictation']);

    let allCards = [];
    let queue = [];
    let total = 0;
    let mastered = new Set();        // card.id that have eventually been answered correctly
    let everWrong = new Set();       // card.id that have been answered wrong at least once
    let mistakes = 0;                // total wrong attempts (can exceed total when lapses repeat)
    let sessionLog = [];             // [{ card, type, userAnswer, correctAnswer, isCorrect }]
    let currentCard = null;
    let currentType = null;
    let answered = false;
    let busy = false;

    // Match-exercise state (a single round reviews several cards at once).
    let matchMode = false;
    let matchCards = [];
    let matchSelectedWordBtn = null;
    let matchWrong = null;
    let matchRemaining = 0;

    // 'all' mode (from the "Ôn lại tất cả" button or ?mode=all) studies every
    // card regardless of its review schedule.
    let includeAll = new URLSearchParams(location.search).get('mode') === 'all';

    init();

    function init() {
        chrome.runtime.sendMessage({ action: 'getFlashcards' }, (response) => {
            allCards = (response && response.success) ? (response.data || []) : [];
            startSession(includeAll);
        });
    }

    function startSession(all) {
        includeAll = all;
        const nowIso = new Date().toISOString();
        const pool = all
            ? allCards.slice()
            : allCards.filter(c => (c.nextReviewAt || c.createdAt) <= nowIso);
        queue = pool.sort(() => Math.random() - 0.5);
        total = queue.length;

        // Reset per-session state so repeated sessions start clean.
        mastered = new Set();
        everWrong = new Set();
        mistakes = 0;
        sessionLog = [];

        if (total === 0) { show('empty'); return; }
        nextExercise();
    }

    function show(state) {
        loadingState.hidden = state !== 'loading';
        emptyState.hidden = state !== 'empty';
        doneState.hidden = state !== 'done';
        exerciseStage.hidden = state !== 'exercise';
    }

    function showPanel(name) {
        Object.entries(panels).forEach(([k, el]) => { el.hidden = k !== name; });
    }

    function pickType(card) {
        const options = ['choice', 'reverse', 'type', 'listen', 'dictation'];
        const ex = (card.example || '').toLowerCase();
        const w = (card.word || '').toLowerCase();
        if (w && ex.includes(w)) options.push('fill');
        if ((card.word || '').trim().length >= 2) options.push('scramble');
        // Match consumes several cards at once — only when enough remain queued.
        if (queue.length >= 2) options.push('match');
        return options[Math.floor(Math.random() * options.length)];
    }

    function nextExercise() {
        currentCard = queue.shift();
        if (!currentCard) {
            renderDone();
            return;
        }
        currentType = pickType(currentCard);
        answered = false;
        busy = false;
        matchMode = false;

        feedback.hidden = true;
        feedback.classList.remove('correct', 'wrong');
        skipBtn.hidden = false;

        typeBadge.textContent = TYPE_LABELS[currentType];

        if (currentType === 'choice') renderChoice();
        else if (currentType === 'reverse') renderReverse();
        else if (currentType === 'type') renderType();
        else if (currentType === 'fill') renderFill();
        else if (currentType === 'listen') renderListen();
        else if (currentType === 'scramble') renderScramble();
        else if (currentType === 'dictation') renderDictation();
        else if (currentType === 'match') renderMatch();

        // renderMatch may fall back to another type and update the badge itself.
        updateProgress();
        show('exercise');
    }

    function updateProgress() {
        const done = mastered.size;
        progressText.textContent = `${done} / ${total}`;
        progressFill.style.width = total === 0 ? '0%' : `${(done / total) * 100}%`;
    }

    function renderDone() {
        masteredText.textContent = `${mastered.size} / ${total}`;
        mistakesText.textContent = String(mistakes);
        const firstTry = total - everWrong.size;
        accuracyText.textContent = total === 0 ? '0%' : `${Math.round((firstTry / total) * 100)}%`;
        renderReviewLog();
        show('done');
    }

    function renderReviewLog() {
        reviewLog.innerHTML = '';
        if (sessionLog.length === 0) return;
        const frag = document.createDocumentFragment();
        sessionLog.forEach(entry => {
            const row = document.createElement('div');
            row.className = `lp-study-review-row ${entry.isCorrect ? 'correct' : 'wrong'}`;
            const userPart = (!entry.isCorrect && entry.userAnswer)
                ? `<span class="user-ans">${escapeHtml(entry.userAnswer)}</span>`
                : '';
            const word = entry.card.word || '';
            const trans = entry.card.translation || '';
            row.innerHTML = `
                <div class="lp-study-review-icon"><span data-icon="${entry.isCorrect ? 'check-circle' : 'x-circle'}" data-icon-size="18"></span></div>
                <div class="lp-study-review-body">
                    <div class="lp-study-review-word">${escapeHtml(word)} → ${escapeHtml(trans)}</div>
                    <div class="lp-study-review-answer">${userPart}</div>
                </div>
                <div class="lp-study-review-type">${TYPE_LABELS[entry.type] || ''}</div>
            `;
            frag.appendChild(row);
        });
        reviewLog.appendChild(frag);
        renderIcons(reviewLog);
    }

    // ---------- Multiple Choice ----------
    function renderChoice() {
        showPanel('choice');
        choiceWord.textContent = currentCard.word;
        const distractors = pickDistractors(currentCard, 'translation', 3);
        const options = shuffle([currentCard.translation, ...distractors]);
        renderChoiceButtons(choiceGrid, options, currentCard.translation);
    }

    // ---------- Type Translation ----------
    function renderType() {
        showPanel('type');
        typeWord.textContent = currentCard.word;
        typeInput.value = '';
        typeInput.disabled = false;
        typeInput.classList.remove('correct', 'wrong');
        typeSubmit.disabled = false;
        setTimeout(() => typeInput.focus(), 50);
    }

    // ---------- Fill in Blank ----------
    function renderFill() {
        showPanel('fill');
        const example = currentCard.example || '';
        const word = currentCard.word || '';
        // Replace first occurrence case-insensitively with a styled blank
        const regex = new RegExp(escapeRegex(word), 'i');
        const masked = example.replace(regex, '<span class="blank">_____</span>');
        fillSentence.innerHTML = `"${masked}"`;
        fillHint.innerHTML = `Nghĩa: <b>${escapeHtml(currentCard.translation || '')}</b>`;
        fillInput.value = '';
        fillInput.disabled = false;
        fillInput.classList.remove('correct', 'wrong');
        fillSubmit.disabled = false;
        setTimeout(() => fillInput.focus(), 50);
    }

    // ---------- Listening ----------
    function renderListen() {
        showPanel('listen');
        const distractors = pickDistractors(currentCard, 'word', 3);
        const options = shuffle([currentCard.word, ...distractors]);
        renderChoiceButtons(listenGrid, options, currentCard.word);
        // Auto play after a tick
        setTimeout(() => speak(currentCard.word), 200);
    }

    // ---------- Reverse Multiple Choice (translation → word) ----------
    function renderReverse() {
        showPanel('reverse');
        reversePrompt.textContent = currentCard.translation || '—';
        const distractors = pickDistractors(currentCard, 'word', 3);
        const options = shuffle([currentCard.word, ...distractors]);
        renderChoiceButtons(reverseGrid, options, currentCard.word);
    }

    // ---------- Scramble (rearrange letters) ----------
    function renderScramble() {
        showPanel('scramble');
        const word = currentCard.word || '';
        scrambleTiles.innerHTML = '';
        scrambleLetters(word).forEach((ch) => {
            const tile = document.createElement('span');
            tile.className = 'lp-study-tile';
            tile.textContent = ch;
            scrambleTiles.appendChild(tile);
        });
        scrambleHint.innerHTML = `Nghĩa: <b>${escapeHtml(currentCard.translation || '')}</b>`;
        scrambleInput.value = '';
        scrambleInput.disabled = false;
        scrambleInput.classList.remove('correct', 'wrong');
        scrambleSubmit.disabled = false;
        setTimeout(() => scrambleInput.focus(), 50);
    }

    function scrambleLetters(word) {
        const chars = word.split('');
        if (chars.length < 2) return chars;
        let out = chars;
        for (let i = 0; i < 12 && out.join('') === word; i++) {
            out = shuffle(chars);
        }
        return out;
    }

    // ---------- Dictation (listen, then type the word) ----------
    function renderDictation() {
        showPanel('dictation');
        dictationInput.value = '';
        dictationInput.disabled = false;
        dictationInput.classList.remove('correct', 'wrong');
        dictationSubmit.disabled = false;
        setTimeout(() => {
            dictationInput.focus();
            speak(currentCard.word);
        }, 150);
    }

    // ---------- Match (pair words with translations) ----------
    function renderMatch() {
        // currentCard is already shifted; gather up to 3 more distinct cards.
        matchCards = [currentCard];
        const usedWords = new Set([normalize(currentCard.word)]);
        const usedTrans = new Set([normalize(currentCard.translation)]);
        while (matchCards.length < 4 && queue.length > 0) {
            const idx = queue.findIndex(
                (c) =>
                    c.word &&
                    c.translation &&
                    !usedWords.has(normalize(c.word)) &&
                    !usedTrans.has(normalize(c.translation))
            );
            if (idx === -1) break;
            const c = queue.splice(idx, 1)[0];
            usedWords.add(normalize(c.word));
            usedTrans.add(normalize(c.translation));
            matchCards.push(c);
        }

        // Not enough distinct cards to make a meaningful round → fall back.
        if (matchCards.length < 2) {
            currentType = 'choice';
            typeBadge.textContent = TYPE_LABELS.choice;
            renderChoice();
            return;
        }

        showPanel('match');
        matchMode = true;
        matchWrong = new Set();
        matchRemaining = matchCards.length;
        matchSelectedWordBtn = null;

        const words = shuffle(matchCards.map((c) => ({ id: c.id, text: c.word })));
        const trans = shuffle(matchCards.map((c) => ({ id: c.id, text: c.translation })));

        matchWords.innerHTML = '';
        matchTranslations.innerHTML = '';
        words.forEach((w) => matchWords.appendChild(buildMatchBtn(w, 'word')));
        trans.forEach((t) => matchTranslations.appendChild(buildMatchBtn(t, 'trans')));
    }

    function buildMatchBtn(item, side) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lp-study-match-btn';
        btn.dataset.id = item.id;
        btn.dataset.side = side;
        btn.textContent = item.text;
        btn.addEventListener('click', () => onMatchClick(btn));
        return btn;
    }

    function onMatchClick(btn) {
        if (!matchMode || btn.disabled || btn.classList.contains('matched')) return;

        if (btn.dataset.side === 'word') {
            if (matchSelectedWordBtn) matchSelectedWordBtn.classList.remove('selected');
            if (matchSelectedWordBtn === btn) {
                matchSelectedWordBtn = null;
                return;
            }
            matchSelectedWordBtn = btn;
            btn.classList.add('selected');
            return;
        }

        // Translation side — requires a selected word first.
        if (!matchSelectedWordBtn) {
            flashMatchWrong(btn);
            return;
        }

        const wordBtn = matchSelectedWordBtn;
        matchSelectedWordBtn = null;
        wordBtn.classList.remove('selected');

        if (wordBtn.dataset.id === btn.dataset.id) {
            wordBtn.classList.add('matched');
            btn.classList.add('matched');
            wordBtn.disabled = true;
            btn.disabled = true;
            matchRemaining--;
            if (matchRemaining <= 0) onMatchDone(false);
        } else {
            // Penalise only the word the user committed to placing.
            matchWrong.add(wordBtn.dataset.id);
            flashMatchWrong(btn);
            flashMatchWrong(wordBtn);
        }
    }

    function flashMatchWrong(btn) {
        btn.classList.add('wrong');
        setTimeout(() => btn.classList.remove('wrong'), 500);
    }

    function onMatchDone(skipped) {
        matchMode = false;
        answered = true;
        skipBtn.hidden = true;

        if (skipped) {
            matchCards.forEach((c) => matchWrong.add(c.id));
            // Reveal & lock everything.
            [...matchWords.children, ...matchTranslations.children].forEach((b) => {
                b.disabled = true;
                if (!b.classList.contains('matched')) b.classList.add('wrong');
            });
        }

        let correctCount = 0;
        matchCards.forEach((card) => {
            const ok = !matchWrong.has(card.id);
            if (ok) {
                mastered.add(card.id);
                correctCount++;
            } else {
                everWrong.add(card.id);
                mistakes++;
            }
            sessionLog.push({
                card,
                type: 'match',
                userAnswer: '',
                correctAnswer: card.translation || '',
                isCorrect: ok,
            });
            commitReview(ok ? 4 : 0, card);
        });

        updateProgress();

        const allOk = correctCount === matchCards.length;
        feedback.classList.add(allOk ? 'correct' : 'wrong');
        setIcon(feedbackIcon, allOk ? 'check-circle' : 'x-circle', { size: 38 });
        feedbackTitle.textContent = allOk ? 'Tuyệt vời!' : 'Hoàn thành';
        feedbackDetail.innerHTML = `Ghép đúng <b>${correctCount}/${matchCards.length}</b> cặp`;
        feedback.hidden = false;
        continueBtn.focus();
    }

    function renderChoiceButtons(container, options, correctValue) {
        container.innerHTML = '';
        options.forEach((opt, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'lp-study-choice';
            btn.innerHTML = `<span class="lp-study-choice-key">${idx + 1}</span><span>${escapeHtml(opt)}</span>`;
            btn.dataset.value = opt;
            btn.addEventListener('click', () => onChoicePicked(container, btn, opt, correctValue));
            container.appendChild(btn);
        });
    }

    function onChoicePicked(container, btn, value, correctValue) {
        if (answered) return;
        answered = true;
        const isCorrect = value === correctValue;
        btn.classList.add(isCorrect ? 'correct' : 'wrong');
        // Reveal the right answer too if user was wrong
        if (!isCorrect) {
            container.querySelectorAll('.lp-study-choice').forEach(b => {
                if (b.dataset.value === correctValue) b.classList.add('correct');
            });
        }
        container.querySelectorAll('.lp-study-choice').forEach(b => b.disabled = true);
        finalize(isCorrect, value);
    }

    // Text-input exercises (type / fill / scramble / dictation)
    const TEXT_INPUTS = {
        type: () => ({ input: typeInput, submit: typeSubmit, expected: currentCard.translation }),
        fill: () => ({ input: fillInput, submit: fillSubmit, expected: currentCard.word }),
        scramble: () => ({ input: scrambleInput, submit: scrambleSubmit, expected: currentCard.word }),
        dictation: () => ({ input: dictationInput, submit: dictationSubmit, expected: currentCard.word }),
    };

    typeSubmit.addEventListener('click', () => submitText('type'));
    fillSubmit.addEventListener('click', () => submitText('fill'));
    scrambleSubmit.addEventListener('click', () => submitText('scramble'));
    dictationSubmit.addEventListener('click', () => submitText('dictation'));
    typeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitText('type'); } });
    fillInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitText('fill'); } });
    scrambleInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitText('scramble'); } });
    dictationInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitText('dictation'); } });

    function submitText(kind) {
        if (answered) return;
        const { input, submit, expected } = TEXT_INPUTS[kind]();
        const user = input.value.trim();
        if (!user) return;
        answered = true;
        const isCorrect = fuzzyMatch(user, expected);
        input.classList.add(isCorrect ? 'correct' : 'wrong');
        input.disabled = true;
        submit.disabled = true;
        finalize(isCorrect, user);
    }

    function finalize(isCorrect, userAnswer) {
        skipBtn.hidden = true;
        const correctAnswer = WORD_ANSWER_TYPES.has(currentType) ? currentCard.word : currentCard.translation;
        const extra = WORD_ANSWER_TYPES.has(currentType)
            ? `<br>Nghĩa: <b>${escapeHtml(currentCard.translation || '')}</b>`
            : (currentCard.example ? `<br><i>"${escapeHtml(currentCard.example)}"</i>` : '');
        feedback.classList.add(isCorrect ? 'correct' : 'wrong');
        setIcon(feedbackIcon, isCorrect ? 'check-circle' : 'x-circle', { size: 38 });
        feedbackTitle.textContent = isCorrect ? 'Chính xác!' : 'Chưa đúng';
        if (isCorrect) {
            feedbackDetail.innerHTML = `<b>${escapeHtml(correctAnswer)}</b>${extra}`;
        } else {
            const userPart = userAnswer ? `<span class="user-ans">${escapeHtml(userAnswer)}</span>` : '';
            feedbackDetail.innerHTML = `${userPart}<b>${escapeHtml(correctAnswer)}</b>${extra}`;
        }
        feedback.hidden = false;
        continueBtn.focus();

        sessionLog.push({
            card: currentCard,
            type: currentType,
            userAnswer: userAnswer || '',
            correctAnswer,
            isCorrect,
        });

        if (isCorrect) {
            mastered.add(currentCard.id);
        } else {
            everWrong.add(currentCard.id);
            mistakes++;
        }
        updateProgress();
        commitReview(isCorrect ? 4 : 0);
    }

    function commitReview(quality, card = currentCard) {
        chrome.runtime.sendMessage({ action: 'reviewCard', id: card.id, quality }, () => {});
        // If wrong, re-queue at end of session
        if (quality < 3) queue.push(card);
    }

    function gridFor(type) {
        if (type === 'choice') return choiceGrid;
        if (type === 'reverse') return reverseGrid;
        if (type === 'listen') return listenGrid;
        return null;
    }

    continueBtn.addEventListener('click', nextExercise);
    skipBtn.addEventListener('click', () => {
        if (matchMode) { onMatchDone(true); return; }
        if (answered) return;
        answered = true;
        // Mark visually as wrong on whichever input is active
        const grid = gridFor(currentType);
        if (grid) {
            const expected = currentType === 'choice' ? currentCard.translation : currentCard.word;
            grid.querySelectorAll('.lp-study-choice').forEach(b => {
                if (b.dataset.value === expected) b.classList.add('correct');
                b.disabled = true;
            });
        } else if (currentType === 'type') {
            typeInput.disabled = true;
            typeSubmit.disabled = true;
        } else if (currentType === 'fill') {
            fillInput.disabled = true;
            fillSubmit.disabled = true;
        } else if (currentType === 'scramble') {
            scrambleInput.disabled = true;
            scrambleSubmit.disabled = true;
        } else if (currentType === 'dictation') {
            dictationInput.disabled = true;
            dictationSubmit.disabled = true;
        }
        finalize(false, '');
    });

    // Global keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        if (e.repeat) return;
        if (e.key === 'Escape') {
            history.back();
            return;
        }
        if (!answered && gridFor(currentType)) {
            if (e.key >= '1' && e.key <= '4') {
                const btn = gridFor(currentType).querySelectorAll('.lp-study-choice')[Number(e.key) - 1];
                if (btn) btn.click();
            }
        }
        if (answered && (e.key === 'Enter' || e.key === ' ')) {
            const focusEl = document.activeElement;
            const isTextInput = focusEl && (focusEl.tagName === 'INPUT' || focusEl.tagName === 'TEXTAREA');
            if (!isTextInput || focusEl === continueBtn) {
                e.preventDefault();
                nextExercise();
            }
        }
    });

    // Audio
    function speak(text) {
        if (!window.speechSynthesis || !text) return;
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-US';
        window.speechSynthesis.speak(u);
    }
    choiceSpeak.addEventListener('click', (e) => { e.stopPropagation(); speak(currentCard?.word); });
    typeSpeak.addEventListener('click', (e) => { e.stopPropagation(); speak(currentCard?.word); });
    listenPlay.addEventListener('click', () => speak(currentCard?.word));
    dictationPlay.addEventListener('click', () => speak(currentCard?.word));

    // Helpers
    function pickDistractors(card, field, count) {
        const pool = allCards.filter(c => c.id !== card.id && c[field] && c[field] !== card[field]);
        // Deduplicate by field value
        const seen = new Set([normalize(card[field] || '')]);
        const unique = [];
        for (const c of pool) {
            const key = normalize(c[field]);
            if (seen.has(key)) continue;
            seen.add(key);
            unique.push(c[field]);
        }
        const shuffled = shuffle(unique);
        const result = shuffled.slice(0, count);
        // Pad with synthetic alternatives if we don't have enough cards yet
        const fallbacks = field === 'translation'
            ? ['—', '(không có)', '(khác)']
            : ['unknown', 'other', 'none'];
        let i = 0;
        while (result.length < count) {
            const fb = fallbacks[i % fallbacks.length] + (i >= fallbacks.length ? ' ' + (i + 1) : '');
            if (!result.includes(fb) && fb !== card[field]) result.push(fb);
            i++;
        }
        return result;
    }

    function fuzzyMatch(a, b) {
        return normalize(a) === normalize(b);
    }

    function normalize(s) {
        return String(s || '')
            .toLowerCase()
            .trim()
            .replace(/[\s ]+/g, ' ')
            .replace(/[.,;:!?"'`’“”()\[\]{}]/g, '');
    }

    function shuffle(arr) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function escapeRegex(str) {
        return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    closeBtn.addEventListener('click', () => {
        chrome.tabs.create({ url: chrome.runtime.getURL('pages/flashcards/flashcards.html') });
        window.close();
    });
    [backToGridBtn, doneBackBtn].forEach(btn => btn?.addEventListener('click', () => {
        chrome.tabs.create({ url: chrome.runtime.getURL('pages/flashcards/flashcards.html') });
        window.close();
    }));

    // "Ôn lại tất cả" — restart a session with every card, ignoring the schedule.
    const studyAllEmptyBtn = document.getElementById('studyAllEmptyBtn');
    const studyAllDoneBtn = document.getElementById('studyAllDoneBtn');
    [studyAllEmptyBtn, studyAllDoneBtn].forEach(btn => btn?.addEventListener('click', () => {
        if (allCards.length === 0) { show('empty'); return; }
        startSession(true);
    }));

    // ========== Theme ==========
    const themeToggleBtn = document.getElementById('themeToggleBtn');
    const themeIcon = document.getElementById('themeIcon');
    function applyTheme(theme) {
        if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
        else document.documentElement.removeAttribute('data-theme');
        setIcon(themeIcon, theme === 'dark' ? 'sun' : 'moon', { size: 16 });
    }
    chrome.storage.local.get(['globalTheme'], (data) => {
        applyTheme(data.globalTheme || 'light');
    });
    themeToggleBtn.addEventListener('click', () => {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        const newTheme = isDark ? 'light' : 'dark';
        chrome.storage.local.set({ globalTheme: newTheme });
        applyTheme(newTheme);
    });
    chrome.storage.onChanged.addListener((changes) => {
        if (changes.globalTheme) applyTheme(changes.globalTheme.newValue);
    });
});
