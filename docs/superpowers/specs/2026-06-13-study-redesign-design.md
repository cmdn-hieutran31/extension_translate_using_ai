# Study Mode Redesign — Design Spec

> Tiếp nối `2026-06-13-popup-redesign-design.md` (design system),
> `2026-06-13-settings-redesign-design.md` (page shell),
> `2026-06-13-flashcards-redesign-design.md` và
> `2026-06-13-history-redesign-design.md`. Áp dụng cho
> `pages/flashcards/study.html` (chế độ học/luyện tập SRS mở từ nút "Study"
> trong flashcards).

## 1. Mục tiêu

- Bỏ phụ thuộc vào theme "Aurora" cũ: `study.html` hiện `@import`
  `flashcards.css` để mượn token `--card-bg`/`--glass-border`/`--glass-shadow`/
  `--primary`/`--text-primary`/`--text-muted`. Sau khi `flashcards.css` đã được
  viết lại theo `shared/theme.css` (spec flashcards §1), các token này **không
  còn tồn tại** → `study.css` phải tự đứng vững trên `shared/theme.css`
  (light-default, dark qua `:root[data-theme="dark"]`), **bỏ `<link>` tới
  `flashcards.css`**.
- Dùng `shared/icons.js` cho toàn bộ icon, **bỏ mọi emoji** (← 🔊 🎉 ✨ ✅ ❌)
  và SVG theme icon inline.
- Thay các màu hard-code (`#8b5cf6`/`#3b82f6`/`#34d399`/`#ef4444`/`#fca5a5`/
  `#93c5fd`, `rgba(...)` glass) bằng token `shared/theme.css`
  (`--color-primary`/`--color-secondary`/`--color-success`/`--color-error`/
  `--gradient-primary`...).
- **Giữ nguyên 100% logic nghiệp vụ** trong `study.js`: build queue theo
  `nextReviewAt`/`createdAt`, random `pickType` (choice/type/fill/listen),
  render từng dạng bài, chấm điểm (`fuzzyMatch`/`normalize`), feedback,
  re-queue khi sai, `commitReview` → message `reviewCard`, thống kê
  mastered/everWrong/mistakes/accuracy, review log, keyboard shortcuts, speak,
  theme sync.

## 2. Quyết định thiết kế: header tập trung (KHÔNG dùng cross-page nav)

Khác với `settings.html`/`flashcards.html`/`history.html` (trang duyệt, có
`.lp-page-header` + `.lp-page-nav` 3 mục), **study là chế độ luyện tập tập
trung (distraction-free)**. Settings spec §10 ghi "áp dụng `shared/page.css`
cho `study.html`" — ở đây diễn giải là **dùng chung design system + token +
theme toggle**, **không** nhồi thanh nav Settings/Flashcards/History (sẽ phá vỡ
sự tập trung và cho phép rời phiên giữa chừng ngoài ý muốn).

→ Giữ header tối giản hiện tại: **nút Back (← về Flashcards)** + **thanh tiến
độ (progress)** + **theme toggle**, nhưng restyle theo token chung. Không
`<link>` `shared/page.css`; thay vào đó `study.css` tự định nghĩa
`.lp-study-*` của riêng nó (theme toggle copy style từ `.lp-page-theme-toggle`).

## 3. Phạm vi thay đổi

| File | Thay đổi |
|---|---|
| `shared/icons.js` | Thêm 5 icon mới (mục 4) |
| `pages/flashcards/study.html` | Viết lại markup: bỏ `flashcards.css`, `<link>` `shared/theme.css` + `study.css`; đổi class `lp-study-*`; thay emoji bằng `[data-icon]`; thêm `<script src="../../shared/icons.js">` trước `study.js` |
| `pages/flashcards/study.css` | Viết lại toàn bộ trên token `shared/theme.css` (self-contained, không phụ thuộc `flashcards.css`) |
| `pages/flashcards/study.js` | Đổi class names / render icon (setIcon + renderIcons) / theme init theo convention mới — **không đổi logic nghiệp vụ** |

**Ngoài phạm vi:** `flashcards.html`/`history.html`/`settings.html`/`popup`/
`content.js`/`landing` — đã xử lý ở các spec khác. Logic SRS
(`reviewCard`/`nextReviewAt` trong `background.js`) giữ nguyên.

## 4. Icon mới cần thêm vào `shared/icons.js`

