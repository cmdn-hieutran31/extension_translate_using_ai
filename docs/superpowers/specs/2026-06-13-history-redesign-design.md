# History Page Redesign — Design Spec

> Tiếp nối `2026-06-13-popup-redesign-design.md` (design system),
> `2026-06-13-settings-redesign-design.md` (page shell) và
> `2026-06-13-flashcards-redesign-design.md`. Áp dụng cho
> `pages/history/history.html`.

## 1. Mục tiêu

- Bỏ theme "Aurora" cũ của `history.css` (token riêng `--primary`/`--card-bg`/
  `--glass-*`/`--accent`, dark mặc định, animated orbs `body::before/after`,
  `backdrop-filter` nặng) → dùng `shared/theme.css` (light-default, dark qua
  `:root[data-theme="dark"]`).
- Dùng `shared/page.css` cho header + cross-page nav (Settings / Flashcards /
  History) + toast, đồng bộ với `settings.html` và `flashcards.html`.
- Dùng `shared/icons.js` cho toàn bộ icon (bỏ emoji 🕐🔍🗑️⭐️⚙️📥× và SVG
  theme icon inline).
- **Giữ nguyên 100% logic nghiệp vụ** trong `history.js`: load history,
  search/filter theo nguồn, group theo ngày, pagination, click-to-expand,
  delete, clear all, export CSV/JSON, theme sync.

## 2. Phạm vi thay đổi

| File | Thay đổi |
|---|---|
| `shared/icons.js` | Thêm 1 icon mới `download` (mục 3) |
| `pages/history/history.html` | Viết lại toàn bộ markup theo `lp-page` shell |
| `pages/history/history.css` | Viết lại toàn bộ, dùng token `shared/theme.css` |
| `pages/history/history.js` | Đổi class names / icon rendering / theme init / thêm `showToast` — **không đổi logic nghiệp vụ** |

**Ngoài phạm vi:** `src/content.js`, `landing/`, `pages/popup/`,
`pages/settings/`, `pages/flashcards/` (+ `study.html`) — đã hoặc sẽ xử lý ở
spec riêng.

## 3. Icon mới cần thêm vào `shared/icons.js`

| Tên icon | Dùng cho | Path (lucide-style, 24x24, stroke) |
|---|---|---|
| `download` | Nút Export | `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>` |

**Icon tái dùng từ bộ hiện có:** `languages` (logo), `sun`/`moon` (theme
toggle), `settings`/`layers`/`clock` (page nav), `search` (ô tìm kiếm), `x`
(clear search), `trash` (clear all + xoá entry), `globe` (hostname trong
entry), `clock` (empty state), `search-x` (no-results state), `loader`
(loading state, class `lp-spin`), `chevron-left`/`chevron-right`
(pagination).

## 4. Page shell (`shared/page.css`)

- `<body class="lp-page">`
- Header logo: `data-icon="languages"`, title "Lingo", subtitle "Lịch sử".
- Nav (giống `settings.html`/`flashcards.html`, đổi `.active`):
  - `id="openSettingsBtn"` — icon `settings`, label "Settings"
  - `id="openFlashcardsBtn"` — icon `layers`, label "Flashcards"
  - **History** — `.lp-page-nav-btn.active`, icon `clock`, label "History",
    không id/handler (trang hiện tại)
- `#themeToggleBtn` / `#themeIcon` — giữ nguyên id, theo convention
  `applyTheme` (mục 9).
- `<main class="lp-page-container">` — **không** dùng modifier `is-wide`
  (danh sách history là 1 cột, max-width 840px mặc định là đủ; giữ giống
  settings).
- Toast: `<div id="toast" class="lp-toast"><span id="toast-message"></span></div>`
  — **mới dùng thật** ở history (xoá / clear all / export), xem mục 5.6 + 9.

> Lưu ý: Export menu + Clear All **không** đặt trong page header. Theo quyết
> định thiết kế, page header chỉ chứa logo + nav + theme toggle (đồng bộ
> tuyệt đối với settings/flashcards); các action riêng của history nằm trong
> toolbar (mục 5.2).

## 5. Layout & component specs

