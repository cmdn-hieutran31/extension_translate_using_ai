# Flashcards Page Redesign — Design Spec

> Tiếp nối `2026-06-13-popup-redesign-design.md` (design system) và
> `2026-06-13-settings-redesign-design.md` (page shell). Áp dụng cho
> `pages/flashcards/flashcards.html`.

## 1. Mục tiêu

- Bỏ theme "Aurora" cũ (animated orbs, glass blur nặng, token riêng
  `--primary`/`--card-bg`/`--accent-*`...) → dùng `shared/theme.css`
  (light-default, dark qua `:root[data-theme="dark"]`).
- Dùng `shared/page.css` cho header + cross-page nav (Settings /
  Flashcards / History) + toast, đồng bộ với `settings.html`.
- Dùng `shared/icons.js` cho toàn bộ icon (bỏ emoji ⭐️🔍🗑🔊📝▲▼ và SVG
  theme icon inline).
- **Giữ nguyên 100% logic nghiệp vụ** trong `flashcards.js`: load cards,
  search/filter, pagination, flip 3D, speak, delete, edit example, dictionary
  drawer (click + swipe), study badge, theme sync.

## 2. Phạm vi thay đổi

| File | Thay đổi |
|---|---|
| `shared/icons.js` | Thêm 8 icon mới (mục 3) |
| `pages/flashcards/flashcards.html` | Viết lại toàn bộ markup theo `lp-page` shell |
| `pages/flashcards/flashcards.css` | Viết lại toàn bộ, dùng token `shared/theme.css` |
| `pages/flashcards/flashcards.js` | Chỉ đổi class names / icon rendering / theme init theo convention mới — **không đổi logic** |

**Ngoài phạm vi:** `study.html`/`study.css`/`study.js`, `history.html`
(redesign riêng ở spec sau, theo note §189 của spec settings).

## 3. Icon mới cần thêm vào `shared/icons.js`

| Tên icon | Dùng cho | Gợi ý path (lucide-style, 24x24, stroke) |
|---|---|---|
| `search` | Ô tìm kiếm | `<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>` |
| `x` | Nút clear search | `<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>` |
| `chevron-left` | Pagination prev | `<polyline points="15 18 9 12 15 6"/>` |
| `chevron-right` | Pagination next | `<polyline points="9 18 15 12 9 6"/>` |
| `edit-3` | Nút sửa example | `<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/>` |
| `inbox` | Empty state | `<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>` |
| `search-x` | No-results state | `<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="8" x2="14" y2="14"/><line x1="14" y1="8" x2="8" y2="14"/>` |
| `book-open` | Dictionary drawer handle | `<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>` |

`chevron-down` đã có sẵn — dùng lại cho mũi tên xổ xuống của dictionary
drawer (xoay 180° qua CSS khi `data-open="true"`, không cần icon riêng cho
chevron-up).

## 4. Page shell (`shared/page.css`)

- `<body class="lp-page">`
- Header logo: `data-icon="languages"`, title "Lingo", subtitle "Flashcards".
- Nav (giống `settings.html`, đổi `.active`):
  - `id="openSettingsBtn"` — icon `settings`, label "Settings"
  - **Flashcards** — `.lp-page-nav-btn.active`, icon `layers`, label "Flashcards", không id/handler (trang hiện tại)
  - `id="openHistoryBtn"` — icon `clock`, label "History"
- `#themeToggleBtn` / `#themeIcon` — giữ nguyên id, theo convention `applyTheme` (mục 9).
- `<main class="lp-page-container is-wide">` — thêm modifier `is-wide`
  (mục 5.1) vì lưới flashcard cần rộng hơn 840px.
- Toast: `<div id="toast" class="lp-toast"><span id="toast-message"></span></div>`
  — **hiện trạng `flashcards.js` không gọi `showToast`/không có `#toast`**,
  nhưng vẫn thêm vào markup để nhất quán page shell (không bắt buộc dùng
  ngay, không ảnh hưởng logic).

