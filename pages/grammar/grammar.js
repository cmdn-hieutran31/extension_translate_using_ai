// Trang Ngữ pháp: danh sách thì → cheat sheet → phiên làm bài (bài tập của một bài / Ôn hôm nay / Ôn trộn).
// Logic thuần ở grade.js (chấm) và progress.js (lịch ôn); file này chỉ lo DOM + chrome.storage.local.
(() => {
    const $ = (id) => document.getElementById(id);
    const GG = globalThis.GrammarGrade;
    const GP = globalThis.GrammarProgress;

    const GROUP_ORDER = ['present', 'past', 'future'];
    const groupRank = (g) => (GROUP_ORDER.includes(g) ? GROUP_ORDER.indexOf(g) : GROUP_ORDER.length);
    const LESSONS = [...(globalThis.GRAMMAR_LESSONS || [])].sort(
        (a, b) => groupRank(a.group) - groupRank(b.group) || (a.order || 0) - (b.order || 0)
    );
    const byId = new Map(LESSONS.map((l) => [l.id, l]));

    const TYPE_LABEL = {
        conjugate: 'Chia động từ trong ngoặc',
        choose: 'Chọn đáp án đúng',
        fix: 'Tìm và sửa lỗi — gõ lại cả câu đúng',
    };

    let progress = GP.emptyProgress();
    // { kind: 'lesson' | 'due' | 'mixed', lesson, items: [{lesson, ex}], i, results: [{item, correct, given}], answered }
    let session = null;

    const el = (tag, cls, text) => {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    };
    const correctText = (ex) => (ex.type === 'choose' ? ex.options[ex.answer] : ex.answers[0]);

    function save() {
        chrome.storage.local.set({ grammarProgress: progress }).catch((e) => console.warn('grammarProgress save failed', e));
    }

    function show(view) {
        for (const id of ['listView', 'lessonView', 'sessionView', 'summaryView']) $(id).hidden = id !== view;
        window.scrollTo(0, 0);
    }

    // ---------- Danh sách ----------
    function renderList() {
        const now = Date.now();
        const cols = $('cols');
        cols.replaceChildren();
        const groups = [...new Set(LESSONS.map((l) => l.group))];
        for (const g of groups) {
            const lessons = LESSONS.filter((l) => l.group === g);
            const col = el('section', 'gr-col');
            col.append(el('h2', 'label-caps gr-col-title', lessons[0].groupLabel || g));
            const ul = el('ul', 'gr-items');
            for (const l of lessons) {
                const a = el('a', 'gr-item');
                a.href = `#${encodeURIComponent(l.id)}`;
                const name = el('span', 'gr-item-name');
                name.append(el('span', 'gr-item-vi', l.viTitle), el('span', 'gr-item-en', l.title));
                a.append(name);
                if (GP.lessonHasDue(progress, LESSONS, l.id, now)) a.append(Object.assign(el('span', 'gr-due-dot'), { title: 'Có câu cần ôn' }));
                if (progress.lessons[l.id]) a.append(Object.assign(el('span', 'gr-done-mark', '✓'), { title: 'Đã làm bài tập' }));
                const li = el('li');
                li.append(a);
                ul.append(li);
            }
            col.append(ul);
            cols.append(col);
        }
        const due = GP.dueItems(progress, LESSONS, now).length;
        $('dueLabel').textContent = due ? `Ôn hôm nay (${due})` : 'Không có câu cần ôn';
        $('dueBtn').disabled = due === 0;
    }

    // ---------- Bài học ----------
    function renderLesson(lesson) {
        $('lessonTitle').textContent = lesson.viTitle;
        $('lessonEn').textContent = lesson.title;
        $('draftBadge').hidden = lesson.reviewed === true;
        $('lessonBody').innerHTML = renderMarkdown(lesson.md); // escape-first renderer
        $('startLabel').textContent = `Làm bài tập (${lesson.exercises.length} câu)`;
        const last = progress.lessons[lesson.id];
        $('lastScore').textContent = last ? `Lần trước: ${last.correct}/${last.total} câu đúng` : '';
        document.title = `Lingo — ${lesson.viTitle}`;
    }

    // ---------- Phiên làm bài ----------
    function startSession(kind, lesson) {
        let items;
        if (kind === 'lesson') items = lesson.exercises.map((ex) => ({ lesson, ex }));
        else if (kind === 'due') items = GP.dueItems(progress, LESSONS, Date.now());
        else items = GP.mixedSession(progress, LESSONS);
        if (!items.length) {
            lpToast('Không còn câu nào cần ôn lúc này');
            return;
        }
        session = { kind, lesson, items, i: 0, results: [], answered: false };
        show('sessionView');
        renderQuestion();
    }

    function sentenceNode(text) {
        const p = el('p', 'gr-sentence');
        text.split('___').forEach((part, k) => {
            if (k) p.append(el('span', 'gr-blank', '_____'));
            p.append(document.createTextNode(part));
        });
        return p;
    }

    function renderQuestion() {
        const { items, i, kind } = session;
        const { lesson, ex } = items[i];
        session.answered = false;
        $('sessionCount').textContent = `${i + 1} / ${items.length}`;
        $('barFill').style.width = `${(i / items.length) * 100}%`;

        const q = el('div', 'card gr-q');
        const head = el('div', 'gr-q-head');
        head.append(el('span', 'label-caps', TYPE_LABEL[ex.type] || ''));
        if (kind === 'due') head.append(el('span', 'badge-status badge-status--plain', lesson.viTitle));
        q.append(head, sentenceNode(ex.sentence));

        const area = el('div', 'gr-answer');
        if (ex.type === 'choose') {
            ex.options.forEach((opt, k) => {
                const b = el('button', 'gr-option');
                b.type = 'button';
                b.append(el('span', 'kbd', String(k + 1)), document.createTextNode(opt));
                b.addEventListener('click', () => answer(k));
                area.append(b);
            });
        } else {
            const input = el('input', 'input gr-input');
            input.type = 'text';
            input.autocomplete = 'off';
            input.spellcheck = false;
            input.setAttribute('aria-label', 'Câu trả lời');
            if (ex.type === 'fix') input.value = ex.sentence;
            else input.placeholder = 'Gõ dạng đúng của động từ…';
            const check = el('button', 'btn btn--primary gr-check');
            check.type = 'button';
            check.append(document.createTextNode('Kiểm tra'), Object.assign(el('span', 'kbd', '↵')));
            check.addEventListener('click', () => answer(input.value));
            const row = el('div', 'gr-input-row');
            row.append(input, check);
            area.append(row);
        }
        q.append(area, Object.assign(el('div', 'gr-feedback'), { id: 'feedback', hidden: true }));
        $('qHost').replaceChildren(q);
        q.querySelector('.gr-input')?.focus();
    }

    function answer(given) {
        if (!session || session.answered) return;
        const item = session.items[session.i];
        const { ex } = item;
        if (ex.type !== 'choose' && !String(given).trim()) return;
        const correct = GG.isCorrect(ex, given);
        session.answered = true;
        session.results.push({ item, correct, given });
        progress = GP.recordAnswer(progress, ex.id, correct, Date.now());
        save();

        const q = $('qHost').firstElementChild;
        if (ex.type === 'choose') {
            q.querySelectorAll('.gr-option').forEach((b, k) => {
                b.disabled = true;
                if (k === ex.answer) b.classList.add('correct');
                else if (k === given) b.classList.add('wrong');
            });
        } else {
            const input = q.querySelector('.gr-input');
            input.disabled = true;
            input.classList.add(correct ? 'correct' : 'wrong');
            q.querySelector('.gr-check').remove();
        }

        const fb = $('feedback');
        fb.className = `gr-feedback ${correct ? 'gr-feedback--ok' : 'gr-feedback--bad'}`;
        fb.replaceChildren(el('p', 'gr-verdict', correct ? 'Chính xác!' : 'Chưa đúng'));
        if (!correct) {
            const ans = el('p', 'gr-correct');
            ans.append(document.createTextNode('Đáp án: '), el('strong', null, correctText(ex)));
            fb.append(ans);
        }
        fb.append(el('p', 'gr-explain', ex.explain));
        const next = el('button', 'btn btn--primary gr-next');
        next.type = 'button';
        const last = session.i + 1 >= session.items.length;
        next.append(document.createTextNode(last ? 'Xem kết quả' : 'Câu tiếp'), el('span', 'kbd', '↵'));
        next.addEventListener('click', nextQuestion);
        fb.append(next);
        fb.hidden = false;
        next.focus();
    }

    function nextQuestion() {
        if (!session || !session.answered) return;
        session.i += 1;
        if (session.i < session.items.length) renderQuestion();
        else finish();
    }

    function finish() {
        const { kind, lesson, results } = session;
        const right = results.filter((r) => r.correct).length;
        if (kind === 'lesson') {
            progress = GP.recordLessonDone(progress, lesson.id, right, results.length, Date.now());
            save();
        }
        $('barFill').style.width = '100%';
        $('sumScore').textContent = `${right} / ${results.length} câu đúng`;
        const list = $('sumList');
        list.replaceChildren();
        for (const r of results.filter((x) => !x.correct)) {
            const li = el('li', 'gr-miss');
            li.append(el('p', 'gr-miss-q', r.item.ex.sentence));
            const a = el('p', 'gr-miss-a');
            a.append(document.createTextNode('→ '), el('strong', null, correctText(r.item.ex)));
            li.append(a);
            if (kind !== 'lesson') li.append(el('p', 'gr-miss-lesson', r.item.lesson.viTitle));
            list.append(li);
        }
        if (!list.children.length) list.append(el('li', 'gr-perfect', 'Không sai câu nào. Tốt lắm!'));
        session = { ...session, done: true };
        show('summaryView');
    }

    function leaveSession() {
        const lesson = session && session.kind === 'lesson' ? session.lesson : null;
        session = null;
        if (lesson && location.hash.slice(1) === encodeURIComponent(lesson.id)) {
            renderLesson(lesson);
            show('lessonView');
        } else {
            location.hash = '';
            route();
        }
    }

    // ---------- Điều hướng ----------
    function route() {
        session = null;
        const lesson = byId.get(decodeURIComponent(location.hash.slice(1)));
        if (lesson) {
            renderLesson(lesson);
            show('lessonView');
        } else {
            document.title = 'Lingo — Ngữ pháp';
            renderList();
            show('listView');
        }
    }

    document.addEventListener('keydown', (e) => {
        if (!session || session.done || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key === 'Enter') {
            // A focused button (Thoát, an answer option…) keeps its own Enter = click.
            if (e.target.closest?.('button') && !e.target.matches('.gr-check, .gr-next')) return;
            e.preventDefault();
            if (session.answered) nextQuestion();
            else {
                const input = document.querySelector('#qHost .gr-input');
                if (input) answer(input.value);
            }
            return;
        }
        const k = Number(e.key);
        const ex = session.items[session.i].ex;
        if (!session.answered && ex.type === 'choose' && k >= 1 && k <= ex.options.length) answer(k - 1);
    });

    $('dueBtn').addEventListener('click', () => startSession('due'));
    $('mixedBtn').addEventListener('click', () => startSession('mixed'));
    $('startBtn').addEventListener('click', () => {
        const lesson = byId.get(decodeURIComponent(location.hash.slice(1)));
        if (lesson) startSession('lesson', lesson);
    });
    $('quitBtn').addEventListener('click', leaveSession);
    $('homeBtn').addEventListener('click', () => { session = null; location.hash = ''; route(); });
    $('againBtn').addEventListener('click', () => startSession(session.kind, session.lesson));
    window.addEventListener('hashchange', route);

    // Another tab (or this one) saved progress → keep the in-memory copy current.
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || !changes.grammarProgress) return;
        progress = GP.coerceProgress(changes.grammarProgress.newValue);
        if (!$('listView').hidden) renderList();
    });

    renderIcons();
    lpInitTheme($('themeToggleBtn'));
    chrome.storage.local.get('grammarProgress').then(({ grammarProgress }) => {
        progress = GP.coerceProgress(grammarProgress);
        route();
    });
})();
