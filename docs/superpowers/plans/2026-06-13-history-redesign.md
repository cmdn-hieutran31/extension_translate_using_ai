
# History Page Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate `pages/history/` sang design system dùng chung (`shared/theme.css` + `shared/page.css` + `shared/icons.js`), đồng bộ với popup/settings/flashcards, giữ nguyên 100% logic nghiệp vụ.

**Architecture:** Chrome Extension Manifest V3, vanilla JS, không build system, không test framework. Verification = load unpacked + reload + kiểm tra thủ công trên trang `history.html` (console không lỗi + các chức năng chạy đúng). Trang dùng `lp-page` shell (header + cross-page nav + theme toggle + toast) giống `settings.html`/`flashcards.html`; nội dung riêng (toolbar 2 hàng, entry list, pagination) dùng prefix `lp-hist-*`.

**Tech Stack:** HTML, CSS (CSS custom properties từ `shared/theme.css`), vanilla JS, `shared/icons.js` (line-style icons), `chrome.storage.local`, `chrome.runtime.sendMessage`.

**Spec:** `docs/superpowers/specs/2026-06-13-history-redesign-design.md`

---

## File Structure

| File | Trách nhiệm | Hành động |
|---|---|---|
| `shared/icons.js` | Bộ icon dùng chung | Thêm 1 icon `download` |
| `pages/history/history.html` | Markup trang history theo `lp-page` shell | Viết lại toàn bộ |
| `pages/history/history.css` | Style trang history theo token | Viết lại toàn bộ |
| `pages/history/history.js` | Logic trang (load/filter/export/delete/theme/toast) | Sửa class/icon/theme + thêm `showToast`, giữ logic |

**Verification convention (không có test runner):** mỗi task kết thúc bằng kiểm tra thủ công:
1. Mở `chrome://extensions/` → bấm reload icon của extension.
2. Mở trang History (từ popup footer hoặc nav trên settings/flashcards, hoặc trực tiếp `chrome-extension://<id>/pages/history/history.html`).
3. Mở DevTools Console (F12) → xác nhận **không có lỗi đỏ**.
4. Kiểm tra hành vi cụ thể nêu trong task.

---

## Task 1: Thêm icon `download` vào `shared/icons.js`

**Files:**
- Modify: `shared/icons.js` (object `LP_ICONS`, sau dòng `'book-open'`)

- [ ] **Step 1: Thêm entry icon**

Trong `shared/icons.js`, tìm dòng cuối của object `LP_ICONS` (entry `'book-open'`, kết thúc bằng `,`) và thêm ngay sau nó:

```js
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
```

- [ ] **Step 2: Kiểm tra**

Mở DevTools Console trên trang bất kỳ có load `icons.js` (vd flashcards), chạy:

Run: `icon('download')`
Expected: trả về chuỗi `<svg ...>...</svg>` không rỗng (chứa `<polyline points="7 10 12 15 17 10"`).

- [ ] **Step 3: Commit**

```bash
git add shared/icons.js
git commit -m "feat: add download icon to shared icon set"
```

---

## Task 2: Viết lại `pages/history/history.html`

**Files:**
- Modify (overwrite): `pages/history/history.html`

- [ ] **Step 1: Ghi đè toàn bộ file**

Thay toàn bộ nội dung `pages/history/history.html` bằng:

```html
<!doctype html>
<html lang="vi">
    <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Lingo — Lịch sử</title>
        <link rel="stylesheet" href="../../shared/theme.css" />
        <link rel="stylesheet" href="../../shared/page.css" />
        <link rel="stylesheet" href="history.css" />
    </head>

    <body class="lp-page">
        <header class="lp-page-header">
            <div class="lp-page-logo">
                <div class="lp-page-logo-mark">
                    <span data-icon="languages" data-icon-size="18"></span>
                </div>
                <div>
                    <div class="lp-page-logo-title">Lingo</div>
                    <div class="lp-page-logo-subtitle">Lịch sử</div>
                </div>
            </div>
            <div class="lp-page-header-actions">
                <nav class="lp-page-nav">
                    <button class="lp-page-nav-btn" id="openSettingsBtn" type="button" title="Settings">
                        <span data-icon="settings" data-icon-size="16"></span>
                        <span class="lp-page-nav-btn-label">Settings</span>
                    </button>
                    <button class="lp-page-nav-btn" id="openFlashcardsBtn" type="button" title="Flashcards">
                        <span data-icon="layers" data-icon-size="16"></span>
                        <span class="lp-page-nav-btn-label">Flashcards</span>
                    </button>
                    <button class="lp-page-nav-btn active" type="button" title="History">
                        <span data-icon="clock" data-icon-size="16"></span>
                        <span class="lp-page-nav-btn-label">History</span>
                    </button>
                </nav>
                <button class="lp-page-theme-toggle" id="themeToggleBtn" type="button" title="Đổi giao diện sáng/tối">
                    <span id="themeIcon" data-icon="moon" data-icon-size="16"></span>
                </button>
            </div>
        </header>

        <main class="lp-page-container">
            <!-- Toolbar: 2 hàng -->
            <div class="lp-hist-toolbar" id="toolbar" style="display: none;">
                <div class="lp-hist-toolbar-row">
                    <div class="lp-hist-search">
                        <span class="lp-hist-search-icon" data-icon="search" data-icon-size="16"></span>
                        <input
                            type="text"
                            id="searchInput"
                            class="lp-input"
                            placeholder="Tìm theo văn bản gốc, bản dịch hoặc website..."
                            autocomplete="off"
                        />
                        <button class="lp-hist-search-clear" id="searchClear" type="button" title="Xóa" style="display: none;">
                            <span data-icon="x" data-icon-size="14"></span>
                        </button>
                    </div>
                    <div class="lp-hist-export">
                        <button class="lp-btn-ghost" id="exportBtn" type="button" aria-haspopup="true" aria-expanded="false">
                            <span data-icon="download" data-icon-size="14"></span>
                            <span>Export</span>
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

            <!-- Loading state -->
            <div id="loadingState" class="lp-hist-state">
                <div class="lp-hist-state-icon">
                    <span data-icon="loader" data-icon-size="28" data-icon-class="lp-spin"></span>
                </div>
                <p>Đang tải lịch sử...</p>
            </div>

            <!-- Empty state -->
            <div id="emptyState" class="lp-hist-state" style="display: none;">
                <div class="lp-hist-state-icon">
                    <span data-icon="clock" data-icon-size="28"></span>
                </div>
                <h2>Chưa có lịch sử dịch</h2>
                <p>Dịch văn bản trên bất kỳ trang web nào, lịch sử sẽ xuất hiện ở đây.</p>
            </div>

            <!-- No results state -->
            <div id="noResultsState" class="lp-hist-state" style="display: none;">
                <div class="lp-hist-state-icon">
                    <span data-icon="search-x" data-icon-size="28"></span>
                </div>
                <h2>Không có kết quả phù hợp</h2>
                <p>Thử một từ khóa khác.</p>
            </div>

            <!-- History list -->
            <div id="historyList" class="lp-hist-list" style="display: none;"></div>

            <!-- Pagination -->
            <div class="lp-hist-pagination" id="pagination" style="display: none;">
                <button class="lp-hist-page-btn" id="prevPageBtn" type="button" title="Trang trước">
                    <span data-icon="chevron-left" data-icon-size="16"></span>
                </button>
                <span class="lp-hist-page-indicator" id="pageIndicator">Page 1 / 1</span>
                <button class="lp-hist-page-btn" id="nextPageBtn" type="button" title="Trang sau">
                    <span data-icon="chevron-right" data-icon-size="16"></span>
                </button>
            </div>
        </main>

        <div id="toast" class="lp-toast">
            <span id="toast-message"></span>
        </div>

        <script src="../../shared/icons.js"></script>
        <script src="history.js"></script>
    </body>
</html>
```

- [ ] **Step 2: Kiểm tra (tạm thời sẽ chưa đẹp do css/js cũ)**

Reload extension + mở History. Header/nav hiển thị; icon tĩnh (logo, nav, search, export, trash) render được. Console **không lỗi** (CSS/JS cũ còn dùng selector cũ nên layout chưa đúng — bình thường, sẽ sửa ở Task 3 & 4).

- [ ] **Step 3: Commit**

```bash
git add pages/history/history.html
git commit -m "refactor: rewrite history.html using shared page shell"
```

---

## Task 3: Viết lại `pages/history/history.css`

**Files:**
- Modify (overwrite): `pages/history/history.css`

- [ ] **Step 1: Ghi đè toàn bộ file**

Thay toàn bộ nội dung `pages/history/history.css` bằng:

```css
/* History page styles — Lingo (AI Translator)
   Design tokens from ../../shared/theme.css, page shell from ../../shared/page.css.
   See docs/superpowers/specs/2026-06-13-history-redesign-design.md */

/* ===== Shared primitives (copied per existing convention) ===== */
.lp-input {
    width: 100%;
    padding: 12px 14px;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-input);
    box-shadow: var(--shadow-card);
    font-family: inherit;
    font-size: 14px;
    font-weight: 500;
    color: var(--color-text-primary);
    transition: border-color 0.2s, box-shadow 0.2s;
}

.lp-input:focus {
    outline: none;
    border-color: var(--color-primary);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 16%, transparent);
}

.lp-input::placeholder {
    color: var(--color-text-secondary);
    opacity: 0.8;
}

.lp-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 5px 10px;
    border-radius: var(--radius-badge);
    font-size: 11.5px;
    font-weight: 700;
    flex-shrink: 0;
    white-space: nowrap;
}

.lp-badge-ai {
    background: var(--gradient-primary);
    color: #fff;
}

.lp-badge-mymemory {
    background: color-mix(in srgb, var(--color-secondary) 14%, transparent);
    color: var(--color-secondary);
}

.lp-badge-google {
    background: var(--color-surface-alt);
    color: var(--color-text-secondary);
}

.lp-btn-ghost {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid var(--color-border);
    background: var(--color-surface);
    color: var(--color-text-secondary);
    font-family: inherit;
    font-size: 12.5px;
    font-weight: 600;
    padding: 8px 14px;
    border-radius: var(--radius-pill);
    cursor: pointer;
    flex-shrink: 0;
    transition: background 0.15s, color 0.15s, border-color 0.15s;
}

.lp-btn-ghost:hover {
    background: var(--color-surface-alt);
    color: var(--color-primary);
    border-color: var(--color-primary);
}

.lp-icon-button {
    width: 38px;
    height: 38px;
    border-radius: var(--radius-input);
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    color: var(--color-text-secondary);
    cursor: pointer;
    flex-shrink: 0;
    transition: color 0.15s, border-color 0.15s, background 0.15s;
}

.lp-icon-button:hover {
    color: var(--color-primary);
    border-color: var(--color-primary);
}

.lp-icon-button.is-danger:hover {
    color: var(--color-error);
    border-color: var(--color-error);
    background: color-mix(in srgb, var(--color-error) 10%, transparent);
}

/* ===== Toolbar ===== */
.lp-hist-toolbar {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
}

.lp-hist-toolbar-row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
}

.lp-hist-search {
    flex: 1;
    position: relative;
    display: flex;
    align-items: center;
}

.lp-hist-search .lp-input {
    padding-left: 40px;
    padding-right: 40px;
}

.lp-hist-search-icon {
    position: absolute;
    left: 14px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--color-text-secondary);
    pointer-events: none;
    display: flex;
}

.lp-hist-search-clear {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: none;
    background: var(--color-surface-alt);
    color: var(--color-text-secondary);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: color 0.15s, background 0.15s;
}

.lp-hist-search-clear:hover {
    background: color-mix(in srgb, var(--color-error) 14%, transparent);
    color: var(--color-error);
}

/* Export dropdown */
.lp-hist-export {
    position: relative;
}

.lp-hist-export-menu {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    min-width: 160px;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-input);
    box-shadow: var(--shadow-card);
    padding: 6px;
    z-index: 20;
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.lp-hist-export-menu[hidden] {
    display: none;
}

.lp-hist-export-menu button {
    background: none;
    border: none;
    color: var(--color-text-primary);
    font-family: inherit;
    font-size: 13px;
    text-align: left;
    padding: 8px 12px;
    border-radius: 8px;
    cursor: pointer;
    transition: background 0.15s;
}

.lp-hist-export-menu button:hover {
    background: var(--color-surface-alt);
}

/* Filter segmented pill */
.lp-hist-filter {
    display: flex;
    gap: 4px;
    padding: 5px;
    background: var(--color-surface-alt);
    border-radius: var(--radius-pill);
}

.lp-hist-filter-btn {
    border: none;
    background: transparent;
    color: var(--color-text-secondary);
    font-family: inherit;
    font-size: 12.5px;
    font-weight: 600;
    padding: 7px 14px;
    border-radius: var(--radius-pill);
    cursor: pointer;
    transition: color 0.15s, background 0.15s;
}

.lp-hist-filter-btn:hover:not(.active) {
    color: var(--color-text-primary);
}

.lp-hist-filter-btn.active {
    background: var(--gradient-primary);
    color: #fff;
    box-shadow: var(--shadow-primary);
}

#historyCount {
    margin-left: auto;
}

/* ===== State screens ===== */
.lp-hist-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: var(--space-7) var(--space-5);
    gap: var(--space-3);
}

.lp-hist-state-icon {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background: var(--color-surface-alt);
    color: var(--color-primary);
    display: flex;
    align-items: center;
    justify-content: center;
}

.lp-hist-state h2 {
    font-size: 20px;
    font-weight: 700;
    color: var(--color-text-primary);
}

.lp-hist-state p {
    font-size: 14px;
    color: var(--color-text-secondary);
    max-width: 360px;
}

/* ===== History list ===== */
.lp-hist-list {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
}

.lp-hist-group-label {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--color-text-secondary);
    margin-bottom: var(--space-3);
    padding-left: 4px;
}

.lp-hist-group-entries {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
}

/* ===== Entry card ===== */
.lp-hist-entry {
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-input);
    padding: 14px 16px;
    box-shadow: var(--shadow-card);
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
    transition: transform 0.2s, box-shadow 0.2s;
}

.lp-hist-entry:hover {
    transform: translateY(-1px);
    box-shadow: var(--shadow-primary);
}

.lp-hist-entry-body {
    flex: 1;
    min-width: 0;
}

.lp-hist-entry-original {
    font-size: 14px;
    font-weight: 600;
    color: var(--color-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-bottom: 4px;
}

.lp-hist-entry-translation {
    font-size: 13px;
    color: var(--color-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.lp-hist-entry.expanded .lp-hist-entry-original,
.lp-hist-entry.expanded .lp-hist-entry-translation {
    white-space: normal;
    overflow: visible;
    text-overflow: unset;
    word-break: break-word;
}

.lp-hist-entry-meta {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-top: var(--space-2);
    flex-wrap: wrap;
}

.lp-hist-entry-url {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    color: var(--color-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 200px;
}

.lp-hist-entry-time {
    font-size: 11px;
    color: var(--color-text-secondary);
    opacity: 0.7;
    white-space: nowrap;
}

.lp-hist-entry-hint {
    font-size: 10px;
    color: var(--color-primary);
    opacity: 0.7;
    white-space: nowrap;
    margin-left: auto;
}

.lp-hist-entry:hover .lp-hist-entry-hint {
    opacity: 1;
}

.lp-hist-entry-delete {
    background: none;
    border: none;
    cursor: pointer;
    color: var(--color-text-secondary);
    opacity: 0;
    transition: opacity 0.2s, color 0.2s;
    padding: 4px;
    display: flex;
    flex-shrink: 0;
    align-self: flex-start;
}

.lp-hist-entry:hover .lp-hist-entry-delete {
    opacity: 0.5;
}

.lp-hist-entry-delete:hover {
    opacity: 1 !important;
    color: var(--color-error);
}

/* ===== Pagination ===== */
.lp-hist-pagination {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
    margin: var(--space-6) 0;
}

.lp-hist-page-btn {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    border: 1px solid var(--color-border);
    background: var(--color-surface);
    color: var(--color-text-primary);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background 0.15s, border-color 0.15s, color 0.15s, transform 0.15s;
}

.lp-hist-page-btn:hover:not(:disabled) {
    background: var(--color-surface-alt);
    border-color: var(--color-primary);
    color: var(--color-primary);
    transform: translateY(-1px);
}

.lp-hist-page-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
}

.lp-hist-page-indicator {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--color-text-secondary);
    background: var(--color-surface-alt);
    border: 1px solid var(--color-border);
    padding: 6px 14px;
    border-radius: var(--radius-pill);
    min-width: 100px;
    text-align: center;
}

/* ===== Responsive ===== */
@media (max-width: 640px) {
    .lp-hist-toolbar-row {
        flex-wrap: wrap;
    }

    .lp-hist-search {
        flex-basis: 100%;
    }

    .lp-hist-filter {
        width: 100%;
        overflow-x: auto;
    }

    .lp-hist-entry-url {
        max-width: 120px;
    }
}
```