| Tên icon | Dùng cho | Path (lucide-style, 24x24, stroke) |
|---|---|---|
| `arrow-left` | Nút Back về Flashcards | `<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>` |
| `check-circle` | Feedback đúng + review row đúng + empty "all caught up" | `<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>` |
| `x-circle` | Feedback sai + review row sai | `<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>` |
| `award` | Done state "Session complete!" | `<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>` |
| `target` | Badge accuracy first-try | `<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>` |

**Icon tái dùng từ bộ hiện có:** `volume` (speak inline/big/play), `sun`/`moon`
(theme toggle), `loader` (loading state, class `lp-spin`), `eye` (nút "Skip /
Show answer"), `check`/`x` (tuỳ chọn, nếu muốn icon nhỏ thay cho
`check-circle`/`x-circle` trong review row — xem §6.4).

## 5. Cấu trúc & bố cục tổng thể

`<body>` **không** dùng `.lp-page` (vì không có page shell nav). Body chỉ cần
nền + font từ token:

```css
body {
  min-height: 100vh;
  font-family: var(--font-family);
  color: var(--color-text-primary);
  background: var(--color-bg);
}
* { margin: 0; padding: 0; box-sizing: border-box; }
[hidden] { display: none !important; }   /* giữ — JS toggle bằng .hidden */
```

`.lp-study` (thay `.study-container`): `max-width: 720px; margin: 0 auto;
padding: var(--space-5) var(--space-4) 60px; min-height: 100vh; display:flex;
flex-direction:column;`.

## 6. Component specs

> Quy ước: prefix `lp-study-*` cho thành phần riêng của study, song song với
> `lp-fc-*`/`lp-hist-*`. Primitive dùng chung (`.lp-btn-primary`) **copy vào
> `study.css`** theo tiền lệ các trang khác (không tách shared).

### 6.1 Header (`.lp-study-header`)

| Class cũ | Class mới | Style chính |
|---|---|---|
| `.study-header` | `.lp-study-header` | `display:flex; align-items:center; gap: var(--space-4); padding-bottom: var(--space-4); border-bottom: 1px solid var(--color-border); margin-bottom: var(--space-7);` |
| `.study-close` | `.lp-study-back` | nút tròn 38px, nền `--color-surface`, viền `1px solid var(--color-border)`, màu `--color-text-secondary`; hover → màu/viền `--color-primary` + `transform: translateX(-2px)`; icon `arrow-left` (size 18). Giữ id `closeBtn` |
| `.study-progress` | `.lp-study-progress` | `flex:1; display:flex; flex-direction:column; gap: var(--space-2);` |
| `.study-progress span` (`#progressText`) | `.lp-study-progress-text` | `font-size:13px; font-weight:600; color: var(--color-text-secondary); text-align:center;` |
| `.progress-bar` | `.lp-study-progress-bar` | `height:6px; background: var(--color-surface-alt); border-radius: var(--radius-pill); overflow:hidden;` |
| `.progress-fill` (`#progressFill`) | `.lp-study-progress-fill` | `height:100%; width:0%; background: var(--gradient-primary); transition: width .3s ease;` (JS set `style.width` không đổi) |
| `.btn-icon#themeToggleBtn` | `.lp-study-theme-toggle` | copy style `.lp-page-theme-toggle` (34px, radius 11px, nền `--color-surface-alt`, viền `--color-border`); giữ id `themeToggleBtn`/`themeIcon`, icon render qua `setIcon` (§7) |

### 6.2 Main & state screens

`.study-main` → `.lp-study-main` (`flex:1; display:flex; align-items:center;
justify-content:center; min-height:60vh;`).

`.study-state` → `.lp-study-state`:
```css
.lp-study-state {
  display:flex; flex-direction:column; align-items:center;
  gap: var(--space-4); text-align:center; color: var(--color-text-secondary);
}
.lp-study-state h2 { font-size:24px; font-weight:700; color: var(--color-text-primary); }
.lp-study-state p { font-size:14px; color: var(--color-text-secondary); max-width:420px; line-height:1.5; }
```

Thay `.study-emoji` (🎉/✨ 64px) bằng `.lp-study-state-icon` (vòng tròn 72px,
nền `--color-surface-alt`, chứa icon line-style):
```css
.lp-study-state-icon {
  width:72px; height:72px; border-radius:50%;
  background: var(--color-surface-alt);
  display:flex; align-items:center; justify-content:center;
}
.lp-study-state-icon.is-success { color: var(--color-success); }
.lp-study-state-icon.is-celebrate { color: var(--color-secondary); }
```