> Quy ước đặt tên: prefix `lp-hist-*` cho thành phần riêng của trang history,
> song song với `lp-fc-*` của flashcards. Các primitive dùng chung
> (`.lp-input`, `.lp-badge*`, `.lp-btn-ghost`, `.lp-icon-button`) được **copy
> vào `history.css`** theo đúng tiền lệ flashcards.css/settings.css (mỗi trang
> tự khai báo, không tách ra shared) — giữ `popup.css` không đổi.

### 5.1 Container

`.lp-page-container` (max-width 840px từ `shared/page.css`) chứa, từ trên
xuống: toolbar → state screens / list → pagination. `display:flex;
flex-direction:column; gap: var(--space-5);`.

### 5.2 Toolbar (`.lp-hist-toolbar`)

Thay cho `#toolbar` cũ. Bố cục **2 hàng** (`display:flex;
flex-direction:column; gap: var(--space-3);`). JS giữ
`toolbar.style.display = 'flex' | 'none'` không đổi (container vẫn là flex).

**Hàng 1** `.lp-hist-toolbar-row` (`display:flex; align-items:center; gap:
var(--space-3);`):

- **Search box** `.lp-hist-search` (flex: 1, position: relative):
  - `#searchInput.lp-input` với `padding-left: 40px; padding-right: 40px;`
  - icon trái: `<span class="lp-hist-search-icon" data-icon="search" data-icon-size="16"></span>` — absolute, left 14px, color `--color-text-secondary`
  - `#searchClear.lp-hist-search-clear` — nút tròn 24px, absolute right 8px, `data-icon="x" data-icon-size="14"`, `display:none` ban đầu (JS toggle giữ nguyên); hover → tint `--color-error`.
- **Export** `.lp-hist-export` (position: relative):
  - `#exportBtn.lp-btn-ghost` — icon `download` (size 14) + text "Export",
    `aria-haspopup`/`aria-expanded` giữ nguyên.
  - `#exportMenu.lp-hist-export-menu` — dropdown: `position:absolute; top: calc(100% + 6px); right:0;` nền `--color-surface`, viền `--color-border`, radius `var(--radius-input)`, `box-shadow: var(--shadow-card)`, padding 6px. 2 nút `[data-format="csv"]` / `[data-format="json"]` (text 13px, radius 8px, hover nền `--color-surface-alt`). Giữ thuộc tính `hidden` để JS toggle.
- **Clear All** `#clearAllBtn.lp-icon-button.is-danger` — nút icon vuông
  (38px, radius `--radius-input`), icon `trash` (size 16), hover → màu/viền
  `--color-error`.

**Hàng 2** `.lp-hist-toolbar-row`:

- **Filter segmented pill** `.lp-hist-filter` (`#filterChips`, giữ id +
  `role="tablist"`): container nền `--color-surface-alt`, radius
  `var(--radius-pill)`, padding 5px, `display:flex; gap:4px;`. 4 nút
  `.lp-hist-filter-btn` (giữ `data-source="all|ai|mymemory|google_dict"`):
  font 12.5px/600, padding `7px 14px`, radius pill, màu
  `--color-text-secondary`. **Active** (`.active`): nền `--gradient-primary`,
  chữ trắng, `box-shadow: var(--shadow-primary)`. Hover (không active): màu
  `--color-text-primary`.
- **Count badge** `#historyCount.lp-badge.lp-badge-mymemory` — đẩy phải bằng
  `margin-left:auto`. Giữ nội dung text từ `updateCountBadge()`.

### 5.3 State screens (`.lp-hist-state`)

Dùng chung cho `#loadingState` / `#emptyState` / `#noResultsState`. Copy
pattern `.lp-fc-state` của flashcards:

```css
.lp-hist-state {
  display: flex; flex-direction: column; align-items: center;
  justify-content: center; text-align: center;
  padding: var(--space-7) var(--space-5); gap: var(--space-3);
}
.lp-hist-state-icon {
  width: 64px; height: 64px; border-radius: 50%;
  background: var(--color-surface-alt); color: var(--color-primary);
  display: flex; align-items: center; justify-content: center;
}
.lp-hist-state h2 { font-size: 20px; font-weight: 700; color: var(--color-text-primary); }
.lp-hist-state p { font-size: 14px; color: var(--color-text-secondary); max-width: 360px; }
```