- [ ] **Step 2: Kiểm tra**

Reload extension + mở History. Layout mới hiển thị: header gọn, toolbar 2 hàng, state screen có vòng tròn icon. Console **không lỗi**. (Entry list có thể chưa đúng class do JS cũ — sửa ở Task 4.)

- [ ] **Step 3: Commit**

```bash
git add pages/history/history.css
git commit -m "refactor: rewrite history.css with shared design tokens"
```

---

## Task 4: Cập nhật `pages/history/history.js`

**Files:**
- Modify (overwrite): `pages/history/history.js`

Logic nghiệp vụ giữ nguyên; thay đổi: `renderIcons()` đầu DOMContentLoaded, `showToast` mới, đổi class trong `buildEntryEl`/filter/expand, bỏ `getSourceClass`, đổi `getBadgeClass` mapping, theme `applyTheme`.

- [ ] **Step 1: Ghi đè toàn bộ file**

Thay toàn bộ nội dung `pages/history/history.js` bằng:

```js
document.addEventListener('DOMContentLoaded', () => {
    renderIcons();

    const historyCountEl = document.getElementById('historyCount');
    const loadingState = document.getElementById('loadingState');
    const emptyState = document.getElementById('emptyState');
    const noResultsState = document.getElementById('noResultsState');
    const historyList = document.getElementById('historyList');
    const clearAllBtn = document.getElementById('clearAllBtn');
    const toolbar = document.getElementById('toolbar');
    const searchInput = document.getElementById('searchInput');
    const searchClear = document.getElementById('searchClear');
    const pagination = document.getElementById('pagination');
    const prevPageBtn = document.getElementById('prevPageBtn');
    const nextPageBtn = document.getElementById('nextPageBtn');
    const pageIndicator = document.getElementById('pageIndicator');
    const toastEl = document.getElementById('toast');
    const toastMessageEl = document.getElementById('toast-message');

    const PAGE_SIZE = 30;

    let allEntries = [];
    let filteredEntries = [];
    let currentPage = 1;
    let searchDebounceTimer = null;
    let currentSourceFilter = 'all';
    let toastTimer = null;

    loadHistory();

    function loadHistory() {
        showState('loading');
        chrome.runtime.sendMessage({ action: 'getHistory' }, (response) => {
            if (response && response.success) {
                allEntries = response.data || [];
            } else {
                allEntries = [];
            }
            currentPage = 1;
            applyFilterAndRender();
        });
    }

    function applyFilterAndRender() {
        const query = (searchInput.value || '').trim().toLowerCase();

        let base = allEntries;
        if (currentSourceFilter !== 'all') {
            base = base.filter((e) => (e.source || 'unknown') === currentSourceFilter);
        }

        if (!query) {
            filteredEntries = base;
        } else {
            filteredEntries = base.filter((e) => {
                const orig = (e.originalText || '').toLowerCase();
                const trans = (e.translation || '').toLowerCase();
                const host = getHostname(e.pageUrl).toLowerCase();
                return orig.includes(query) || trans.includes(query) || host.includes(query);
            });
        }

        const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
        if (currentPage > totalPages) currentPage = totalPages;
        if (currentPage < 1) currentPage = 1;

        updateCountBadge();

        if (allEntries.length === 0) {
            toolbar.style.display = 'none';
            pagination.style.display = 'none';
            showState('empty');
            return;
        }

        toolbar.style.display = 'flex';

        if (filteredEntries.length === 0) {
            pagination.style.display = 'none';
            showState('noResults');
            return;
        }

        const start = (currentPage - 1) * PAGE_SIZE;
        const pageItems = filteredEntries.slice(start, start + PAGE_SIZE);
        renderHistoryItems(pageItems);

        // Pagination UI — always show when there's data
        pagination.style.display = 'flex';
        pageIndicator.textContent = `Page ${currentPage} / ${totalPages}`;
        prevPageBtn.disabled = currentPage === 1;
        nextPageBtn.disabled = currentPage === totalPages;
    }

    function updateCountBadge() {
        const total = allEntries.length;
        const shown = filteredEntries.length;
        if (shown !== total) {
            historyCountEl.textContent = `${shown} of ${total}`;
        } else {
            historyCountEl.textContent = `${total} entr${total !== 1 ? 'ies' : 'y'}`;
        }
    }

    function renderHistoryItems(items) {
        historyList.innerHTML = '';

        const groups = groupByDate(items);
        const fragment = document.createDocumentFragment();

        groups.forEach(({ label, items }) => {
            const groupEl = document.createElement('div');
            groupEl.className = 'lp-hist-group';

            const labelEl = document.createElement('div');
            labelEl.className = 'lp-hist-group-label';
            labelEl.textContent = label;

            const entriesEl = document.createElement('div');
            entriesEl.className = 'lp-hist-group-entries';

            items.forEach(entry => {
                entriesEl.appendChild(buildEntryEl(entry));
            });

            groupEl.appendChild(labelEl);
            groupEl.appendChild(entriesEl);
            fragment.appendChild(groupEl);
        });

        historyList.appendChild(fragment);
        showState('list');
    }

    function buildEntryEl(entry) {
        const el = document.createElement('div');
        el.className = 'lp-hist-entry';
        el.dataset.id = entry.id;

        const isLong = (entry.originalText || '').length > 80 || (entry.translation || '').length > 80;
        const badgeClass = getBadgeClass(entry.source);
        const badgeLabel = getBadgeLabel(entry.source);
        const timeStr = formatTime(entry.translatedAt);
        const hostname = getHostname(entry.pageUrl);
        const originalTrunc = truncate(entry.originalText, 80);
        const translationTrunc = truncate(entry.translation, 80);

        el.innerHTML = `
            <div class="lp-hist-entry-body">
                <div class="lp-hist-entry-original" data-full="${escapeHtml(entry.originalText || '')}" data-short="${escapeHtml(originalTrunc)}">${escapeHtml(originalTrunc)}</div>
                <div class="lp-hist-entry-translation" data-full="→ ${escapeHtml(entry.translation || '')}" data-short="→ ${escapeHtml(translationTrunc)}">→ ${escapeHtml(translationTrunc)}</div>
                <div class="lp-hist-entry-meta">
                    <span class="lp-badge ${badgeClass}">${badgeLabel}</span>
                    ${hostname ? `<span class="lp-hist-entry-url" title="${escapeHtml(entry.pageUrl)}"><span data-icon="globe" data-icon-size="12"></span>${escapeHtml(hostname)}</span>` : ''}
                    <span class="lp-hist-entry-time">${timeStr}</span>
                    ${isLong ? '<span class="lp-hist-entry-hint">Click to expand</span>' : ''}
                </div>
            </div>
            <button class="lp-hist-entry-delete" type="button" title="Xoá"><span data-icon="trash" data-icon-size="15"></span></button>
        `;

        renderIcons(el);

        if (isLong) {
            el.style.cursor = 'pointer';
            el.addEventListener('click', (e) => {
                if (e.target.closest('.lp-hist-entry-delete')) return;
                const expanded = el.classList.toggle('expanded');
                const origEl = el.querySelector('.lp-hist-entry-original');
                const transEl = el.querySelector('.lp-hist-entry-translation');
                const hint = el.querySelector('.lp-hist-entry-hint');
                origEl.textContent = expanded ? origEl.dataset.full : origEl.dataset.short;
                transEl.textContent = expanded ? transEl.dataset.full : transEl.dataset.short;
                if (hint) hint.textContent = expanded ? 'Click to collapse' : 'Click to expand';
            });
        }

        el.querySelector('.lp-hist-entry-delete').addEventListener('click', (e) => {
            e.stopPropagation();
            deleteEntry(entry.id, el);
        });

        return el;
    }

    function deleteEntry(id, el) {
        chrome.runtime.sendMessage({ action: 'deleteHistoryEntry', id }, (response) => {
            if (!response || !response.success) return;
            allEntries = allEntries.filter(e => e.id !== id);
            el.style.transition = 'all 0.25s ease';
            el.style.opacity = '0';
            el.style.transform = 'translateX(20px)';
            setTimeout(() => {
                applyFilterAndRender();
                showToast('Đã xoá khỏi lịch sử');
            }, 250);
        });
    }

    clearAllBtn.addEventListener('click', () => {
        if (allEntries.length === 0) return;
        if (!confirm('Xoá toàn bộ lịch sử dịch?')) return;
        chrome.runtime.sendMessage({ action: 'clearHistory' }, (response) => {
            if (response && response.success) {
                allEntries = [];
                currentPage = 1;
                applyFilterAndRender();
                showToast('Đã xoá toàn bộ lịch sử');
            }
        });
    });

    // Search input
    searchInput.addEventListener('input', () => {
        searchClear.style.display = searchInput.value ? 'flex' : 'none';
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
            currentPage = 1;
            applyFilterAndRender();
        }, 200);
    });

    searchClear.addEventListener('click', () => {
        searchInput.value = '';
        searchClear.style.display = 'none';
        currentPage = 1;
        applyFilterAndRender();
        searchInput.focus();
    });

    // Cross-nav buttons
    document.getElementById('openFlashcardsBtn').addEventListener('click', () => {
        chrome.tabs.create({ url: chrome.runtime.getURL('pages/flashcards/flashcards.html') });
    });
    document.getElementById('openSettingsBtn').addEventListener('click', () => {
        chrome.tabs.create({ url: chrome.runtime.getURL('pages/settings/settings.html') });
    });

    // Export menu
    const exportBtn = document.getElementById('exportBtn');
    const exportMenu = document.getElementById('exportMenu');
    exportBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = !exportMenu.hidden;
        exportMenu.hidden = open;
        exportBtn.setAttribute('aria-expanded', String(!open));
    });
    document.addEventListener('click', (e) => {
        if (!exportMenu.hidden && !exportMenu.contains(e.target) && e.target !== exportBtn) {
            exportMenu.hidden = true;
            exportBtn.setAttribute('aria-expanded', 'false');
        }
    });
    exportMenu.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-format]');
        if (!btn) return;
        exportHistory(btn.dataset.format);
        exportMenu.hidden = true;
        exportBtn.setAttribute('aria-expanded', 'false');
    });

    function exportHistory(format) {
        const data = filteredEntries.length > 0 ? filteredEntries : allEntries;
        if (data.length === 0) return;
        const stamp = new Date().toISOString().slice(0, 10);
        const filename = `translation-history-${stamp}.${format}`;
        let blob;
        if (format === 'json') {
            blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        } else {
            const headers = ['translatedAt', 'source', 'targetLang', 'originalText', 'translation', 'pageUrl'];
            const escapeCsv = (val) => {
                const s = val == null ? '' : String(val);
                return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
            };
            const lines = [headers.join(',')];
            data.forEach(e => {
                lines.push(headers.map(h => escapeCsv(e[h])).join(','));
            });
            blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(`Đã export ${format.toUpperCase()}`);
    }

    // Filter chips (segmented pill)
    document.getElementById('filterChips').addEventListener('click', (e) => {
        const chip = e.target.closest('.lp-hist-filter-btn');
        if (!chip) return;
        const source = chip.dataset.source;
        if (source === currentSourceFilter) return;
        currentSourceFilter = source;
        document.querySelectorAll('.lp-hist-filter-btn').forEach(c => c.classList.toggle('active', c === chip));
        currentPage = 1;
        applyFilterAndRender();
    });

    // Pagination
    prevPageBtn.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            applyFilterAndRender();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    });

    nextPageBtn.addEventListener('click', () => {
        const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
        if (currentPage < totalPages) {
            currentPage++;
            applyFilterAndRender();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    });

    function showState(state) {
        loadingState.style.display = 'none';
        emptyState.style.display = 'none';
        noResultsState.style.display = 'none';
        historyList.style.display = 'none';
        if (state === 'loading') loadingState.style.display = 'flex';
        else if (state === 'empty') emptyState.style.display = 'flex';
        else if (state === 'noResults') noResultsState.style.display = 'flex';
        else if (state === 'list') historyList.style.display = 'flex';
    }

    function showToast(message, type = 'success') {
        if (!toastEl) return;
        toastMessageEl.textContent = message;
        toastEl.classList.remove('success', 'error');
        toastEl.classList.add(type, 'show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3000);
    }

    // ===== Helpers =====

    function groupByDate(items) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        const map = new Map();

        items.forEach(item => {
            const d = new Date(item.translatedAt);
            d.setHours(0, 0, 0, 0);
            let label;
            if (d.getTime() === today.getTime()) label = 'Today';
            else if (d.getTime() === yesterday.getTime()) label = 'Yesterday';
            else label = d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

            if (!map.has(label)) map.set(label, []);
            map.get(label).push(item);
        });

        return [...map.entries()].map(([label, items]) => ({ label, items }));
    }

    function getBadgeClass(source) {
        if (source === 'google_dict') return 'lp-badge-google';
        if (source === 'mymemory') return 'lp-badge-mymemory';
        if (source === 'ai') return 'lp-badge-ai';
        return '';
    }

    function getBadgeLabel(source) {
        if (source === 'google_dict') return 'Google';
        if (source === 'mymemory') return 'MyMemory';
        if (source === 'ai') return 'Gemini AI';
        return source || 'Unknown';
    }

    function getHostname(url) {
        if (!url) return '';
        try { return new URL(url).hostname; } catch { return ''; }
    }

    function formatTime(isoStr) {
        const d = new Date(isoStr);
        const now = new Date();
        const diff = Math.floor((now - d) / 1000);
        if (diff < 60) return 'Just now';
        if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
        if (diff < 86400) return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }

    function truncate(str, max) {
        if (!str) return '';
        return str.length > max ? str.slice(0, max) + '…' : str;
    }

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    // ===== Theme =====
    const themeToggleBtn = document.getElementById('themeToggleBtn');
    const themeIcon = document.getElementById('themeIcon');

    function applyTheme(theme) {
        if (theme === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
        } else {
            document.documentElement.removeAttribute('data-theme');
        }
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
```