## 5. Layout & component specs

### 5.1 `.lp-page-container.is-wide`

Thêm trong `flashcards.css`:

```css
.lp-page-container.is-wide {
  max-width: 1200px;
}
```

### 5.2 Toolbar (`.lp-fc-toolbar`)

Thay cho `#toolbar` cũ. Chứa search box + card count badge + study button,
trên 1 dòng (wrap trên mobile). `display:flex; align-items:center; gap:
var(--space-3); margin-bottom: var(--space-5);` — JS vẫn toggle
`toolbar.style.display = 'flex' | 'none'` không đổi.

- **Search box** `.lp-fc-search` (flex: 1, position: relative):
  - `#searchInput.lp-input` với `padding-left: 40px; padding-right: 40px;`
  - icon trái: `<span class="lp-fc-search-icon" data-icon="search" data-icon-size="16"></span>` — absolute, left 14px, color `--color-text-secondary`
  - `#searchClear` — `.lp-icon-button` nhỏ (28px), absolute right 6px, `data-icon="x" data-icon-size="14"`, `display:none` ban đầu (JS toggle giữ nguyên)
- **Card count badge** `#cardCount.lp-badge.lp-badge-mymemory` (tái dùng
  style badge tròn từ popup — nền `--color-secondary` tint)
- **Study button** `#studyModeBtn.lp-btn-ghost.lp-fc-study-btn`:
  - icon `zap` (size 14) + text "Study" + `#dueBadge.lp-badge.lp-badge-ai`
    (gradient tròn, hiển thị số thẻ due)
  - `display: none` ban đầu — JS (`updateStudyBadge`) giữ nguyên logic
    set `style.display = 'inline-flex' | 'none'`

### 5.3 State screens (`.lp-fc-state`)

Dùng chung cho `#loadingState` / `#emptyState` / `#noResultsState`.

```
.lp-fc-state {
  display: flex; flex-direction: column; align-items: center;
  justify-content: center; text-align: center;
  padding: var(--space-7) var(--space-5);
  gap: var(--space-3);
}
.lp-fc-state-icon {
  width: 64px; height: 64px; border-radius: 50%;
  background: var(--color-surface-alt); color: var(--color-primary);
  display: flex; align-items: center; justify-content: center;
}
.lp-fc-state h2 { font-size: 20px; font-weight: 700; color: var(--color-text-primary); }
.lp-fc-state p { font-size: 14px; color: var(--color-text-secondary); max-width: 420px; }
```

- **Loading**: `.lp-fc-state-icon` chứa `<span data-icon="loader" data-icon-size="28" class="lp-spin"></span>` (dùng animation `.lp-spin` có sẵn trong `shared/theme.css`), text "Đang tải bộ từ vựng..."
- **Empty**: icon `inbox`, h2 "Bộ sưu tập của bạn đang trống", p hướng dẫn lưu từ
- **No results**: icon `search-x`, h2 "Không tìm thấy flashcard nào", p "Thử từ khóa khác."

JS `showState()` chỉ đổi `style.display` giữa `'flex'`/`'none'`/`'grid'` —
không đổi (class `.lp-fc-state` dùng `display:flex` nên khớp).

### 5.4 Flashcard grid (`.lp-fc-grid`)

Thay `.flashcard-grid`:

```css
.lp-fc-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: var(--space-5);
  align-items: start;
}
```

`#flashcardGrid` giữ id, đổi class `flashcard-grid` → `lp-fc-grid`. JS toggle
`style.display = 'grid' | 'none'` không đổi.

### 5.5 Card wrapper & 3D flip (`.lp-fc-card-wrap`, `.lp-fc-card`, ...)

Đổi tên class (giữ nguyên cơ chế 3D — perspective/transform-style/rotateY),
JS phải cập nhật `querySelector`/`classList` cho khớp:

| Class cũ | Class mới | Ghi chú |
|---|---|---|
| `.card-wrapper` | `.lp-fc-card-wrap` | `position: relative; display:flex; flex-direction:column;` + `:has(.lp-fc-dict-drawer[data-open="true"]) { z-index: 100; }` |
| `.flashcard` | `.lp-fc-card` | `height: var(--fc-card-height); perspective: 1500px; cursor: pointer;` |
| `.flashcard-inner` | `.lp-fc-card-inner` | `transform-style: preserve-3d; transition: transform .6s cubic-bezier(.2,.8,.2,1); border-radius: var(--radius-card);` |
| `.flashcard-front` | `.lp-fc-front` | background `var(--color-surface)`, border `1px solid var(--color-border)`, `box-shadow: var(--shadow-card)` |
| `.flashcard-back` | `.lp-fc-back` | background `color-mix(in srgb, var(--color-secondary) 10%, var(--color-surface))`, border `1px solid color-mix(in srgb, var(--color-secondary) 30%, transparent)` |
| `.flipped` | `.is-flipped` | toggle qua `cardEl.classList.toggle('is-flipped')` |

Định nghĩa thêm:
```css
:root { } /* fc-card-height là local var trong flashcards.css, không đưa vào shared/theme.css */
.lp-fc-grid { --fc-card-height: 220px; }
```

Cơ chế ẩn/hiện mặt trước/sau và hover-lift giữ nguyên 100% (chỉ đổi tên
class & dùng token màu thay rgba cứng):
- `.lp-fc-card:hover .lp-fc-card-inner { transform: translateY(-4px); box-shadow: var(--shadow-primary); }`
- `.lp-fc-card.is-flipped .lp-fc-card-inner { transform: rotateY(180deg); }`
- `.lp-fc-card.is-flipped:hover .lp-fc-card-inner { transform: translateY(-4px) rotateY(180deg); }`
- opacity/pointer-events front/back giữ nguyên logic (chỉ đổi selector)

### 5.6 Card content

| Phần | Class mới | Style chính |
|---|---|---|
| Từ (front) | `.lp-fc-word` | `font-size: 26px; font-weight: 700; color: var(--color-text-primary); text-align:center;` |
| Bản dịch (back) | `.lp-fc-translation` | `font-size: 20px; font-weight: 600; color: var(--color-secondary); text-align:center;` |
| Flip hint | `.lp-fc-flip-hint` | `font-size: 11.5px; color: var(--color-text-secondary); position:absolute; bottom: 10px;` — giữ text "Click to flip" |
| Context (nguồn) | `.lp-fc-context` | `font-size: 11.5px; color: var(--color-text-secondary); opacity:.8;` + icon `globe` (size 12) trước hostname |

### 5.7 Card actions (speak / delete)

`.card-actions` → `.lp-fc-actions` (absolute, `top: var(--space-3)`, giữ
`.action-left`/`.action-right` → `.is-left`/`.is-right` với `left/right:
var(--space-3)`).

`.btn-icon` → `.lp-fc-action` (32px, tròn, dựa theo `.lp-icon-button` của
settings nhưng `border-radius: 50%`):
```css
.lp-fc-action {
  width: 32px; height: 32px; border-radius: 50%;
  display:flex; align-items:center; justify-content:center;
  background: var(--color-surface-alt); border: 1px solid var(--color-border);
  color: var(--color-text-secondary); cursor: pointer;
  transition: color .15s, border-color .15s, transform .15s;
}
.lp-fc-action:hover { color: var(--color-primary); border-color: var(--color-primary); transform: scale(1.08); }
.lp-fc-action.is-danger:hover { color: var(--color-error); border-color: var(--color-error); }
```
- Speak button: `data-icon="volume"` (size 15), giữ `data-speak="..."`, JS
  `speakWord()` không đổi.
- Delete button: `.lp-fc-action.is-danger`, `data-icon="trash"` (size 15),
  giữ `data-id="..."`, JS `deleteCard()` không đổi (animation scale/opacity
  giữ nguyên).