- **Loading** (`#loadingState`): bỏ `.spinner` cũ → `.lp-study-state-icon` chứa
  `<span data-icon="loader" data-icon-size="30" class="lp-spin"></span>`, text
  "Đang tải phiên học...".
- **Empty** (`#emptyState`, "all caught up"): icon `check-circle`
  (`.is-success`, size 36), h2 "Đã ôn hết!", p "Không còn thẻ nào đến hạn ôn.
  Lưu thêm từ trên các trang web rồi quay lại nhé." + nút Back.
- **Done** (`#doneState`, "session complete"): icon `award` (`.is-celebrate`,
  size 36), h2 "Hoàn thành phiên học!", dòng thống kê + accuracy badge +
  review log + nút Back (chi tiết §6.3, §6.4).

JS `show(state)` giữ nguyên (chỉ toggle `.hidden` trên 4 phần
`loadingState`/`emptyState`/`doneState`/`exerciseStage`).

### 6.3 Done state — thống kê

| Class cũ | Class mới | Ghi chú |
|---|---|---|
| `.stat-correct` (`#masteredText`) | `.lp-study-stat-correct` | `color: var(--color-success); font-weight:700;` |
| `.stat-wrong` (`#mistakesText`) | `.lp-study-stat-wrong` | `color: var(--color-error); font-weight:700;` |
| `.accuracy` (chứa `#accuracyText`) | `.lp-study-accuracy` | pill: nền `color-mix(in srgb, var(--color-primary) 12%, transparent)`, viền `color-mix(... 30%)`, radius `--radius-pill`, padding `6px 14px`, màu `--color-primary`, font 14px/600; thêm icon `target` (size 14) trước số |

Nội dung text (`x / y mastered · n mistake(s)`, `x% first-try accuracy`) giữ
nguyên do `renderDone()` set `textContent` — chỉ đổi class wrapper.

### 6.4 Review log (`.lp-study-review-log`)

| Class cũ | Class mới | Style chính |
|---|---|---|
| `.review-log` | `.lp-study-review-log` | `width:100%; max-width:560px; max-height:50vh; overflow-y:auto; margin-top: var(--space-2); display:flex; flex-direction:column; gap: var(--space-2); text-align:left;` |
| `.review-row` | `.lp-study-review-row` | nền `--color-surface`, viền `1px solid var(--color-border)`, radius `var(--radius-input)`, padding `10px 14px`, `box-shadow: var(--shadow-card)`; `display:grid; grid-template-columns:28px 1fr auto; gap:10px; align-items:center;` |
| `.review-row.correct` | `.lp-study-review-row.correct` | viền `color-mix(in srgb, var(--color-success) 45%, transparent)` |
| `.review-row.wrong` | `.lp-study-review-row.wrong` | viền `color-mix(in srgb, var(--color-error) 45%, transparent)`; nền `color-mix(in srgb, var(--color-error) 6%, var(--color-surface))` |
| `.review-icon` | `.lp-study-review-icon` | `display:flex; align-items:center; justify-content:center;` — chứa icon `check-circle` (màu `--color-success`) / `x-circle` (màu `--color-error`), size 18 |
| `.review-body` | `.lp-study-review-body` | `min-width:0;` |
| `.review-word` | `.lp-study-review-word` | `font-size:14px; font-weight:700; color: var(--color-text-primary);` |
| `.review-answer` | `.lp-study-review-answer` | `font-size:12px; color: var(--color-text-secondary); margin-top:2px; line-height:1.4; word-break:break-word;` |
| `.review-answer .user-ans` | (giữ tên con `.user-ans`) | `color: var(--color-error); text-decoration:line-through; margin-right:6px;` |
| `.review-answer b` | — | `color: var(--color-text-primary);` |
| `.review-type` | `.lp-study-review-type` | `font-size:10px; text-transform:uppercase; letter-spacing:.06em; color: var(--color-text-secondary); opacity:.7; align-self:start; white-space:nowrap;` |