> **Lưu ý về CSV BOM:** bản gốc dùng ký tự BOM literal `'﻿'`. Trong plan này thay bằng escape `'﻿'` (cùng kết quả, an toàn khi copy/paste). Không đổi hành vi.

- [ ] **Step 2: Kiểm tra toàn diện**

Reload extension + mở History (cần có dữ liệu — nếu trống, dịch vài từ trên 1 trang web trước). Mở Console (không lỗi đỏ), rồi kiểm tra:

1. **Header/nav**: logo "Lingo" + "Lịch sử", nav 3 mục với History active (gradient). Click Settings/Flashcards → mở tab tương ứng.
2. **Theme toggle**: bấm → đổi sáng/tối, icon đổi moon↔sun; mở settings ở tab khác thấy theme đồng bộ.
3. **Toolbar**: search lọc realtime; nút × xoá search hiện khi gõ; filter pill (Tất cả/AI/MyMemory/Google) đổi active + lọc đúng; count badge cập nhật.
4. **Entry**: badge nguồn đúng màu (AI gradient / MyMemory tím / Google xám); hostname có icon globe; hover hiện nút xoá; entry dài bấm để mở rộng/thu gọn.
5. **Xoá 1 entry** → trượt mất + toast "Đã xoá khỏi lịch sử".
6. **Export** → menu CSV/JSON; chọn → tải file + toast "Đã export CSV/JSON".
7. **Clear All** → confirm → danh sách trống (empty state icon clock) + toast.
8. **Pagination** (nếu > 30 entry): prev/next chuyển trang, nút disable đúng ở đầu/cuối.

