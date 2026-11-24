// Grammar progress + review scheduling. Pure (no DOM, no storage); exposes globalThis.GrammarProgress.
// Needs globalThis.FSRS (shared/fsrs.js). `node pages/grammar/progress.js` runs self-checks.
//   Progress = { lessons: { [lessonId]: { doneAt, correct, total } }, items: { [exerciseId]: FSRS state } }
(() => {
    const emptyProgress = () => ({ lessons: {}, items: {} });
    const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

    // Missing or corrupt storage → empty; keeps whatever parts are well-formed.
    function coerceProgress(raw) {
        const p = emptyProgress();
        if (!isObj(raw)) return p;
        if (isObj(raw.lessons)) for (const [k, v] of Object.entries(raw.lessons)) if (isObj(v)) p.lessons[k] = v;
        if (isObj(raw.items)) for (const [k, v] of Object.entries(raw.items)) if (isObj(v) && typeof v.nextReviewAt === 'string') p.items[k] = v;
        return p;
    }

    // An exercise enters the schedule only on its first wrong answer; after that every answer updates it.
    function recordAnswer(p, exId, correct, nowMs) {
        const prev = p.items[exId];
        if (!prev && correct) return p;
        const { Rating, review } = globalThis.FSRS;
        const next = review(prev || {}, correct ? Rating.Good : Rating.Again, nowMs);
        return { ...p, items: { ...p.items, [exId]: next } };
    }

    function recordLessonDone(p, lessonId, correct, total, nowMs) {
        const entry = { doneAt: new Date(nowMs).toISOString(), correct, total };
        return { ...p, lessons: { ...p.lessons, [lessonId]: entry } };
    }

    function exerciseIndex(lessons) {
        const m = new Map();
        for (const lesson of lessons) for (const ex of lesson.exercises) m.set(ex.id, { lesson, ex });
        return m;
    }

    const isDue = (item, nowMs) => Date.parse(item.nextReviewAt) <= nowMs;

    // Due items that still exist in the content (edited/removed exercises are skipped), soonest first.
    function dueItems(p, lessons, nowMs) {
        const idx = exerciseIndex(lessons);
        return Object.entries(p.items)
            .filter(([id, item]) => idx.has(id) && isDue(item, nowMs))
            .sort(([, a], [, b]) => a.nextReviewAt.localeCompare(b.nextReviewAt))
            .map(([id]) => idx.get(id));
    }

    function lessonHasDue(p, lessons, lessonId, nowMs) {
        return dueItems(p, lessons, nowMs).some((x) => x.lesson.id === lessonId);
    }

    // n random exercises from lessons already practised (all lessons if fewer than 2), no repeats,
    // and where possible no two neighbours from the same lesson.
    function mixedSession(p, lessons, rand = Math.random, n = 10) {
        const done = lessons.filter((l) => p.lessons[l.id]);
        const pool = (done.length >= 2 ? done : lessons).flatMap((lesson) => lesson.exercises.map((ex) => ({ lesson, ex })));
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(rand() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const out = pool.slice(0, n);
        for (let i = 1; i < out.length; i++) {
            if (out[i].lesson.id !== out[i - 1].lesson.id) continue;
            const k = out.findIndex((x, j) => j > i && x.lesson.id !== out[i - 1].lesson.id);
            if (k !== -1) [out[i], out[k]] = [out[k], out[i]];
        }
        return out;
    }

    globalThis.GrammarProgress = { emptyProgress, coerceProgress, recordAnswer, recordLessonDone, exerciseIndex, dueItems, lessonHasDue, mixedSession };

    // Self-checks: `node pages/grammar/progress.js`. Inert in the extension (no `module`).
    if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
        const assert = require('assert');
        require('../../shared/fsrs.js');
        const t0 = Date.parse('2026-01-01T00:00:00Z');
        const L = (id, k) => ({ id, exercises: Array.from({ length: k }, (_, i) => ({ id: `${id}:${i + 1}` })) });
        const lessons = [L('a', 6), L('b', 6), L('c', 6)];
        let p = coerceProgress(undefined);
        assert.deepStrictEqual(p, { lessons: {}, items: {} });
        assert.deepStrictEqual(coerceProgress({ items: 5 }), { lessons: {}, items: {} });
        p = recordAnswer(p, 'a:1', true, t0);
        assert.ok(!('a:1' in p.items));
        p = recordAnswer(p, 'a:2', false, t0);
        assert.ok(p.items['a:2'] && Date.parse(p.items['a:2'].nextReviewAt) === t0 + 10 * 60e3);
        assert.strictEqual(dueItems(p, lessons, t0).length, 0);
        assert.strictEqual(dueItems(p, lessons, t0 + 11 * 60e3)[0].ex.id, 'a:2');
        assert.ok(lessonHasDue(p, lessons, 'a', t0 + 11 * 60e3) && !lessonHasDue(p, lessons, 'b', t0 + 11 * 60e3));
        // an exercise removed from the content can never be answered again → must not keep the dot on
        const orphan = { ...p, items: { 'b:99': { ...p.items['a:2'] } } };
        assert.ok(!lessonHasDue(orphan, lessons, 'b', t0 + 11 * 60e3));
        p.items['gone:9'] = { ...p.items['a:2'] };
        assert.strictEqual(dueItems(p, lessons, t0 + 11 * 60e3).length, 1);
        const m0 = mixedSession(emptyProgress(), lessons, () => 0.42);
        assert.strictEqual(m0.length, 10);
        assert.strictEqual(new Set(m0.map((x) => x.ex.id)).size, 10);
        let q = recordLessonDone(emptyProgress(), 'a', 5, 6, t0);
        q = recordLessonDone(q, 'b', 6, 6, t0);
        assert.ok(mixedSession(q, lessons).every((x) => x.lesson.id !== 'c'));
        assert.strictEqual(mixedSession(emptyProgress(), [L('a', 3)]).length, 3);
        console.log('progress.js self-checks passed');
    }
})();