**JS thay đổi trong `renderReviewLog()`**: đổi `row.className` →
`lp-study-review-row ...`; trong template `innerHTML` đổi `review-icon`/
`review-body`/`review-word`/`review-answer`/`review-type` → các tên `lp-study-*`
trên; thay emoji `${entry.isCorrect ? '✅' : '❌'}` bằng placeholder
`<span data-icon="${entry.isCorrect ? 'check-circle' : 'x-circle'}" data-icon-size="18"></span>`.
Sau khi `reviewLog.appendChild(frag)`, **gọi `renderIcons(reviewLog)`** để render
icon vừa chèn (§8).

### 6.5 Exercise stage & badge

| Class cũ | Class mới | Style chính |
|---|---|---|
| `.exercise-stage` | `.lp-study-stage` | `width:100%; max-width:600px; display:flex; flex-direction:column; gap: var(--space-5); align-items:stretch;` |
| `.exercise-meta` | `.lp-study-meta` | `display:flex; justify-content:center;` |
| `.exercise-type-badge` (`#typeBadge`) | `.lp-study-type-badge` | pill nền `color-mix(in srgb, var(--color-secondary) 14%, transparent)`, viền `color-mix(... 30%)`, màu `--color-secondary`, font 11px/700 uppercase, letter-spacing .08em, padding `5px 12px`, radius `--radius-pill`. Nội dung `TYPE_LABELS` giữ nguyên (textContent) |
| `.exercise-panel` | `.lp-study-panel` | nền `--color-surface`, viền `1px solid var(--color-border)`, radius `--radius-card`, padding `30px 26px`, `box-shadow: var(--shadow-card)`; `display:flex; flex-direction:column; align-items:center; gap: var(--space-4);` (**bỏ `backdrop-filter`**) |

JS `showPanel(name)` giữ nguyên (toggle `.hidden` trên 4 panel
choice/type/fill/listen).

### 6.6 Prompt & speak

| Class cũ | Class mới | Style chính |
|---|---|---|
| `.prompt` | `.lp-study-prompt` | `font-size:13px; color: var(--color-text-secondary); text-transform:uppercase; letter-spacing:.06em; font-weight:600;` |
| `.prompt-word` | `.lp-study-prompt-word` | `display:flex; align-items:center; gap: var(--space-3); font-size:36px; font-weight:700; color: var(--color-text-primary); word-break:break-word; text-align:center; line-height:1.15;` |
| `.speak-inline` (`#choiceSpeak`/`#typeSpeak`) | `.lp-study-speak` | tròn 36px, nền `color-mix(in srgb, var(--color-primary) 12%, transparent)`, viền `color-mix(... 30%)`, màu `--color-primary`; hover → nền đậm hơn + `scale(1.1)`; icon `volume` (size 15) thay 🔊 |
| `.speak-big` (`#listenPlay`) | `.lp-study-speak-big` | padding `16px 26px`, radius `--radius-input`, nền `color-mix(in srgb, var(--color-primary) 12%, transparent)`, viền `color-mix(... 30%)`, màu `--color-primary`, font 15px/600; icon `volume` (size 18) + text "Nghe lại" thay "🔊 Play again" |

### 6.7 Choice grid (choice & listen)

| Class cũ | Class mới | Style chính |
|---|---|---|
| `.choice-grid` (`#choiceGrid`/`#listenGrid`) | `.lp-study-choices` | `display:grid; grid-template-columns:1fr 1fr; gap: var(--space-3); width:100%; margin-top:6px;` |
| `.choice-btn` | `.lp-study-choice` | nền `--color-surface`, viền `1px solid var(--color-border)`, radius `--radius-input`, padding `16px 14px`, màu `--color-text-primary`, font 15px/500, text-align left; `display:flex; align-items:center; gap:10px;`. Hover (chưa disabled) → nền `color-mix(in srgb, var(--color-primary) 8%, transparent)`, viền `--color-primary`, `translateY(-1px)` |
| `.choice-btn.correct` | `.lp-study-choice.correct` | nền `color-mix(in srgb, var(--color-success) 16%, transparent)`, viền `--color-success`, màu `--color-success` |
| `.choice-btn.wrong` | `.lp-study-choice.wrong` | nền `color-mix(in srgb, var(--color-error) 16%, transparent)`, viền `--color-error`, màu `--color-error` |
| `.choice-btn-key` | `.lp-study-choice-key` | ô 22px, nền `--color-surface-alt`, radius 5px, font 11px/700, màu `--color-text-secondary`; phím số 1–4 (keyboard shortcut giữ nguyên) |

