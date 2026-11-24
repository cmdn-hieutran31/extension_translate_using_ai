# Trang Ngữ pháp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang `pages/grammar/` để ôn lý thuyết 12 thì tiếng Anh: cheat sheet, bài tập 3 dạng có giải thích, câu sai ôn lại bằng FSRS, "Ôn trộn".

**Architecture:** Nội dung là 12 file dữ liệu `pages/grammar/lessons/<id>.js` đẩy vào `globalThis.GRAMMAR_LESSONS`. Logic thuần (chấm bài, validate dữ liệu, lịch ôn) nằm trong 2 file không đụng DOM, có self-check chạy bằng `node`. `grammar.js` chỉ lo DOM + `chrome.storage.local` (`grammarProgress`). Không đụng background/IndexedDB.

**Tech Stack:** MV3, vanilla JS (plain scripts, không module, không build), `shared/fsrs.js`, `pages/notes/markdown.js` (`renderMarkdown`), `node:assert` cho self-check.

**Spec:** `docs/superpowers/specs/2026-11-24-grammar-lessons-design.md`

## Global Constraints

- Không dependency mới, không build step; file trang = `.html/.js/.css` cùng tên.
- Không gọi AI/Gemini lúc học. Chỉ tiếng Anh.
- Câu bài tập không bao giờ chạm IndexedDB `flashcards` hay message nào của background.
- Text nội dung chỉ qua `renderMarkdown(...)` hoặc `textContent` — không `innerHTML` chuỗi thô.
- Class CSS prefix `gr-`; class chỉ là hook JS → thêm vào `HOOKS` trong `scripts/check.js`; class danh sách mới → `LP_ENTER` trong `shared/motion-fx.js`.
- `node scripts/check.js` pass sau mỗi task.
- Lesson `id` và exercise `id` (`<lessonId>:<n>`) ổn định — là khoá tiến độ.
- Rating: sai → `FSRS.Rating.Again`, đúng → `FSRS.Rating.Good`.
- Self-check pattern giống `shared/fsrs.js`: IIFE, export qua `globalThis`, khối `if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) { … }`.

## Review Focus

- Đáp án có dấu nháy cong / viết hoa / dấu chấm cuối (`I've Lived.` vs `i’ve lived`) → phải được chấm đúng. Test: Task 1 `normalize`.
- Nội dung bị sửa sau khi đã có tiến độ (câu bị xoá, đổi id) → `grammarProgress.items` chứa id lạ; trang không lỗi, bỏ qua id đó. Test: Task 2 `dueItems` với id không tồn tại.
- `chrome.storage.local` chưa có `grammarProgress` (lần đầu) hoặc giá trị hỏng → coi như `{lessons:{}, items:{}}`. Test: Task 2 `emptyProgress`/`coerceProgress`.
- Ôn trộn khi mới làm 0–1 bài → lấy từ tất cả bài; tổng câu < 10 → trả hết, không lặp câu. Test: Task 2 `mixedSession`.
- Câu `fix` mà đáp án trùng câu đề (câu "sai" thật ra đúng) → `check.js` báo lỗi. Test: Task 1 `validateLessons`.

---

### Task 1: Chấm bài + validate dữ liệu (`grade.js`) và nối vào `check.js`

**Files:**
- Create: `pages/grammar/grade.js`
- Modify: `scripts/check.js` (thêm bước nạp `pages/grammar/lessons/*.js` + `validateLessons`, và chạy self-check `pages/grammar/grade.js`)

**Interfaces:**
- Produces (`globalThis.GrammarGrade`):
  - `normalize(s: string) → string` — trim, gộp khoảng trắng, lowercase, `’‘` → `'`, bỏ `.!?` cuối và khoảng trắng trước nó.
  - `isCorrect(ex: Exercise, input: string | number) → boolean` — `choose`: `input === ex.answer`; `conjugate`/`fix`: `ex.answers.some(a => normalize(a) === normalize(input))`.
  - `validateLessons(lessons: Lesson[]) → string[]` — danh sách lỗi, rỗng = hợp lệ. Quy tắc đúng như spec §6.8.