- **Loading**: `.lp-hist-state-icon` chứa `<span data-icon="loader" data-icon-size="28" data-icon-class="lp-spin"></span>` (bỏ `.spinner` CSS cũ + keyframes `spin`), text "Đang tải lịch sử...".
- **Empty**: icon `clock`, h2 "Chưa có lịch sử dịch", p "Dịch văn bản trên bất kỳ trang web nào, lịch sử sẽ xuất hiện ở đây."
- **No results**: icon `search-x`, h2 "Không có kết quả phù hợp", p "Thử một từ khóa khác."

JS `showState()` chỉ đổi `style.display` giữa `'flex'`/`'none'` — không đổi
(class `.lp-hist-state` dùng `display:flex` nên khớp; với state `'list'` thì
hiện `#historyList`).

### 5.4 History list & group (`.lp-hist-list`)

| Class cũ | Class mới | Style chính |
|---|---|---|
| `.history-list` | `.lp-hist-list` | `display:flex; flex-direction:column; gap: var(--space-6);` |
| `.history-group` | `.lp-hist-group` | — |
| `.history-group-label` | `.lp-hist-group-label` | `font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:.08em; color: var(--color-text-secondary); margin-bottom: var(--space-3); padding-left: 4px;` |
| `.history-group-entries` | `.lp-hist-group-entries` | `display:flex; flex-direction:column; gap: var(--space-2);` |

Group theo ngày (Today/Yesterday/...) giữ nguyên logic `groupByDate()`.

### 5.5 Entry card (`.lp-hist-entry`)

**Bỏ chấm màu nguồn** (`.entry-source-dot` + các class `.dot-*` + hàm
`getSourceClass`). Nguồn chỉ còn thể hiện qua badge chữ trong meta.

| Class cũ | Class mới | Style chính |
|---|---|---|
| `.history-entry` | `.lp-hist-entry` | nền `--color-surface`, viền `1px solid var(--color-border)`, radius `var(--radius-input)`, padding `14px 16px`, `box-shadow: var(--shadow-card)`; `display:flex; align-items:flex-start; gap: var(--space-3);` |
| `.entry-body` | `.lp-hist-entry-body` | `flex:1; min-width:0;` |
| `.entry-original` | `.lp-hist-entry-original` | 14px/600, `--color-text-primary`, truncate 1 dòng (giữ data-full/data-short) |
| `.entry-translation` | `.lp-hist-entry-translation` | 13px, `--color-text-secondary`, truncate 1 dòng |
| `.entry-meta` | `.lp-hist-entry-meta` | `display:flex; align-items:center; gap: var(--space-2); margin-top: var(--space-2); flex-wrap:wrap;` |
| `.entry-url` | `.lp-hist-entry-url` | 11px, `--color-text-secondary`, truncate, max-width 200px; thêm icon `globe` (size 12) trước hostname |
| `.entry-time` | `.lp-hist-entry-time` | 11px, `--color-text-secondary`, opacity .7 |
| `.entry-expand-hint` | `.lp-hist-entry-hint` | 10px, `--color-primary`, `margin-left:auto`, opacity .7 (→ 1 khi hover entry) |
| `.entry-delete` | `.lp-hist-entry-delete` | nút icon `trash` (size 15), `background:none; border:none;`, opacity 0 → .5 khi hover entry, hover nút → opacity 1 + màu `--color-error` |

- **Badge nguồn** trong meta: `.lp-badge` + `.lp-badge-ai` / `.lp-badge-mymemory`
  / `.lp-badge-google` (tái dùng style từ popup, copy vào history.css):
  - `ai` → nền `--gradient-primary`, chữ trắng (label "Gemini AI").
  - `mymemory` → tint `--color-secondary` (label "MyMemory").
  - `google_dict` → nền `--color-surface-alt`, chữ `--color-text-secondary`
    (label "Google").
  - nguồn khác/unknown → `.lp-badge` mặc định (label = source hoặc "Unknown").
- **Hover entry**: `transform: translateY(-1px); box-shadow:` đậm hơn nhẹ
  (dùng `--shadow-primary` hoặc shadow-card mạnh hơn — giữ cảm giác nổi).
- **Click-to-expand** (entry dài > 80 ký tự): giữ nguyên logic toggle
  `.expanded` (đổi class `.history-entry.expanded` → `.lp-hist-entry.expanded`),
  `data-full`/`data-short`, đổi text hint "Click to expand"/"Click to
  collapse". `cursor:pointer` chỉ khi entry dài (giữ nguyên).