**JS thay đổi trong `renderChoiceButtons()`**: đổi `btn.className` →
`lp-study-choice`; trong `innerHTML` đổi `choice-btn-key` → `lp-study-choice-key`.
`onChoicePicked`/`skip`/keyboard `1–4` truy vấn `.choice-btn` → đổi selector
thành `.lp-study-choice` (mọi `querySelectorAll('.choice-btn')`). Logic
add/remove `.correct`/`.wrong` + `disabled` giữ nguyên.

### 6.8 Text input (type & fill) & submit

| Class cũ | Class mới | Style chính |
|---|---|---|
| `.answer-input` (`#typeInput`/`#fillInput`) | `.lp-study-input` | `width:100%; padding:14px 16px; background: var(--color-surface); border:2px solid var(--color-border); border-radius: var(--radius-input); color: var(--color-text-primary); font-family: var(--font-family); font-size:18px; outline:none; text-align:center; transition: border-color .2s, box-shadow .2s;`. Focus → viền `--color-primary` + `box-shadow:0 0 0 4px color-mix(in srgb, var(--color-primary) 14%, transparent)` |
| `.answer-input.correct` | `.lp-study-input.correct` | viền `--color-success` + `box-shadow:0 0 0 4px color-mix(... success 15%)` |
| `.answer-input.wrong` | `.lp-study-input.wrong` | viền `--color-error` + `box-shadow:0 0 0 4px color-mix(... error 15%)` |
| `.submit-btn` (`#typeSubmit`/`#fillSubmit`) | `.lp-btn-primary lp-study-submit` | `lp-study-submit { width:100%; margin-top:4px; }` |

> **Bỏ** rule `:root[data-theme="light"] .answer-input { background: rgba(255,255,255,.7) }`
> cũ — light là default nên nền `--color-surface` đã đúng cho cả 2 theme.

Nút submit text giữ "Check (Enter)" hoặc đổi sang "Kiểm tra (Enter)" (tùy chọn,
chỉ text). JS `submitText()` không đổi (chỉ đổi class add `.correct`/`.wrong`
selector đã khớp).

### 6.9 Fill in the blank

| Class cũ | Class mới | Style chính |
|---|---|---|
| `.fill-sentence` (`#fillSentence`) | `.lp-study-fill` | `font-size:18px; font-style:italic; color: var(--color-text-primary); line-height:1.5; text-align:center; padding:0 8px;` |
| `.fill-sentence .blank` | `.lp-study-fill .blank` | `display:inline-block; min-width:80px; border-bottom:2px solid var(--color-primary); margin:0 4px; padding:0 6px; color: var(--color-primary); font-weight:700;` |
| `.fill-hint` (`#fillHint`) | `.lp-study-fill-hint` | `font-size:13px; color: var(--color-text-secondary);` (`b` → `--color-text-primary`) |

**JS `renderFill()`**: chuỗi `<span class="blank">_____</span>` giữ nguyên class
`blank` (đã định nghĩa dưới `.lp-study-fill .blank`). Không đổi logic mask regex.

### 6.10 Feedback

| Class cũ | Class mới | Style chính |
|---|---|---|
| `.feedback` (`#feedback`) | `.lp-study-feedback` | nền `--color-surface`, viền `1px solid var(--color-border)`, radius `--radius-card`, padding `24px`, `box-shadow: var(--shadow-card)`; `display:flex; flex-direction:column; align-items:center; gap: var(--space-2); text-align:center;` (**bỏ `backdrop-filter`**) |
| `.feedback.correct` | `.lp-study-feedback.correct` | viền `color-mix(in srgb, var(--color-success) 50%, transparent)`, nền `color-mix(in srgb, var(--color-success) 8%, var(--color-surface))` |
| `.feedback.wrong` | `.lp-study-feedback.wrong` | viền `color-mix(in srgb, var(--color-error) 50%, transparent)`, nền `color-mix(in srgb, var(--color-error) 8%, var(--color-surface))` |
| `.feedback-icon` (`#feedbackIcon`) | `.lp-study-feedback-icon` | `display:flex;` — chứa icon `check-circle` (màu `--color-success`) / `x-circle` (màu `--color-error`), size 38 (thay ✅/❌) |
| `.feedback-title` (`#feedbackTitle`) | `.lp-study-feedback-title` | `font-size:20px; font-weight:700; color: var(--color-text-primary);` |
| `.feedback-detail` (`#feedbackDetail`) | `.lp-study-feedback-detail` | `font-size:14px; color: var(--color-text-secondary); line-height:1.5; word-break:break-word;` (`b` → `--color-text-primary`; `.user-ans` → `color: var(--color-error); text-decoration:line-through; margin-right:6px;`) |
| `#continueBtn` | `.lp-btn-primary` | nút "Continue (Enter)" / "Tiếp tục (Enter)" |