### 5.8 Example section (view/edit)

| Class cũ | Class mới |
|---|---|
| `.example-container` | `.lp-fc-example` |
| `.example-view` | `.lp-fc-example-view` |
| `.example-text` | `.lp-fc-example-text` |
| `.no-example` | `.lp-fc-no-example` |
| `.btn-edit-example` | `.lp-fc-edit-btn` |
| `.example-edit` | `.lp-fc-example-edit` |
| `.edit-example-input` | `.lp-input lp-fc-example-input` (tái dùng `.lp-input` của settings cho textarea) |
| `.edit-actions` | `.lp-fc-edit-actions` |
| `.btn-save-example` | `.lp-btn-primary lp-fc-edit-save` (size nhỏ — xem dưới) |
| `.btn-cancel-example` | `.lp-btn-ghost` (tái dùng từ popup) |

```css
.lp-fc-example {
  width: 100%; margin-top: var(--space-3);
  border-top: 1px solid var(--color-border); padding-top: var(--space-3);
}
.lp-fc-example-view { display:flex; align-items:flex-start; gap: var(--space-2); }
.lp-fc-example-text {
  flex:1; font-size: 13px; font-style: italic; color: var(--color-text-secondary);
  line-height: 1.5; text-align:left;
  display:-webkit-box; -webkit-line-clamp:3; line-clamp:3; -webkit-box-orient:vertical; overflow:hidden;
}
.lp-fc-example-text strong {
  color: var(--color-secondary); font-weight: 600;
  background: color-mix(in srgb, var(--color-secondary) 12%, transparent);
  padding: 0 4px; border-radius: 4px;
}
.lp-fc-no-example { color: var(--color-text-secondary); opacity:.7; font-size: 12.5px; }
.lp-fc-edit-btn {
  background:none; border:none; cursor:pointer; padding: 2px;
  color: var(--color-text-secondary); opacity: 0; transition: opacity .2s, color .2s;
}
.lp-fc-card:hover .lp-fc-edit-btn { opacity: .6; }
.lp-fc-edit-btn:hover { opacity: 1; color: var(--color-primary); }
.lp-fc-example-input { height: 64px; resize: none; font-size: 12.5px; margin-bottom: var(--space-2); }
.lp-fc-edit-actions { display:flex; justify-content:flex-end; gap: var(--space-2); }
.lp-fc-edit-save { height: 32px; padding: 0 14px; font-size: 12.5px; }
```

Toàn bộ flow show/hide view↔edit, `escapeHtml`/`escapeRegex`/highlight,
`updateFlashcard` message — **giữ nguyên 100%**, chỉ đổi `querySelector`
class names cho khớp bảng trên.

### 5.9 Dictionary drawer

Tái dùng style dictionary từ popup (`.lp-dict`, `.lp-dict-group`,
`.lp-dict-type`, `.lp-dict-item`, `.lp-dict-badge`, `.lp-dict-related` —
copy các rule này từ `popup.css` sang `flashcards.css`, không sửa
`popup.css`). Thêm phần khung "drawer" riêng cho flashcards:

| Class cũ | Class mới |
|---|---|
| `.dict-drawer` | `.lp-fc-dict-drawer` |
| `.dict-handle` | `.lp-fc-dict-handle` |
| `.dict-handle-icon` | `.lp-fc-dict-chevron` (dùng icon `chevron-down`, không còn ▲▼ text) |
| `.dict-handle-text` | `.lp-fc-dict-label` |
| `.dict-panel` | `.lp-fc-dict-panel` |
| `.dict-panel-inner` | `.lp-dict` (style có sẵn từ popup) |
| `.dict-group` | `.lp-dict-group` |
| `.dict-type-badge` | `.lp-dict-type` |
| `.dict-meanings` | (bỏ — `.lp-dict-group` đã có `display:flex;flex-direction:column;gap`) |
| `.dict-item` | `.lp-dict-item` |
| `.dict-word` | `.lp-dict-badge` |
| `.dict-related` | `.lp-dict-related` |