- [ ] **Step 1: Viết self-check trong `grade.js` (chưa có hàm → fail)**

```js
assert.strictEqual(normalize("  I’ve   Lived here.  "), "i've lived here");
assert.strictEqual(normalize('Does she go?'), 'does she go');
const conj = { id: 'x:1', type: 'conjugate', sentence: 'I ___ (live).', answers: ['have lived', "'ve lived"], explain: 'e' };
assert.ok(isCorrect(conj, 'Have lived'));
assert.ok(isCorrect(conj, "’ve lived"));
assert.ok(!isCorrect(conj, 'lived'));
const ch = { id: 'x:2', type: 'choose', sentence: 'a ___', options: ['a', 'b'], answer: 1, explain: 'e' };
assert.ok(isCorrect(ch, 1) && !isCorrect(ch, 0));
const ok = { id: 'x', title: 'X', viTitle: 'X', group: 'present', groupLabel: 'Hiện tại', order: 1, reviewed: false, md: '# x', exercises: [conj, ch] };
assert.deepStrictEqual(validateLessons([ok]), []);
assert.ok(validateLessons([ok, ok]).some(e => e.includes('trùng')));                                   // id bài trùng
assert.ok(validateLessons([{ ...ok, exercises: [{ ...conj, id: 'y:1' }] }]).length);                   // sai prefix
assert.ok(validateLessons([{ ...ok, exercises: [{ ...conj, explain: '' }] }]).length);                 // thiếu explain
assert.ok(validateLessons([{ ...ok, exercises: [{ ...conj, sentence: 'no blank' }] }]).length);        // conjugate không có ___
assert.ok(validateLessons([{ ...ok, exercises: [{ ...ch, answer: 5 }] }]).length);                     // choose answer lỗi
assert.ok(validateLessons([{ ...ok, exercises: [{ id: 'x:3', type: 'fix', sentence: 'He goes.', answers: ['he goes'], explain: 'e' }] }]).length); // fix trùng câu đề
```

- [ ] **Step 2: Chạy `node pages/grammar/grade.js` → FAIL (hàm chưa định nghĩa)**

- [ ] **Step 3: Viết `normalize`, `isCorrect`, `validateLessons`.** Message lỗi bằng tiếng Việt, có id bài/câu, ví dụ `present-perfect:3: thiếu explain`; lỗi id trùng chứa chữ `trùng`.

- [ ] **Step 4: Chạy `node pages/grammar/grade.js` → in `grade.js self-checks passed`**

- [ ] **Step 5: Sửa `scripts/check.js`**: thêm `pages/grammar/grade.js` vào danh sách self-check; thêm bước: nếu thư mục `pages/grammar/lessons` tồn tại thì `require` `grade.js` rồi từng `lessons/*.js` (chúng push vào `globalThis.GRAMMAR_LESSONS`), gọi `GrammarGrade.validateLessons`, in `✓ grammar: N bài, M câu` hoặc `✗` + từng lỗi và đặt `failed = true`.

- [ ] **Step 6: Chạy `node scripts/check.js` → pass** (chưa có lesson → bước grammar bỏ qua hoặc báo 0 bài).

- [ ] **Step 7: Commit** — `feat(grammar): answer grading and lesson validation`

---

### Task 2: Tiến độ + lịch ôn (`progress.js`)

**Files:**
- Create: `pages/grammar/progress.js`