### 5.6 Toast (`.lp-toast`)

Dùng style `.lp-toast` có sẵn trong `shared/page.css` (nền `--color-surface`,
viền trái 4px `--color-success`/`--color-error`). Markup:
`<div id="toast" class="lp-toast"><span id="toast-message"></span></div>`.

Thêm hàm `showToast(message, type='success')` trong `history.js`: set
`#toast-message` textContent, thêm class `show` + `success`/`error`,
`setTimeout` 3000ms gỡ class `show`. Gọi khi:
- Xoá 1 entry → "Đã xoá khỏi lịch sử".
- Clear all → "Đã xoá toàn bộ lịch sử".
- Export → "Đã export {CSV|JSON}".

### 5.7 Pagination (`.lp-hist-pagination`)

Copy pattern `.lp-fc-pagination` của flashcards:

| Class cũ | Class mới |
|---|---|
| `.pagination` | `.lp-hist-pagination` |
| `.page-btn` | `.lp-hist-page-btn` |
| `.page-indicator` | `.lp-hist-page-indicator` |

```css
.lp-hist-pagination { display:flex; align-items:center; justify-content:center; gap: var(--space-3); margin: var(--space-6) 0; }
.lp-hist-page-btn {
  width: 38px; height: 38px; border-radius: 50%;
  border: 1px solid var(--color-border); background: var(--color-surface);
  color: var(--color-text-primary); display:flex; align-items:center; justify-content:center;
  cursor:pointer; transition: background .15s, border-color .15s, color .15s, transform .15s;
}
.lp-hist-page-btn:hover:not(:disabled) { background: var(--color-surface-alt); border-color: var(--color-primary); color: var(--color-primary); transform: translateY(-1px); }
.lp-hist-page-btn:disabled { opacity:.4; cursor:not-allowed; }
.lp-hist-page-indicator {
  font-size:12.5px; font-weight:600; color: var(--color-text-secondary);
  background: var(--color-surface-alt); border:1px solid var(--color-border);
  padding:6px 14px; border-radius: var(--radius-pill); min-width:100px; text-align:center;
}
```

`prevPageBtn`/`nextPageBtn` đổi icon text `‹`/`›` →
`data-icon="chevron-left"`/`data-icon="chevron-right"` (size 16). JS logic
disable/scroll giữ nguyên.

### 5.8 Primitive dùng chung (copy vào `history.css`)

Theo tiền lệ flashcards.css, copy các rule sau (không sửa nguồn gốc):
- `.lp-input` (+ `:focus`, `::placeholder`) — từ flashcards.css §form.
- `.lp-badge` + `.lp-badge-ai` / `.lp-badge-mymemory` / `.lp-badge-google` —
  từ popup.css.
- `.lp-btn-ghost` (+ `:hover`) — từ flashcards.css.
- `.lp-icon-button` (nút icon vuông, dùng cho Clear All) + biến thể
  `.is-danger` — dựa theo `.lp-fc-action`/icon button của settings nhưng
  `border-radius: var(--radius-input)`:
  ```css
  .lp-icon-button {
    width: 38px; height: 38px; border-radius: var(--radius-input);
    display:flex; align-items:center; justify-content:center;
    background: var(--color-surface); border: 1px solid var(--color-border);
    color: var(--color-text-secondary); cursor:pointer;
    transition: color .15s, border-color .15s, background .15s;
  }
  .lp-icon-button:hover { color: var(--color-primary); border-color: var(--color-primary); }
  .lp-icon-button.is-danger:hover { color: var(--color-error); border-color: var(--color-error); background: color-mix(in srgb, var(--color-error) 10%, transparent); }
  ```

## 6. HTML skeleton (tổng quan)