```css
.lp-fc-dict-drawer {
  position: absolute; top: calc(var(--fc-card-height) - 1px); left:0; right:0; z-index: 50;
  background: var(--color-surface); border: 1px solid var(--color-border); border-top: none;
  border-radius: 0 0 var(--radius-card) var(--radius-card);
  box-shadow: var(--shadow-card); overflow: hidden;
  visibility: hidden; opacity: 0;
  transition: opacity .15s ease 0s, visibility 0s ease .15s;
}
.lp-fc-card-wrap:has(.lp-fc-card.is-flipped) .lp-fc-dict-drawer {
  visibility: visible; opacity: 1;
  transition: opacity .3s cubic-bezier(.4,0,.2,1) .6s, visibility 0s ease .6s;
}
.lp-fc-dict-handle {
  display:flex; align-items:center; justify-content:center; gap: var(--space-2);
  padding: var(--space-2) var(--space-4); cursor:pointer; user-select:none;
  background: var(--color-surface-alt); border-top: 1px solid var(--color-border);
  transition: background .2s;
}
.lp-fc-dict-handle:hover { background: var(--color-border); }
.lp-fc-dict-label { font-size: 11px; font-weight: 700; color: var(--color-secondary); text-transform:uppercase; letter-spacing:.08em; }
.lp-fc-dict-chevron { color: var(--color-secondary); transition: transform .4s cubic-bezier(.175,.885,.32,1.275); }
.lp-fc-dict-drawer[data-open="true"] .lp-fc-dict-chevron { transform: rotate(180deg); }
.lp-fc-dict-panel { max-height: 0; overflow: hidden; transition: max-height .5s cubic-bezier(.4,0,.2,1); }
.lp-fc-dict-drawer[data-open="true"] .lp-fc-dict-panel { max-height: 280px; overflow-y: auto; }
```

Khi flipped, front/back card bo góc trên (`border-radius: var(--radius-card)
var(--radius-card) 0 0`) — giữ logic `:has(.lp-fc-card.is-flipped)
.lp-fc-front, ... .lp-fc-back { border-radius: ... }`.

**JS thay đổi liên quan** (chỉ ở phần build markup + toggle, không đổi
flow):
- Bỏ dòng `handleIcon.textContent = isOpen ? '▲' : '▼'` (cả 2 chỗ — click
  handle và swipe gesture) vì chevron giờ tự xoay theo CSS
  `[data-open="true"]`.
- `buildDictionaryHtml()`: đổi class `dict-group`→`lp-dict-group`,
  `dict-type-badge`→`lp-dict-type`, bỏ wrapper `dict-meanings` (render
  `.lp-dict-item` trực tiếp trong `.lp-dict-group`), `dict-item`→`lp-dict-item`,
  `dict-word`→`lp-dict-badge`, `dict-related`→`lp-dict-related`.
- Handle markup: `<span class="lp-fc-dict-chevron" data-icon="chevron-down" data-icon-size="14"></span><span class="lp-fc-dict-label">Dictionary</span>` (thêm `data-icon="book-open"` phía trước label nếu muốn — tùy chọn, không bắt buộc).
- Sau khi set `wrapper.innerHTML = ...`, gọi `renderIcons(wrapper)` để render
  icon vừa chèn (xem mục 10).

### 5.10 Pagination (`.lp-fc-pagination`)

| Class cũ | Class mới |
|---|---|
| `.pagination` | `.lp-fc-pagination` |
| `.page-btn` | `.lp-fc-page-btn` |
| `.page-indicator` | `.lp-fc-page-indicator` |