**Interfaces:**
- Consumes: `globalThis.FSRS` (`review(card, rating, nowMs?)`, `Rating`), `GrammarGrade` không cần.
- Produces (`globalThis.GrammarProgress`), tất cả thuần, không mutate input:
  - `emptyProgress() → { lessons: {}, items: {} }`
  - `coerceProgress(raw: any) → Progress` — giá trị hỏng/thiếu → rỗng; giữ phần hợp lệ.
  - `recordAnswer(p: Progress, exId: string, correct: boolean, nowMs: number) → Progress` — câu chưa có trong `items` mà `correct` → không thêm; sai → thêm với `FSRS.review({}, Again, now)`; đã có → `FSRS.review(items[exId], correct ? Good : Again, now)`.
  - `recordLessonDone(p, lessonId, correct, total, nowMs) → Progress` — ghi `lessons[lessonId] = { doneAt, correct, total }`.
  - `exerciseIndex(lessons: Lesson[]) → Map<exId, { lesson, ex }>`
  - `dueItems(p, lessons, nowMs) → { lesson, ex }[]` — `items` có `nextReviewAt <= now` và id còn trong nội dung; sắp theo `nextReviewAt` tăng dần.
  - `lessonHasDue(p, lessonId, nowMs) → boolean`
  - `mixedSession(p, lessons, rand = Math.random, n = 10) → { lesson, ex }[]` — nguồn = bài có `doneAt`; nếu < 2 bài thì tất cả bài; trộn ngẫu nhiên, không lặp câu, cố tránh 2 câu liền kề cùng bài; trả `min(n, tổng)` câu.

- [ ] **Step 1: Viết self-check (nạp `../../shared/fsrs.js` bằng `require` trước)**

```js
const t0 = Date.parse('2026-01-01T00:00:00Z');
const L = (id, k) => ({ id, exercises: Array.from({ length: k }, (_, i) => ({ id: `${id}:${i + 1}` })) });
const lessons = [L('a', 6), L('b', 6), L('c', 6)];
let p = coerceProgress(undefined);
assert.deepStrictEqual(p, { lessons: {}, items: {} });
assert.deepStrictEqual(coerceProgress({ items: 5 }), { lessons: {}, items: {} });
p = recordAnswer(p, 'a:1', true, t0);
assert.ok(!('a:1' in p.items));                                  // đúng lần đầu → không vào lịch
p = recordAnswer(p, 'a:2', false, t0);
assert.ok(p.items['a:2'] && Date.parse(p.items['a:2'].nextReviewAt) === t0 + 10 * 60e3);
assert.strictEqual(dueItems(p, lessons, t0).length, 0);
assert.strictEqual(dueItems(p, lessons, t0 + 11 * 60e3)[0].ex.id, 'a:2');
assert.ok(lessonHasDue(p, 'a', t0 + 11 * 60e3) && !lessonHasDue(p, 'b', t0 + 11 * 60e3));
p.items['gone:9'] = { ...p.items['a:2'] };                       // câu đã bị xoá khỏi nội dung
assert.strictEqual(dueItems(p, lessons, t0 + 11 * 60e3).length, 1);
const m0 = mixedSession(emptyProgress(), lessons, () => 0.42);   // chưa làm bài nào → lấy từ tất cả
assert.strictEqual(m0.length, 10);
assert.strictEqual(new Set(m0.map(x => x.ex.id)).size, 10);
let q = recordLessonDone(emptyProgress(), 'a', 5, 6, t0);
q = recordLessonDone(q, 'b', 6, 6, t0);
assert.ok(mixedSession(q, lessons).every(x => x.lesson.id !== 'c'));
assert.strictEqual(mixedSession(emptyProgress(), [L('a', 3)]).length, 3);  // ít hơn n → trả hết
```

- [ ] **Step 2: Chạy `node pages/grammar/progress.js` → FAIL**
- [ ] **Step 3: Viết các hàm.** Tránh liền kề cùng bài: sau khi shuffle, duyệt một lượt, gặp cặp liền kề cùng bài thì đổi chỗ phần tử sau với phần tử gần nhất phía sau khác bài (nếu có).
- [ ] **Step 4: Chạy lại → `progress.js self-checks passed`**; thêm `pages/grammar/progress.js` vào danh sách self-check của `scripts/check.js`; `node scripts/check.js` pass.
- [ ] **Step 5: Commit** — `feat(grammar): progress and review scheduling`