- [ ] **Step 3: Commit**

```bash
git add pages/history/history.js
git commit -m "refactor: migrate history.js to shared icons/theme + add toast"
```

---

## Task 5: Verification tổng thể & dọn dẹp

**Files:** không sửa code — chỉ kiểm tra.

- [ ] **Step 1: Kiểm tra chéo theme đa trang**

Mở đồng thời History + Settings + Flashcards. Đổi theme ở 1 trang → cả 3 trang + popup cùng đổi (qua `chrome.storage.onChanged`).

- [ ] **Step 2: Rà soát không còn class/emoji cũ**

Run: `git grep -nE "history-entry|entry-source-dot|filter-chip|state-container|btn-icon|app-header|glass-|🕐|🔍|🗑️|⭐️|⚙️|📥" pages/history/`
Expected: **không có kết quả** (chỉ còn class `lp-*`, không còn emoji/markup cũ).

- [ ] **Step 3: Xác nhận responsive**

Thu nhỏ cửa sổ < 640px: toolbar wrap (search full-width, filter cuộn ngang), nav label ẩn (chỉ icon). Không vỡ layout.

- [ ] **Step 4 (nếu Step 2 còn sót):** sửa các chỗ còn sót rồi commit:

```bash
git add pages/history/
git commit -m "refactor: clean up remaining legacy history classes"
```

---

## Self-Review Notes (đã kiểm tại thời điểm viết plan)

- **Spec coverage:** §3 (icon download) → Task 1; §4/§6 (page shell + html) → Task 2; §5 (toàn bộ component CSS) → Task 3; §7/§9/§10 (JS class/theme/toast/renderIcons) → Task 4; §8 (responsive) → Task 3 Step 1 + Task 5 Step 3.
- **Type/name consistency:** class names khớp giữa html (Task 2), css (Task 3), js selectors (Task 4): `.lp-hist-entry`, `.lp-hist-entry-delete`, `.lp-hist-entry-original/-translation/-hint`, `.lp-hist-filter-btn`, `.lp-hist-state`, `.lp-hist-group/-group-label/-group-entries`, `.lp-hist-pagination/-page-btn/-page-indicator`, `.lp-hist-export-menu`, id `toast`/`toast-message`/`themeIcon`. Message actions (`getHistory`/`deleteHistoryEntry`/`clearHistory`) không đổi.
- **No placeholders:** tất cả file đều có nội dung đầy đủ; verification là bước thủ công (không có test runner trong dự án).
```