**JS `finalize()`**: thay `feedbackIcon.textContent = isCorrect ? '✅' : '❌'`
bằng `setIcon(feedbackIcon, isCorrect ? 'check-circle' : 'x-circle', {size:38})`.
`feedbackDetail.innerHTML` giữ nguyên (`.user-ans`/`b`/`<i>` đã có style). Logic
`sessionLog.push`/`mastered`/`everWrong`/`mistakes`/`commitReview` không đổi.

### 6.11 Skip & primary button

- `.skip-btn` (`#skipBtn`) → `.lp-study-skip`: `align-self:center;
  background:none; border:none; color: var(--color-text-secondary); cursor:
  pointer; font-family: var(--font-family); font-size:13px; padding:8px 16px;
  display:inline-flex; align-items:center; gap:6px; opacity:.75; transition:
  opacity .2s, color .2s;` hover → `opacity:1; color: var(--color-text-primary);`.
  Tùy chọn thêm icon `eye` (size 14) trước text "Skip / Show answer" → "Bỏ qua /
  Hiện đáp án". (Bỏ `text-decoration:underline` cũ; nếu muốn giữ gạch chân thì
  để nguyên — không bắt buộc.)
- `.btn-primary` → `.lp-btn-primary` (copy từ popup/flashcards):
  ```css
  .lp-btn-primary {
    background: var(--gradient-primary); color:#fff; border:none;
    padding:12px 28px; border-radius: var(--radius-input);
    font-family: var(--font-family); font-size:14px; font-weight:600;
    cursor:pointer; margin-top: var(--space-3);
    display:inline-flex; align-items:center; justify-content:center; gap:8px;
    transition: transform .2s, box-shadow .2s, opacity .2s;
  }
  .lp-btn-primary:hover { transform: translateY(-2px); box-shadow: var(--shadow-primary); }
  .lp-btn-primary:disabled { opacity:.5; cursor:not-allowed; transform:none; box-shadow:none; }
  ```
  Áp cho `#backToGridBtn`, `#doneBackBtn`, `#typeSubmit`, `#fillSubmit`,
  `#continueBtn`.

## 7. Theme initialization (`study.js`)

Đảo chiều convention theo các spec settings/flashcards/history (§9 của chúng):

- Thêm `renderIcons();` đầu `DOMContentLoaded` (đặt **trước** mọi thứ khác) để
  render icon tĩnh trong header/state/panel/speak.
- Đổi `updateThemeUI` → `applyTheme`, **light mặc định** (`:root`, không
  attribute), dark = `data-theme="dark"`:
  ```js
  function applyTheme(theme) {
    if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
    setIcon(themeIcon, theme === 'dark' ? 'sun' : 'moon', { size: 16 });
  }
  ```
- Load từ `chrome.storage.local.get('globalTheme')`, **default `'light'`** nếu
  chưa có (thay default theo `prefers-color-scheme` cũ) — đồng bộ với
  popup/settings/flashcards/history.
- Click toggle: `const isDark = document.documentElement.getAttribute('data-theme') === 'dark'; const newTheme = isDark ? 'light' : 'dark';` → lưu + `applyTheme`.
- `chrome.storage.onChanged` listener cho `globalTheme` giữ nguyên, gọi
  `applyTheme(changes.globalTheme.newValue)`.

> Vì study trước đây dùng `data-theme="light"` (dark default), việc đảo chiều
> này bắt buộc để khớp `shared/theme.css` (`:root` = light).

## 8. Render icon cho nội dung sinh động (quan trọng)

`renderReviewLog()` set `innerHTML` chứa `[data-icon]` (check-circle/x-circle)
→ sau `reviewLog.appendChild(frag)` **gọi `renderIcons(reviewLog)`**.

`finalize()` đổi `feedbackIcon` qua `setIcon(...)` (không cần renderIcons riêng).