---

### Task 3: Nội dung — nhóm Hiện tại (4 bài)

**Files:** Create `pages/grammar/lessons/present-simple.js`, `present-continuous.js`, `present-perfect.js`, `present-perfect-continuous.js`

Mỗi file: `(globalThis.GRAMMAR_LESSONS ||= []).push({ … })` theo schema spec §6.2. `group: 'present'`, `groupLabel: 'Hiện tại'`, `order` 1–4 theo thứ tự trên, `reviewed: false`. `md` theo đúng 4 mục spec §6.2 (bảng GFM cho Công thức). 8–10 câu, đủ 3 dạng, ≥ một nửa là câu đối chiếu với thì dễ nhầm; mỗi `conjugate`/`fix` liệt kê cả dạng viết tắt hợp lệ trong `answers`.

- [ ] **Step 1: Viết 4 file.**
- [ ] **Step 2: `node scripts/check.js`** → `✓ grammar: 4 bài, …` không lỗi.
- [ ] **Step 3: Tự soát ngữ pháp từng câu ví dụ/đáp án** (đọc lại cả 4 file; mọi `answers[0]` phải là câu chuẩn; `explain` nêu đúng dấu hiệu dẫn tới đáp án).
- [ ] **Step 4: Commit** — `content(grammar): present tenses (draft)`

### Task 4: Nội dung — nhóm Quá khứ (4 bài)

Như Task 3 với `past-simple`, `past-continuous`, `past-perfect`, `past-perfect-continuous`; `group: 'past'`, `groupLabel: 'Quá khứ'`. Commit `content(grammar): past tenses (draft)`.

### Task 5: Nội dung — nhóm Tương lai (4 bài)

Như Task 3 với `future-simple`, `future-continuous`, `future-perfect`, `future-perfect-continuous`; `group: 'future'`, `groupLabel: 'Tương lai'`. Mục "Dễ nhầm với" của `future-simple` phải so với `be going to` và hiện tại tiếp diễn mang nghĩa tương lai. Commit `content(grammar): future tenses (draft)`.

---

### Task 6: Trang `grammar.html` — 3 view

**Files:**
- Create: `pages/grammar/grammar.html`, `grammar.js`, `grammar.css`
- Modify: `shared/motion-fx.js` (`LP_ENTER` thêm class dòng bài và thẻ câu hỏi), `scripts/check.js` (`HOOKS` nếu cần)

**Interfaces:**
- Consumes: `GRAMMAR_LESSONS`, `GrammarGrade.isCorrect`, `GrammarProgress.*` (Task 1–2), `renderMarkdown(src)`, `icon()`/`data-icon`, theme như các trang khác.
- Produces: URL `pages/grammar/grammar.html#<lessonId>` mở thẳng bài.

`grammar.html` theo shell của `pages/history/history.html` (head, `app-nav` với mục Ngữ pháp `aria-current="page"`, `main.page`, `app-tabbar`, scripts). Thứ tự script: `motion.js`, `icons.js`, `motion-fx.js`, `ui.js`, `../../shared/fsrs.js`, `../notes/markdown.js`, `grade.js`, `progress.js`, 12 file `lessons/*.js`, `grammar.js`.

