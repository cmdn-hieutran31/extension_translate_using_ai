document.addEventListener('DOMContentLoaded', () => {
    renderIcons();

    const loadingState = document.getElementById('loadingState');
    const emptyState = document.getElementById('emptyState');
    const doneState = document.getElementById('doneState');
    const exerciseStage = document.getElementById('exerciseStage');
    const typeBadge = document.getElementById('typeBadge');
    const typeHint = document.getElementById('typeHint');
    const keyHints = document.getElementById('keyHints');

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
    const fillPattern = document.getElementById('fillPattern');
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
    const matchCount = document.getElementById('matchCount');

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
    const correctText = document.getElementById('correctText');
    const doneSub = document.getElementById('doneSub');
    const missedBlock = document.getElementById('missedBlock');
    const mistakesText = document.getElementById('mistakesText');
    const accuracyText = document.getElementById('accuracyText');
    const reviewLog = document.getElementById('reviewLog');
    const studyAllEmptyBtn = document.getElementById('studyAllEmptyBtn');
    const studyAllDoneBtn = document.getElementById('studyAllDoneBtn');

    const TYPE_LABELS = {
        choice: 'Chọn nghĩa đúng',
        reverse: 'Chọn từ đúng',
        type: 'Gõ nghĩa',
        fill: 'Điền vào chỗ trống',
        listen: 'Nghe rồi chọn từ',
        scramble: 'Xếp chữ cái thành từ',
        dictation: 'Nghe rồi chép chính tả',
        match: 'Nối từ với nghĩa',
    };
    const TYPE_HINTS = {
        choice: 'Phím 1–4 · Space nghe',
        reverse: 'Phím 1–4',
        type: 'Enter để kiểm tra',
        fill: 'Enter để kiểm tra',
        listen: 'Space phát lại · 1–4 chọn',
        scramble: 'Gõ phím hoặc bấm chữ · Enter kiểm tra',
        dictation: 'Space phát lại · Enter kiểm tra',
        match: '1–4 cột trái · A–D cột phải',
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
    let sessionStart = Date.now();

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
        sessionStart = Date.now();

        if (total === 0) { renderEmpty(); return; }
        nextExercise();
    }

    function show(state) {
        loadingState.hidden = state !== 'loading';
        emptyState.hidden = state !== 'empty';
        doneState.hidden = state !== 'done';
        exerciseStage.hidden = state !== 'exercise';
        keyHints.hidden = state !== 'exercise';
    }

    function setTypeLabel(type) {
        typeBadge.textContent = TYPE_LABELS[type];
        typeHint.textContent = TYPE_HINTS[type];
    }

    function fmtNext(d) {
        const pad = (n) => String(n).padStart(2, '0');
        const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
        return d.toDateString() === new Date().toDateString()
            ? `hôm nay lúc ${time}`
            : `${pad(d.getDate())}/${pad(d.getMonth() + 1)} lúc ${time}`;
    }

    // "Không có thẻ đến hạn" — offer the proactive review of every card ("Ôn trước").
    function renderEmpty() {
        const n = allCards.length;
        const nowIso = new Date().toISOString();
        const next = allCards.map(c => c.nextReviewAt).filter(t => t && t > nowIso).sort()[0];
        document.getElementById('emptyTitle').textContent = n ? 'Không có thẻ đến hạn' : 'Chưa có thẻ nào';
        document.getElementById('emptyDesc').textContent = !n
            ? 'Lưu từ khi dịch để bắt đầu học.'
            : 'Bạn đã ôn xong hôm nay.' + (next
                ? ` Lần ôn tiếp theo: ${fmtNext(new Date(next))}.`
                : '');
        studyAllEmptyBtn.hidden = n === 0;
        studyAllEmptyBtn.textContent = `Ôn trước ${n} thẻ`;
        show('empty');
    }

    function showPanel(name) {
        Object.entries(panels).forEach(([k, el]) => { el.hidden = k !== name; });
    }

    function pickType(card) {
        const options = ['type'];
        if (canChoose(card, 'translation')) options.push('choice');
        if (canChoose(card, 'word')) options.push('reverse', 'listen');
        const ex = (card.example || '').toLowerCase();
        const w = (card.word || '').toLowerCase().trim();
        const words = w ? w.split(/\s+/).length : 0;
        if (w && ex.includes(w)) options.push('fill');
        // Spelling exercises only make sense for a word or short phrase, not a whole sentence.
        if (words && words <= 3) options.push('dictation');
        if (w.length >= 2 && w.length <= 20) options.push('scramble');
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

        setTypeLabel(currentType);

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
        const firstTry = total - everWrong.size;
        correctText.textContent = String(firstTry);
        mistakesText.textContent = String(everWrong.size);
        accuracyText.textContent = total === 0 ? '0%' : `${Math.round((firstTry / total) * 100)}%`;
        const secs = Math.round((Date.now() - sessionStart) / 1000);
        const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
        doneSub.textContent = `${total} thẻ · ${mistakes} lần sai · thời gian ${time}`;
        renderReviewLog();
        show('done');
    }

    // Missed words (unique cards answered wrong at least once), each with a speak button.
    function renderReviewLog() {
        reviewLog.innerHTML = '';
        const seen = new Set();
        const missed = sessionLog.filter(e => !e.isCorrect && !seen.has(e.card.id) && seen.add(e.card.id));
        missedBlock.hidden = missed.length === 0;
        missed.forEach(({ card }) => {
            const row = document.createElement('div');
            row.className = 'st-missed-row';
            row.innerHTML = `<span class="st-missed-word"></span><span class="st-missed-trans"></span>
                <button class="btn btn--ghost btn--xs btn-icon" type="button" title="Nghe" aria-label="Nghe phát âm">${icon('volume-2', { size: 14 })}</button>`;
            row.children[0].textContent = card.word || '';
            row.children[1].textContent = card.translation || '';
            row.querySelector('button').addEventListener('click', () => speak(card.word));
            reviewLog.appendChild(row);
        });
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
        const masked = example.split(regex).map(escapeHtml).join('<span class="blank">_____</span>');
        fillSentence.innerHTML = masked;
        // The first blank becomes the inline answer input.
        const blank = fillSentence.querySelector('.blank');
        if (blank) blank.replaceWith(fillInput); else fillSentence.appendChild(fillInput);
        fillInput.style.width = `${Math.max(word.length, 4) + 3}ch`;
        fillHint.innerHTML = `Nghĩa: <b>${escapeHtml(currentCard.translation || '')}</b>`;
        fillPattern.textContent = word.length > 2
            ? word[0] + ' ' + '_ '.repeat(word.length - 2) + word[word.length - 1]
            : '';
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
        const word = currentCard.word; // capture: the session may end before the timer fires
        setTimeout(() => speak(word), 200);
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
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = 'st-tile';
            tile.textContent = ch;
            tile.setAttribute('aria-label', `Chữ ${ch}`);
            tile.addEventListener('click', () => {
                if (answered || tile.classList.contains('used')) return;
                scrambleInput.value += ch;
                syncTiles();
                scrambleInput.focus();
            });
            scrambleTiles.appendChild(tile);
        });
        scrambleHint.textContent = currentCard.translation || '—';
        scrambleInput.value = '';
        scrambleInput.disabled = false;
        scrambleInput.classList.remove('correct', 'wrong');
        scrambleSubmit.disabled = false;
        setTimeout(() => scrambleInput.focus(), 50);
    }

    // Grey out tiles whose letters are already typed in the input.
    function syncTiles() {
        const left = scrambleInput.value.toLowerCase().split('');
        scrambleTiles.querySelectorAll('.st-tile').forEach((t) => {
            const i = left.indexOf(t.textContent.toLowerCase());
            t.classList.toggle('used', i !== -1);
            if (i !== -1) left.splice(i, 1);
        });
    }
    scrambleInput.addEventListener('input', syncTiles);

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
        const word = currentCard.word;
        setTimeout(() => {
            dictationInput.focus();
            speak(word);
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
            currentType = canChoose(currentCard, 'translation') ? 'choice' : 'type';
            setTypeLabel(currentType);
            if (currentType === 'choice') renderChoice();
            else renderType();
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
        words.forEach((w, i) => matchWords.appendChild(buildMatchBtn(w, 'word', String(i + 1))));
        trans.forEach((t, i) => matchTranslations.appendChild(buildMatchBtn(t, 'trans', 'ABCD'[i])));
        updateMatchCount();
    }

    function updateMatchCount() {
        matchCount.textContent = `Đã nối ${matchCards.length - matchRemaining} / ${matchCards.length}`;
    }

    function buildMatchBtn(item, side, key) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'st-match-btn';
        btn.dataset.id = item.id;
        btn.dataset.side = side;
        btn.innerHTML = `<span class="kbd">${key}</span><span class="st-option-text"></span><span class="st-mark st-mark--ok">${icon('check', { size: 16 })}</span>`;
        btn.querySelector('.st-option-text').textContent = item.text;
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
            updateMatchCount();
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
        setIcon(feedbackIcon, allOk ? 'circle-check' : 'circle-x', { size: 20 });
        feedbackTitle.textContent = allOk ? 'Chính xác!' : 'Chưa đúng hết';
        feedbackDetail.innerHTML = `Ghép đúng <b>${correctCount}/${matchCards.length}</b> cặp`;
        feedback.hidden = false;
        continueBtn.focus();
    }

    function renderChoiceButtons(container, options, correctValue) {
        container.innerHTML = '';
        options.forEach((opt, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'st-option';
            btn.innerHTML = `<span class="kbd">${idx + 1}</span><span class="st-option-text">${escapeHtml(opt)}</span>`
                + `<span class="st-mark st-mark--ok">${icon('check', { size: 16 })}</span><span class="st-mark st-mark--bad">${icon('x', { size: 16 })}</span>`;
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
            container.querySelectorAll('.st-option').forEach(b => {
                if (b.dataset.value === correctValue) b.classList.add('correct');
            });
        }
        container.querySelectorAll('.st-option').forEach(b => b.disabled = true);
        finalize(isCorrect, value);
    }

    // Text-input exercises (type / fill / scramble / dictation)
    const TEXT_INPUTS = {
        type: () => ({ input: typeInput, submit: typeSubmit, expected: currentCard.translation, lenient: true }),
        fill: () => ({ input: fillInput, submit: fillSubmit, expected: currentCard.word }),
        scramble: () => ({ input: scrambleInput, submit: scrambleSubmit, expected: currentCard.word }),
        dictation: () => ({ input: dictationInput, submit: dictationSubmit, expected: currentCard.word }),
    };

    typeSubmit.addEventListener('click', () => submitText('type'));
    fillSubmit.addEventListener('click', () => submitText('fill'));
    scrambleSubmit.addEventListener('click', () => submitText('scramble'));
    dictationSubmit.addEventListener('click', () => submitText('dictation'));
    typeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submitText('type'); } });
    fillInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submitText('fill'); } });
    scrambleInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submitText('scramble'); } });
    dictationInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submitText('dictation'); } });

    function submitText(kind) {
        if (answered) return;
        const { input, submit, expected, lenient } = TEXT_INPUTS[kind]();
        const user = input.value.trim();
        if (!user) return;
        answered = true;
        const isCorrect = lenient ? meaningMatch(user, currentCard) : fuzzyMatch(user, expected);
        input.classList.add(isCorrect ? 'correct' : 'wrong');
        input.disabled = true;
        submit.disabled = true;
        finalize(isCorrect, user);
    }

    function finalize(isCorrect, userAnswer) {
        skipBtn.hidden = true;
        const correctAnswer = WORD_ANSWER_TYPES.has(currentType) ? currentCard.word : currentCard.translation;
        const pair = `${escapeHtml(currentCard.word)} — ${escapeHtml(currentCard.translation)}`;
        feedback.classList.add(isCorrect ? 'correct' : 'wrong');
        setIcon(feedbackIcon, isCorrect ? 'circle-check' : 'circle-x', { size: 20 });
        feedbackTitle.textContent = isCorrect ? 'Chính xác!' : 'Chưa đúng';
        if (isCorrect) {
            feedbackDetail.innerHTML = pair;
        } else {
            const userPart = userAnswer ? `<s>${escapeHtml(userAnswer)}</s> · ` : '';
            const meaning = WORD_ANSWER_TYPES.has(currentType) ? ` — ${escapeHtml(currentCard.translation)}` : '';
            feedbackDetail.innerHTML = `${userPart}Đáp án đúng: <b>${escapeHtml(correctAnswer)}</b>${meaning}`;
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
            grid.querySelectorAll('.st-option').forEach(b => {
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

    // Global keyboard shortcuts: 1–4 choose (left column in match), A–D right column,
    // Space play audio, Enter continue, Esc exit.
    document.addEventListener('keydown', (e) => {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
        // Esc exits, except while typing an answer (IME/Telex users hit Esc to cancel composition).
        if (e.key === 'Escape') {
            const el = document.activeElement;
            if (!(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'))) exitStudy();
            return;
        }
        if (exerciseStage.hidden) return;
        const focusEl = document.activeElement;
        const isTextInput = focusEl && (focusEl.tagName === 'INPUT' || focusEl.tagName === 'TEXTAREA') && !focusEl.disabled;
        if (isTextInput) return; // typed answers own their keys (Enter is handled + stopped on the input)

        if (e.key === ' ') {
            e.preventDefault(); // don't activate the focused button
            if (['choice', 'listen', 'dictation', 'type'].includes(currentType)) speak(currentCard?.word);
            return;
        }
        if (answered && e.key === 'Enter') {
            e.preventDefault();
            nextExercise();
            return;
        }
        if (!answered && gridFor(currentType) && e.key >= '1' && e.key <= '4') {
            const btn = gridFor(currentType).querySelectorAll('.st-option')[Number(e.key) - 1];
            if (btn) btn.click();
        }
        if (matchMode) {
            const k = e.key.toUpperCase();
            const btn = (k >= '1' && k <= '4') ? matchWords.children[Number(k) - 1]
                : ('ABCD'.includes(k) && k.length === 1) ? matchTranslations.children['ABCD'.indexOf(k)]
                : null;
            if (btn) btn.click();
        }
    });

    // Audio
    function speak(text, slow = false) {
        TTS.speak(text, { lang: detectSpeechLang(text), rate: slow ? 0.6 : 1 });
    }

    // Script-based language guess (same ranges as content.js TTS fallback).
    function detectSpeechLang(text) {
        if (/[가-힣]/.test(text)) return 'ko-KR';
        if (/[぀-ヿ]/.test(text)) return 'ja-JP';
        if (/[一-鿿]/.test(text)) return 'zh-CN';
        // Vietnamese-only letters (skip à/é/â/ã… which French/Portuguese share).
        if (/[ăđơưĩũ\u1ea0-\u1ef9]/i.test(text)) return 'vi-VN';
        return 'en-US';
    }
    choiceSpeak.addEventListener('click', (e) => { e.stopPropagation(); speak(currentCard?.word); });
    typeSpeak.addEventListener('click', (e) => { e.stopPropagation(); speak(currentCard?.word); });
    listenPlay.addEventListener('click', () => speak(currentCard?.word));
    dictationPlay.addEventListener('click', () => speak(currentCard?.word));
    document.querySelectorAll('.st-slow').forEach(b => b.addEventListener('click', () => speak(currentCard?.word, true)));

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
        // No fake fillers ("—", "unknown"): they gave the answer away. Fewer real options instead;
        // pickType() skips multiple-choice types when fewer than 2 real distractors exist.
        return shuffle(unique).slice(0, count);
    }

    const canChoose = (card, field) => pickDistractors(card, field, 2).length >= 2;

    function fuzzyMatch(a, b) {
        return normalize(a) === normalize(b);
    }

    // Typed meaning: any one sense counts ("kiên cường, bền bỉ" accepts "bền bỉ"), also senses
    // from the dictionary, and missing Vietnamese diacritics are forgiven.
    function meaningMatch(user, card) {
        const senses = [card.translation, ...(card.dictionary || []).flatMap((d) => d.meanings || [])]
            .flatMap((m) => String(m?.word ?? m ?? '').split(/[,;/]|\s+-\s+/));
        const u = stripMarks(normalize(user));
        return senses.some((m) => m.trim() && stripMarks(normalize(m)) === u);
    }

    function stripMarks(s) {
        return s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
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

    // Return to an already-open flashcards tab instead of piling up duplicates.
    async function exitStudy() {
        const url = chrome.runtime.getURL('pages/flashcards/flashcards.html');
        try {
            const [ctx] = await chrome.runtime.getContexts({ contextTypes: ['TAB'], documentUrls: [url] });
            if (ctx) {
                await chrome.tabs.update(ctx.tabId, { active: true });
                await chrome.tabs.reload(ctx.tabId); // show updated due counts
            } else {
                await chrome.tabs.create({ url });
            }
        } catch {
            await chrome.tabs.create({ url });
        }
        window.close();
    }
    [closeBtn, backToGridBtn, doneBackBtn].forEach(btn => btn.addEventListener('click', exitStudy));

    // "Ôn trước" / "Học tiếp" — restart a session with every card, ignoring the schedule.
    [studyAllEmptyBtn, studyAllDoneBtn].forEach(btn => btn.addEventListener('click', () => {
        if (allCards.length === 0) { renderEmpty(); return; }
        startSession(true);
    }));

    lpInitTheme(document.getElementById('themeToggleBtn'));
});