Icon tĩnh trong HTML (back, speak ×2, speak-big, loader, state icons, skip) do
`renderIcons()` ở đầu `DOMContentLoaded` xử lý — global `renderIcons()` mặc định
quét `document`.

## 9. Bảng hành vi giữ nguyên (`study.js`)

| Hành vi | Thay đổi |
|---|---|
| `init()` / `getFlashcards` + build queue theo `nextReviewAt`/`createdAt` | Không đổi |
| `show()` / `showPanel()` (toggle `.hidden`) | Không đổi |
| `pickType()` (choice/type/fill/listen random) | Không đổi |
| `nextExercise()` / `updateProgress()` | Không đổi (chỉ đổi selector class nếu có) |
| `renderChoice/Type/Fill/Listen` | Đổi class names theo §6; logic mask/distractor/shuffle/focus giữ nguyên |
| `renderChoiceButtons()` | Đổi `btn.className`/`choice-btn-key` → `lp-study-*` |
| `onChoicePicked()` / `submitText()` / `skip` | Đổi selector `.choice-btn` → `.lp-study-choice`; logic chấm điểm giữ nguyên |
| `finalize()` | `setIcon(feedbackIcon, ...)` thay emoji; đổi class feedback; logic log/mastered/commitReview giữ nguyên |
| `commitReview()` → message `reviewCard` + re-queue khi sai | Không đổi |
| `renderDone()` / `renderReviewLog()` | Đổi class + icon (§6.3, §6.4) + `renderIcons(reviewLog)`; số liệu giữ nguyên |
| `pickDistractors/fuzzyMatch/normalize/shuffle/escapeHtml/escapeRegex` | Không đổi |
| `speak()` + 3 nút speak | Không đổi logic; nút đổi sang icon `volume` |
| Keyboard shortcuts (Esc=back, 1–4=choice, Enter/Space=continue) | Không đổi (selector `.choice-btn` → `.lp-study-choice`) |
| `closeBtn`/`backToGridBtn`/`doneBackBtn` (`chrome.tabs.create` + `window.close`) | Không đổi |
| Theme init | Xem §7 |

## 10. Responsive (`@media (max-width: 520px)`)

Giữ breakpoint hiện có, đổi sang token:
- `.lp-study-prompt-word { font-size: 28px; }`
- `.lp-study-choices { grid-template-columns: 1fr; }`
- `.lp-study-panel { padding: 22px 18px; }`

## 11. HTML skeleton (tổng quan)