```css
.lp-fc-pagination { display:flex; align-items:center; justify-content:center; gap: var(--space-3); margin: var(--space-6) 0; }
.lp-fc-page-btn {
  width: 38px; height: 38px; border-radius: 50%;
  border: 1px solid var(--color-border); background: var(--color-surface);
  color: var(--color-text-primary); display:flex; align-items:center; justify-content:center;
  cursor:pointer; transition: background .15s, border-color .15s, transform .15s;
}
.lp-fc-page-btn:hover:not(:disabled) { background: var(--color-surface-alt); border-color: var(--color-primary); color: var(--color-primary); transform: translateY(-1px); }
.lp-fc-page-btn:disabled { opacity: .4; cursor: not-allowed; }
.lp-fc-page-indicator {
  font-size: 12.5px; font-weight: 600; color: var(--color-text-secondary);
  background: var(--color-surface-alt); border: 1px solid var(--color-border);
  padding: 6px 14px; border-radius: var(--radius-pill); min-width: 100px; text-align:center;
}
```

`prevPageBtn`/`nextPageBtn` đổi icon từ text `‹`/`›` → `data-icon="chevron-left"`/`data-icon="chevron-right"` (size 16). JS logic disable/scroll giữ nguyên.

## 6. HTML skeleton (tổng quan)

```html
<body class="lp-page">
  <header class="lp-page-header"> ... (giống settings.html, subtitle "Flashcards", nav .active = Flashcards) ... </header>

  <main class="lp-page-container is-wide">
    <div class="lp-fc-toolbar" id="toolbar" style="display:none;">
      <div class="lp-fc-search">
        <span class="lp-fc-search-icon" data-icon="search" data-icon-size="16"></span>
        <input type="text" id="searchInput" class="lp-input" placeholder="..." autocomplete="off">
        <button class="lp-icon-button lp-fc-search-clear" id="searchClear" style="display:none;">
          <span data-icon="x" data-icon-size="14"></span>
        </button>
      </div>
      <span id="cardCount" class="lp-badge lp-badge-mymemory">0 cards</span>
      <button class="lp-btn-ghost lp-fc-study-btn" id="studyModeBtn" style="display:none;">
        <span data-icon="zap" data-icon-size="14"></span> Study
        <span id="dueBadge" class="lp-badge lp-badge-ai">0</span>
      </button>
    </div>

    <div id="loadingState" class="lp-fc-state"> ... </div>
    <div id="emptyState" class="lp-fc-state" style="display:none;"> ... </div>
    <div id="noResultsState" class="lp-fc-state" style="display:none;"> ... </div>

    <div id="flashcardGrid" class="lp-fc-grid" style="display:none;"></div>

    <div class="lp-fc-pagination" id="pagination" style="display:none;">
      <button class="lp-fc-page-btn" id="prevPageBtn"><span data-icon="chevron-left" data-icon-size="16"></span></button>
      <span class="lp-fc-page-indicator" id="pageIndicator">Page 1 / 1</span>
      <button class="lp-fc-page-btn" id="nextPageBtn"><span data-icon="chevron-right" data-icon-size="16"></span></button>
    </div>
  </main>

  <div id="toast" class="lp-toast"><span id="toast-message"></span></div>

  <script src="../../shared/icons.js"></script>
  <script src="flashcards.js"></script>
</body>
```

Per-card template (trong `renderCards()`):

```html
<div class="lp-fc-card-wrap">
  <div class="lp-fc-card">
    <div class="lp-fc-card-inner">
      <div class="lp-fc-front">
        <div class="lp-fc-actions is-right">
          <button class="lp-fc-action speak" data-speak="...">
            <span data-icon="volume" data-icon-size="15"></span>
          </button>
        </div>
        <div class="lp-fc-word">...</div>
        <div class="lp-fc-example"> ... </div>
        <div class="lp-fc-context"> ... </div>
        <div class="lp-fc-flip-hint">Click to flip</div>
      </div>
      <div class="lp-fc-back">
        <div class="lp-fc-actions is-left">
          <button class="lp-fc-action is-danger delete" data-id="...">
            <span data-icon="trash" data-icon-size="15"></span>
          </button>
        </div>
        <div class="lp-fc-translation">...</div>
        <div class="lp-fc-flip-hint">Click to flip</div>
      </div>
    </div>
  </div>
  <!-- dict drawer if hasDictionary -->
</div>
```

