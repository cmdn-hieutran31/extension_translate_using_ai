// Grammar exercise grading + lesson data validation. Pure, no DOM; exposes globalThis.GrammarGrade.
// Used by pages/grammar/grammar.js and scripts/check.js. `node pages/grammar/grade.js` runs self-checks.
(() => {
    // Lenient on case, spacing, curly quotes and final punctuation; strict on the words themselves.
    function normalize(s) {
        return String(s ?? '')
            .replace(/[‘’]/g, "'")
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/\s*[.!?]+$/, '')
            .toLowerCase();
    }

    function isCorrect(ex, input) {
        if (ex.type === 'choose') return input === ex.answer;
        const got = normalize(input);
        return got !== '' && ex.answers.some((a) => normalize(a) === got);
    }

    const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';

    // Returns a list of human-readable problems (Vietnamese); empty = valid. Rules: spec §6.8.
    function validateLessons(lessons) {
        const errs = [];
        const lessonIds = new Set();
        const exIds = new Set();
        for (const l of lessons) {
            const lid = l && l.id;
            if (!nonEmpty(lid)) { errs.push('bài thiếu id'); continue; }
            if (lessonIds.has(lid)) errs.push(`${lid}: id bài trùng`);
            lessonIds.add(lid);
            for (const k of ['title', 'viTitle', 'group', 'md']) if (!nonEmpty(l[k])) errs.push(`${lid}: thiếu ${k}`);
            if (!Array.isArray(l.exercises) || !l.exercises.length) { errs.push(`${lid}: không có bài tập`); continue; }
            for (const ex of l.exercises) {
                const id = ex && ex.id;
                if (!nonEmpty(id) || !id.startsWith(`${lid}:`)) { errs.push(`${lid}: câu có id "${id}" không bắt đầu bằng "${lid}:"`); continue; }
                if (exIds.has(id)) errs.push(`${id}: id câu trùng`);
                exIds.add(id);
                if (!nonEmpty(ex.explain)) errs.push(`${id}: thiếu explain`);
                if (!nonEmpty(ex.sentence)) { errs.push(`${id}: thiếu sentence`); continue; }
                const answersOk = Array.isArray(ex.answers) && ex.answers.length && ex.answers.every(nonEmpty);
                if (ex.type === 'conjugate') {
                    if (ex.sentence.split('___').length !== 2) errs.push(`${id}: conjugate cần đúng một "___"`);
                    if (!answersOk) errs.push(`${id}: answers rỗng`);
                } else if (ex.type === 'choose') {
                    if (!Array.isArray(ex.options) || ex.options.length < 2) errs.push(`${id}: choose cần ≥ 2 options`);
                    else if (!Number.isInteger(ex.answer) || ex.answer < 0 || ex.answer >= ex.options.length) errs.push(`${id}: answer không phải index hợp lệ`);
                } else if (ex.type === 'fix') {
                    if (!answersOk) errs.push(`${id}: answers rỗng`);
                    else if (normalize(ex.answers[0]) === normalize(ex.sentence)) errs.push(`${id}: câu sửa trùng câu đề`);
                } else {
                    errs.push(`${id}: type "${ex.type}" không hợp lệ`);
                }
            }
        }
        return errs;
    }

    globalThis.GrammarGrade = { normalize, isCorrect, validateLessons };

    // Self-checks: `node pages/grammar/grade.js`. Inert in the extension (no `module`).
    if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
        const assert = require('assert');
        assert.strictEqual(normalize("  I’ve   Lived here.  "), "i've lived here");
        assert.strictEqual(normalize('Does she go?'), 'does she go');
        const conj = { id: 'x:1', type: 'conjugate', sentence: 'I ___ (live).', answers: ['have lived', "'ve lived"], explain: 'e' };
        assert.ok(isCorrect(conj, 'Have lived'));
        assert.ok(isCorrect(conj, '’ve lived'));
        assert.ok(!isCorrect(conj, 'lived'));
        const ch = { id: 'x:2', type: 'choose', sentence: 'a ___', options: ['a', 'b'], answer: 1, explain: 'e' };
        assert.ok(isCorrect(ch, 1) && !isCorrect(ch, 0));
        const ok = { id: 'x', title: 'X', viTitle: 'X', group: 'present', groupLabel: 'Hiện tại', order: 1, reviewed: false, md: '# x', exercises: [conj, ch] };
        assert.deepStrictEqual(validateLessons([ok]), []);
        assert.ok(validateLessons([ok, ok]).some((e) => e.includes('trùng')));
        assert.ok(validateLessons([{ ...ok, exercises: [{ ...conj, id: 'y:1' }] }]).length);
        assert.ok(validateLessons([{ ...ok, exercises: [{ ...conj, explain: '' }] }]).length);
        assert.ok(validateLessons([{ ...ok, exercises: [{ ...conj, sentence: 'no blank' }] }]).length);
        assert.ok(validateLessons([{ ...ok, exercises: [{ ...ch, answer: 5 }] }]).length);
        assert.ok(validateLessons([{ ...ok, exercises: [{ id: 'x:3', type: 'fix', sentence: 'He goes.', answers: ['he goes'], explain: 'e' }] }]).length);
        console.log('grade.js self-checks passed');
    }
})();