```html
<head>
  <link rel="stylesheet" href="../../shared/theme.css">
  <link rel="stylesheet" href="study.css">
</head>
<body>
  <div class="lp-study">
    <header class="lp-study-header">
      <button class="lp-study-back" id="closeBtn" title="Về Flashcards">
        <span data-icon="arrow-left" data-icon-size="18"></span>
      </button>
      <div class="lp-study-progress">
        <span class="lp-study-progress-text" id="progressText">0 / 0</span>
        <div class="lp-study-progress-bar"><div class="lp-study-progress-fill" id="progressFill"></div></div>
      </div>
      <button class="lp-study-theme-toggle" id="themeToggleBtn" title="Đổi giao diện sáng/tối">
        <span id="themeIcon"></span>
      </button>
    </header>

    <main class="lp-study-main">
      <div id="loadingState" class="lp-study-state">
        <div class="lp-study-state-icon"><span data-icon="loader" data-icon-size="30" class="lp-spin"></span></div>
        <p>Đang tải phiên học...</p>
      </div>

      <div id="emptyState" class="lp-study-state" hidden>
        <div class="lp-study-state-icon is-success"><span data-icon="check-circle" data-icon-size="36"></span></div>
        <h2>Đã ôn hết!</h2>
        <p>Không còn thẻ nào đến hạn ôn. Lưu thêm từ trên các trang web rồi quay lại nhé.</p>
        <button class="lp-btn-primary" id="backToGridBtn">Về Flashcards</button>
      </div>

      <div id="doneState" class="lp-study-state" hidden>
        <div class="lp-study-state-icon is-celebrate"><span data-icon="award" data-icon-size="36"></span></div>
        <h2>Hoàn thành phiên học!</h2>
        <p>
          <span class="lp-study-stat-correct" id="masteredText">0 / 0</span> đã thuộc
          · <span class="lp-study-stat-wrong" id="mistakesText">0</span> lỗi
        </p>
        <div class="lp-study-accuracy"><span data-icon="target" data-icon-size="14"></span> <span id="accuracyText">0%</span> đúng ngay lần đầu</div>
        <div class="lp-study-review-log" id="reviewLog"></div>
        <button class="lp-btn-primary" id="doneBackBtn">Về Flashcards</button>
      </div>

      <div id="exerciseStage" class="lp-study-stage" hidden>
        <div class="lp-study-meta">
          <span class="lp-study-type-badge" id="typeBadge">—</span>
        </div>

        <div class="lp-study-panel" id="panelChoice" hidden>
          <div class="lp-study-prompt">Chọn bản dịch đúng</div>
          <div class="lp-study-prompt-word">
            <span id="choiceWord"></span>
            <button class="lp-study-speak" id="choiceSpeak" title="Nghe"><span data-icon="volume" data-icon-size="15"></span></button>
          </div>
          <div class="lp-study-choices" id="choiceGrid"></div>
        </div>

        <div class="lp-study-panel" id="panelType" hidden>
          <div class="lp-study-prompt">Gõ bản dịch</div>
          <div class="lp-study-prompt-word">
            <span id="typeWord"></span>
            <button class="lp-study-speak" id="typeSpeak" title="Nghe"><span data-icon="volume" data-icon-size="15"></span></button>
          </div>
          <input type="text" class="lp-study-input" id="typeInput" placeholder="Câu trả lời của bạn..." autocomplete="off" autocapitalize="off" spellcheck="false">
          <button class="lp-btn-primary lp-study-submit" id="typeSubmit">Kiểm tra (Enter)</button>
        </div>

        <div class="lp-study-panel" id="panelFill" hidden>
          <div class="lp-study-prompt">Điền từ còn thiếu</div>
          <div class="lp-study-fill" id="fillSentence"></div>
          <div class="lp-study-fill-hint" id="fillHint"></div>
          <input type="text" class="lp-study-input" id="fillInput" placeholder="Từ còn thiếu..." autocomplete="off" autocapitalize="off" spellcheck="false">
          <button class="lp-btn-primary lp-study-submit" id="fillSubmit">Kiểm tra (Enter)</button>
        </div>

        <div class="lp-study-panel" id="panelListen" hidden>
          <div class="lp-study-prompt">Nghe và chọn từ bạn nghe được</div>
          <button class="lp-study-speak-big" id="listenPlay" title="Phát lại"><span data-icon="volume" data-icon-size="18"></span> Nghe lại</button>
          <div class="lp-study-choices" id="listenGrid"></div>
        </div>

        <div class="lp-study-feedback" id="feedback" hidden>
          <div class="lp-study-feedback-icon" id="feedbackIcon"></div>
          <div class="lp-study-feedback-title" id="feedbackTitle"></div>
          <div class="lp-study-feedback-detail" id="feedbackDetail"></div>
          <button class="lp-btn-primary" id="continueBtn">Tiếp tục (Enter)</button>
        </div>

        <button class="lp-study-skip" id="skipBtn" type="button"><span data-icon="eye" data-icon-size="14"></span> Bỏ qua / Hiện đáp án</button>
      </div>
    </main>
  </div>

  <script src="../../shared/icons.js"></script>
  <script src="study.js"></script>
</body>
```

> Lưu ý markup: `#themeIcon` đổi từ `<svg>` inline sang `<span id="themeIcon">`
> trống — `applyTheme()` sẽ gọi `setIcon(themeIcon, ...)` để bơm icon. Tương tự
> `#feedbackIcon` để trống, set qua `setIcon` trong `finalize()`.

## 12. Tổng kết file cần sửa

1. `shared/icons.js` — thêm 5 icon: `arrow-left`, `check-circle`, `x-circle`,
   `award`, `target` (§4).
2. `pages/flashcards/study.html` — viết lại markup theo §11 (bỏ `flashcards.css`,
   thêm `shared/theme.css` + `shared/icons.js`).
3. `pages/flashcards/study.css` — viết lại hoàn toàn trên token `shared/theme.css`,
   self-contained (copy `.lp-btn-primary`), bỏ mọi rgba/hex hard-code và
   `backdrop-filter` (§5, §6, §10).
4. `pages/flashcards/study.js` — đổi class names / render icon (setIcon +
   renderIcons) / theme init theo §6–§9 — **giữ nguyên 100% logic nghiệp vụ
   SRS/exercise/scoring**.
```