Hành vi (spec §6.5):
- `location.hash` rỗng → danh sách; `#<id>` hợp lệ → bài học; id lạ → danh sách. Lắng nghe `hashchange`.
- **Danh sách:** cột theo `group` (thứ tự cột `present, past, future`; group khác xếp sau theo thứ tự xuất hiện), dòng sắp theo `order`; dấu ✓ khi `lessons[id].doneAt`, chấm khi `lessonHasDue`. Đầu trang: "Ôn hôm nay (n)" disabled khi n = 0, "Ôn trộn".
- **Bài học:** tiêu đề Việt + Anh, nhãn "Bản nháp" khi `reviewed === false`, `renderMarkdown(lesson.md)`, nút "Làm bài tập (n câu)".
- **Phiên:** nguồn = bài tập của bài (thứ tự gốc) / `dueItems` / `mixedSession`. Hiện `3/10`; `conjugate` & `fix` = ô input + nút Kiểm tra; `choose` = nút lựa chọn. Sau khi chấm: đúng/sai, đáp án đúng (`answers[0]` hoặc `options[answer]`) khi sai, `explain` luôn hiện, nút Tiếp. Ôn hôm nay hiện tên thì của câu; Ôn trộn không. Phím: `Enter` kiểm tra/tiếp, `1`–`3` chọn đáp án.
- Mỗi câu trả lời: `recordAnswer` rồi `chrome.storage.local.set({ grammarProgress })` ngay. Hết phiên bài tập của một bài: `recordLessonDone`. Màn tổng kết: `đúng/tổng`, danh sách câu sai + đáp án đúng, nút "Về danh sách" / "Làm lại".
- Đọc tiến độ: `coerceProgress((await chrome.storage.local.get('grammarProgress')).grammarProgress)`.

- [ ] **Step 1: Viết 3 file.**
- [ ] **Step 2: `node scripts/check.js` pass** (mọi class `gr-` mới có CSS hoặc trong `HOOKS`).
- [ ] **Step 3: Thử trong trình duyệt** (server tĩnh tạm trên repo + fake `chrome.storage.local` bằng object trong bộ nhớ): mở danh sách thấy 12 bài 3 cột; mở `#present-perfect` thấy bảng công thức + nhãn Bản nháp; làm hết bài tập trả lời sai 1 câu → tổng kết đúng số, ✓ xuất hiện; gõ `I’ve Lived.` cho câu có đáp án `have lived`/`'ve lived` → đúng; Ôn trộn 10 câu không có tên thì; light/dark đều đọc được; cửa sổ ≤ 480px xếp 1 cột.
- [ ] **Step 4: Commit** — `feat(grammar): grammar page with lessons, practice and review`

---

### Task 7: Điều hướng + tài liệu

**Files:**
- Modify: `pages/flashcards/flashcards.html`, `pages/notes/notes.html`, `pages/history/history.html`, `pages/settings/settings.html` — thêm `<a class="app-nav-item" href="../grammar/grammar.html"><span data-icon="graduation-cap"></span>Ngữ pháp</a>` sau Sổ tay trong `app-nav`, và mục tương ứng trong `app-tabbar`. (`study.html` không có nav — không đụng.)
- Modify: `pages/popup/popup.html` — nút `#openGrammarBtn` (`pp-foot-btn`, icon `graduation-cap`, "Ngữ pháp") sau Sổ tay; `pages/popup/popup.js` — `$('openGrammarBtn').addEventListener('click', () => openPage('pages/grammar/grammar.html'))`.
- Modify: `.claude/CLAUDE.md` — trang Ngữ pháp (file, schema bài học, `grammarProgress`, quy trình `reviewed`, phần check mới) trong File Layout / Extension Pages.

- [ ] **Step 1: Sửa các file trên.**
- [ ] **Step 2: Kiểm tra chân popup 360px** trong trình duyệt: 5 nút + badge model (badge đã ẩn ở popup) nằm một hàng, không tràn. Nếu tràn: giảm `gap`/padding của `.pp-foot-btn` trước; vẫn tràn thì ẩn chữ, giữ icon + `title`/`aria-label`.
- [ ] **Step 3: `node scripts/check.js` pass.**
- [ ] **Step 4: Commit** — `feat(grammar): add Ngữ pháp to navigation`