## 7. Bảng hành vi giữ nguyên (`flashcards.js`)

| Hành vi | Thay đổi |
|---|---|
| `loadCards()` / `getFlashcards` message | Không đổi |
| `applyFilterAndRender()` / search filter | Không đổi |
| `updateCountBadge()` | Không đổi (chỉ đổi class hiển thị badge trong HTML) |
| `updateStudyBadge()` (`style.display`) | Không đổi |
| `buildDictionaryHtml()` | Đổi class names theo §5.9, không đổi cấu trúc dữ liệu |
| Flip logic (`classList.toggle`) | Đổi `'flipped'` → `'is-flipped'`, đổi selector `.flashcard`→`.lp-fc-card` |
| Speak / Delete | Đổi selector class, giữ logic `speechSynthesis`/`deleteFlashcard` |
| Edit example (view/edit/save/cancel) | Đổi selector class theo §5.8, giữ `updateFlashcard` + highlight regex |
| Dictionary drawer toggle (click + swipe) | Bỏ `textContent` ▲▼, đổi selector, gọi `renderIcons(wrapper)` sau khi set `innerHTML` |
| Pagination (`prevPageBtn`/`nextPageBtn`) | Không đổi logic, chỉ đổi icon (text → `data-icon`) |
| Cross-nav (`openHistoryBtn`/`openSettingsBtn`/`studyModeBtn`) | Không đổi |
| Theme init | Xem mục 9 |

## 8. Responsive (`@media (max-width: 640px)`)

- `.lp-fc-grid { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: var(--space-4); }`
- `.lp-fc-toolbar { flex-wrap: wrap; }` — search full width, badge + study
  button xuống dòng dưới.
- `.lp-fc-grid { --fc-card-height: 200px; }`

(`.lp-page-nav-btn-label` ẩn / padding giảm đã xử lý sẵn trong
`shared/page.css`.)

## 9. Theme initialization (`flashcards.js`)

Giống `settings.js` đã làm:
- Thêm `renderIcons();` đầu `DOMContentLoaded` (đặt trước mọi thứ khác).
- Đổi `updateThemeUI` → `applyTheme`, convention `data-theme="dark"` (light
  là default), `setIcon(themeIcon, 'sun'|'moon', {size:16})`.
- Gọi `applyTheme(...)` (load từ `chrome.storage.local.get('globalTheme')`)
  **sau** `renderIcons()` trong `DOMContentLoaded` — không để ở top-level
  script nữa.
- `chrome.storage.onChanged` listener cho `globalTheme` giữ nguyên, gọi
  `applyTheme`.

## 10. Render icon cho nội dung sinh động (quan trọng)

`renderCards()` và `buildDictionaryHtml()` set `innerHTML` chứa
`[data-icon]` placeholders (speak/delete/search-trong-card không có, nhưng
dict chevron có). Sau khi `wrapper.innerHTML = ...`, **phải gọi
`renderIcons(wrapper)`** để các icon trong card (speak, delete, dict
chevron, globe trong context) được render — global `renderIcons()` ở
`shared/icons.js` nhận `root` tùy chỉnh, mặc định là `document`.

## 11. Tổng kết file cần sửa

1. `shared/icons.js` — thêm 8 icon (mục 3)
2. `pages/flashcards/flashcards.html` — viết lại (mục 4, 6)
3. `pages/flashcards/flashcards.css` — viết lại hoàn toàn theo token (mục 5)
4. `pages/flashcards/flashcards.js` — đổi class names/icon rendering/theme
   init theo mục 7, 9, 10 — **giữ nguyên mọi logic nghiệp vụ**
