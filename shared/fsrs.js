// FSRS-6 spaced-repetition scheduler (pure functions, no DOM / chrome APIs).
// Loaded in the service worker via importScripts('../shared/fsrs.js'),
// exposes globalThis.FSRS. Run `node shared/fsrs.js` to execute self-checks.
// Formulas: https://github.com/open-spaced-repetition/fsrs4anki/wiki/The-Algorithm
(function () {
    // Published FSRS-6 default parameters w[0..20].
    const W = [
        0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796,
        1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
    ];
    const DESIRED_RETENTION = 0.9;
    const MAX_INTERVAL_DAYS = 365;
    const RELEARN_MS = 10 * 60 * 1000; // Again on any card → retry in 10 minutes
    const DAY_MS = 24 * 60 * 60 * 1000;

    const Rating = { Again: 1, Hard: 2, Good: 3, Easy: 4 };
    const State = { New: 0, Learning: 1, Review: 2, Relearning: 3 };

    const DECAY = -W[20];
    const FACTOR = Math.pow(0.9, 1 / DECAY) - 1;
    const LEGACY_DIFFICULTY = 5; // neutral midpoint of the 1..10 scale

    const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

    function retrievability(elapsedDays, s) {
        return Math.pow(1 + FACTOR * elapsedDays / s, DECAY);
    }

    function nextIntervalDays(s) {
        const days = (s / FACTOR) * (Math.pow(DESIRED_RETENTION, 1 / DECAY) - 1);
        return clamp(Math.round(days), 1, MAX_INTERVAL_DAYS);
    }

    const initStability = (g) => Math.max(W[g - 1], 0.1);
    const initDifficulty = (g) => clamp(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);

    function nextDifficulty(d, g) {
        const delta = -W[6] * (g - 3);
        const damped = d + delta * (10 - d) / 9; // linear damping
        const reverted = W[7] * initDifficulty(Rating.Easy) + (1 - W[7]) * damped; // mean reversion
        return clamp(reverted, 1, 10);
    }

    function recallStability(d, s, r, g) {
        const hardPenalty = g === Rating.Hard ? W[15] : 1;
        const easyBonus = g === Rating.Easy ? W[16] : 1;
        return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) *
            (Math.exp(W[10] * (1 - r)) - 1) * hardPenalty * easyBonus);
    }

    function forgetStability(d, s, r) {
        const sf = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
        return Math.min(sf, s / Math.exp(W[17] * W[18]));
    }

    // Same-day review (learning steps, in-session re-queue, proactive review).
    function shortTermStability(s, g) {
        let inc = Math.exp(W[17] * (g - 3 + W[18])) * Math.pow(s, -W[19]);
        if (g >= Rating.Good) inc = Math.max(inc, 1);
        return s * inc;
    }

    // Map the app's 0..5 quality to an FSRS rating.
    // study.js sends 0 (wrong) or 4 (right) → Again / Good.
    function ratingFromQuality(q) {
        if (!(q >= 3)) return Rating.Again;
        if (q < 4) return Rating.Hard;
        if (q < 5) return Rating.Good;
        return Rating.Easy;
    }

    // Lazily derive FSRS memory state for cards created before FSRS.
    function memoryState(card) {
        if (typeof card.stability === 'number' && card.stability > 0) {
            return {
                stability: card.stability,
                difficulty: typeof card.difficulty === 'number' ? card.difficulty : LEGACY_DIFFICULTY,
                state: typeof card.state === 'number' ? card.state : State.Review,
                lapses: card.lapses || 0,
            };
        }
        const interval = Number(card.interval) || 0;
        const reps = Number(card.repetitions) || 0;
        if (interval > 0 || reps > 0) {
            return { stability: Math.max(interval, 1), difficulty: LEGACY_DIFFICULTY, state: State.Review, lapses: 0 };
        }
        return { stability: 0, difficulty: 0, state: State.New, lapses: card.lapses || 0 };
    }

    // Returns the fields to merge into the card after a review.
    function review(card, rating, now = Date.now()) {
        const mem = memoryState(card);
        let { stability: s, difficulty: d, state, lapses } = mem;
        const last = Date.parse(card.lastReviewedAt);
        // Unknown last review (legacy) → assume it was reviewed on schedule.
        const elapsedDays = isNaN(last) ? s : Math.max(0, (now - last) / DAY_MS);

        if (state === State.New) {
            s = initStability(rating);
            d = initDifficulty(rating);
        } else if (elapsedDays < 1) {
            s = shortTermStability(s, rating);
            d = nextDifficulty(d, rating);
        } else {
            const r = retrievability(elapsedDays, s);
            s = rating === Rating.Again ? forgetStability(d, s, r) : recallStability(d, s, r, rating);
            d = nextDifficulty(d, rating);
        }

        let interval, nextMs;
        if (rating === Rating.Again) {
            if (state === State.Review) lapses++;
            state = state === State.New || state === State.Learning ? State.Learning : State.Relearning;
            interval = 0;
            nextMs = now + RELEARN_MS;
        } else {
            state = State.Review;
            interval = nextIntervalDays(s);
            nextMs = now + interval * DAY_MS;
        }

        return {
            stability: s,
            difficulty: d,
            state,
            lapses,
            interval,
            repetitions: rating === Rating.Again ? 0 : (Number(card.repetitions) || 0) + 1,
            lastReviewedAt: new Date(now).toISOString(),
            nextReviewAt: new Date(nextMs).toISOString(),
        };
    }

    const FSRS = { Rating, State, ratingFromQuality, review, memoryState, nextIntervalDays, retrievability };
    globalThis.FSRS = FSRS;

    // Self-checks: `node shared/fsrs.js`. Inert in the extension (no `module`).
    if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
        const assert = require('assert');
        const t0 = Date.parse('2026-01-01T00:00:00Z');

        // First Good on a new card → review state, interval of a few days.
        const first = review({}, Rating.Good, t0);
        assert.strictEqual(first.state, State.Review);
        assert.ok(first.interval >= 1 && first.interval <= 5, `first Good interval ${first.interval}`);

        // Again on a new card → learning, 10-minute retry.
        const again = review({}, Rating.Again, t0);
        assert.strictEqual(again.state, State.Learning);
        assert.strictEqual(again.interval, 0);
        assert.strictEqual(Date.parse(again.nextReviewAt) - t0, RELEARN_MS);

        // Repeated on-time Good → strictly increasing intervals, capped at 365.
        let card = { ...first };
        let now = t0;
        const intervals = [first.interval];
        for (let i = 0; i < 8; i++) {
            now += card.interval * DAY_MS;
            card = { ...card, ...review(card, Rating.Good, now) };
            intervals.push(card.interval);
        }
        for (let i = 1; i < intervals.length; i++) {
            assert.ok(intervals[i] > intervals[i - 1] || intervals[i] === MAX_INTERVAL_DAYS, `intervals ${intervals}`);
        }

        // Again on a mature review card → lapse, relearning, short retry, lower stability.
        const lapse = review(card, Rating.Again, now + card.interval * DAY_MS);
        assert.strictEqual(lapse.state, State.Relearning);
        assert.strictEqual(lapse.lapses, 1);
        assert.strictEqual(lapse.interval, 0);
        assert.strictEqual(lapse.repetitions, 0);
        assert.ok(lapse.stability < card.stability);

        // Legacy ladder card (interval 14, no FSRS fields) → review state, stability 14.
        const legacy = { interval: 14, repetitions: 3, lastReviewedAt: new Date(t0).toISOString() };
        assert.deepStrictEqual(memoryState(legacy), { stability: 14, difficulty: LEGACY_DIFFICULTY, state: State.Review, lapses: 0 });
        const legacyNext = review(legacy, Rating.Good, t0 + 14 * DAY_MS);
        assert.ok(legacyNext.interval > 14, `legacy Good interval ${legacyNext.interval}`);
        assert.strictEqual(legacyNext.repetitions, 4);
        // Legacy never-reviewed card → treated as new.
        assert.strictEqual(memoryState({ interval: 0, repetitions: 0 }).state, State.New);

        // Quality mapping used by study.js.
        assert.strictEqual(ratingFromQuality(0), Rating.Again);
        assert.strictEqual(ratingFromQuality(4), Rating.Good);

        console.log('fsrs.js self-checks passed; Good intervals:', intervals.join(', '));
    }
})();