```html
<body class="lp-page">
  <header class="lp-page-header"> ... (giống settings/flashcards, subtitle "Lịch sử", nav .active = History) ... </header>

  <main class="lp-page-container">
    <div class="lp-hist-toolbar" id="toolbar" style="display:none;">
      <div class="lp-hist-toolbar-row">
        <div class="lp-hist-search">
          <span class="lp-hist-search-icon" data-icon="search" data-icon-size="16"></span>
          <input type="text" id="searchInput" class="lp-input" placeholder="Tìm theo văn bản gốc, bản dịch hoặc website..." autocomplete="off">
          <button class="lp-hist-search-clear" id="searchClear" type="button" title="Xóa" style="display:none;">
            <span data-icon="x" data-icon-size="14"></span>
          </button>
        </div>
        <div class="lp-hist-export">
          <button class="lp-btn-ghost" id="exportBtn" type="button" aria-haspopup="true" aria-expanded="false">
            <span data-icon="download" data-icon-size="14"></span> Export
          </button>
          <div class="lp-hist-export-menu" id="exportMenu" hidden>
            <button type="button" data-format="csv">Export CSV</button>
            <button type="button" data-format="json">Export JSON</button>
          </div>
        </div>
        <button class="lp-icon-button is-danger" id="clearAllBtn" type="button" title="Xoá toàn bộ lịch sử">
          <span data-icon="trash" data-icon-size="16"></span>
        </button>
      </div>
      <div class="lp-hist-toolbar-row">
        <div class="lp-hist-filter" id="filterChips" role="tablist" aria-label="Lọc theo nguồn">
          <button class="lp-hist-filter-btn active" data-source="all" type="button">Tất cả</button>
          <button class="lp-hist-filter-btn" data-source="ai" type="button">AI</button>
          <button class="lp-hist-filter-btn" data-source="mymemory" type="button">MyMemory</button>
          <button class="lp-hist-filter-btn" data-source="google_dict" type="button">Google</button>
        </div>
        <span id="historyCount" class="lp-badge lp-badge-mymemory">0 entries</span>
      </div>
    </div>

    <div id="loadingState" class="lp-hist-state">
      <div class="lp-hist-state-icon"><span data-icon="loader" data-icon-size="28" data-icon-class="lp-spin"></span></div>
      <p>Đang tải lịch sử...</p>
    </div>
    <div id="emptyState" class="lp-hist-state" style="display:none;"> ... icon clock ... </div>
    <div id="noResultsState" class="lp-hist-state" style="display:none;"> ... icon search-x ... </div>

    <div id="historyList" class="lp-hist-list" style="display:none;"></div>

    <div class="lp-hist-pagination" id="pagination" style="display:none;">
      <button class="lp-hist-page-btn" id="prevPageBtn" type="button"><span data-icon="chevron-left" data-icon-size="16"></span></button>
      <span class="lp-hist-page-indicator" id="pageIndicator">Page 1 / 1</span>
      <button class="lp-hist-page-btn" id="nextPageBtn" type="button"><span data-icon="chevron-right" data-icon-size="16"></span></button>
    </div>
  </main>

  <div id="toast" class="lp-toast"><span id="toast-message"></span></div>

  <script src="../../shared/icons.js"></script>
  <script src="history.js"></script>
</body>
```

Per-entry template (trong `buildEntryEl()`, sau khi set `innerHTML` gọi
`renderIcons(el)`):

```html
<div class="lp-hist-entry-body">
  <div class="lp-hist-entry-original" data-full="..." data-short="...">...</div>
  <div class="lp-hist-entry-translation" data-full="→ ..." data-short="→ ...">→ ...</div>
  <div class="lp-hist-entry-meta">
    <span class="lp-badge {badgeClass}">{badgeLabel}</span>
    <span class="lp-hist-entry-url" title="..."><span data-icon="globe" data-icon-size="12"></span> {hostname}</span>
    <span class="lp-hist-entry-time">{timeStr}</span>
    {isLong ? '<span class="lp-hist-entry-hint">Click to expand</span>' : ''}
  </div>
</div>
<button class="lp-hist-entry-delete" type="button" title="Xoá"><span data-icon="trash" data-icon-size="15"></span></button>
```

## 7. Bảng hành vi giữ nguyên (`history.js`)

| Hành vi | Thay đổi |
|---|---|
| `loadHistory()` / `getHistory` message | Không đổi |
| `applyFilterAndRender()` / search + source filter | Không đổi logic; `toolbar.style.display='flex'` (toolbar là flex column) |
| `updateCountBadge()` | Không đổi (chỉ đổi class badge trong HTML) |
| `groupByDate()` | Không đổi |
| `renderHistoryItems()` | Đổi class group/list names (§5.4); gọi `renderIcons` qua `buildEntryEl` |
| `buildEntryEl()` | Bỏ `entry-source-dot` + `getSourceClass`; đổi class `entry-*` → `lp-hist-entry-*`; nút xoá + globe + (badge) render qua icon; **gọi `renderIcons(el)`** sau khi set `innerHTML`. Click-to-expand giữ logic |
| `getBadgeClass()`/`getBadgeLabel()` | Mapping class → `lp-badge-ai`/`-mymemory`/`-google`; label giữ nguyên |
| `getSourceClass()` | **Xoá** (không còn dot) |
| `deleteEntry()` | Giữ logic + animation; thêm `showToast('Đã xoá khỏi lịch sử')` |
| `clearAllBtn` | Giữ `confirm()` + `clearHistory`; thêm `showToast('Đã xoá toàn bộ lịch sử')` |
| Search input / `searchClear` | Không đổi (đổi selector clear button class) |
| Filter chips → segmented pill | Đổi selector `.filter-chip` → `.lp-hist-filter-btn`, giữ `data-source` + toggle `.active` + `currentSourceFilter` |
| Export menu + `exportHistory()` | Không đổi logic; đổi class menu; thêm `showToast` khi export xong |
| Pagination (`prevPageBtn`/`nextPageBtn`) | Không đổi logic, chỉ đổi icon (text → `data-icon`) |
| `showState()` | Đổi selector `.state-container` → `.lp-hist-state`; logic giữ nguyên (chỉ `flex`/`none`) |
| Cross-nav (`openSettingsBtn`/`openFlashcardsBtn`) | Không đổi `chrome.tabs.create` |
| Helpers (`getHostname`/`formatTime`/`truncate`/`escapeHtml`) | Không đổi |
| `showToast()` *(mới)* | Hàm mới (§5.6) |
| Theme init | Xem mục 9 |

## 8. Responsive (`@media (max-width: 640px)`)

- `.lp-hist-toolbar-row { flex-wrap: wrap; }` — search full width xuống dòng,
  export/clear/filter tự xuống dòng.
- `.lp-hist-search { flex-basis: 100%; }`
- `.lp-hist-filter { width: 100%; overflow-x: auto; }` — cuộn ngang nếu chật.
- `.lp-hist-entry-url { max-width: 120px; }`

(`.lp-page-nav-btn-label` ẩn / padding giảm đã xử lý sẵn trong
`shared/page.css`.)

## 9. Theme initialization (`history.js`)

Giống `settings.js`/`flashcards.js` đã làm:
- Thêm `renderIcons();` đầu `DOMContentLoaded` (đặt trước mọi thứ khác, để
  render icon tĩnh trong header/toolbar/state/pagination).
- Đổi `updateThemeUI` → `applyTheme`, convention **light mặc định** (`:root`,
  không attribute), dark = `data-theme="dark"`:
  ```js
  function applyTheme(theme) {
    if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
    setIcon(themeIcon, theme === 'dark' ? 'sun' : 'moon', { size: 16 });
  }
  ```
- Load từ `chrome.storage.local.get('globalTheme')`, **default `'light'`**
  nếu chưa có (thay cho default theo `prefers-color-scheme` cũ) — đồng bộ với
  popup/settings/flashcards.
- Click toggle: `const isDark = document.documentElement.getAttribute('data-theme') === 'dark'; const newTheme = isDark ? 'light' : 'dark';` → lưu + `applyTheme`.
- `chrome.storage.onChanged` listener cho `globalTheme` giữ nguyên, gọi
  `applyTheme(changes.globalTheme.newValue)`.

## 10. Render icon cho nội dung sinh động

`buildEntryEl()` set `innerHTML` chứa `[data-icon]` placeholders (globe trong
url, trash trong nút xoá). Sau khi `el.innerHTML = ...`, **phải gọi
`renderIcons(el)`** để các icon trong entry được render (global `renderIcons()`
ở `shared/icons.js` nhận `root` tùy chỉnh, mặc định `document`).

## 11. Tổng kết file cần sửa

1. `shared/icons.js` — thêm 1 icon `download` (mục 3)
2. `pages/history/history.html` — viết lại theo `lp-page` shell (mục 4, 6)
3. `pages/history/history.css` — viết lại hoàn toàn theo token (mục 5), copy
   primitive dùng chung (§5.8)
4. `pages/history/history.js` — đổi class names / icon rendering / theme init
   / thêm `showToast` theo mục 7, 9, 10 — **giữ nguyên mọi logic nghiệp vụ**
