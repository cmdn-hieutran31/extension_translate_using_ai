document.addEventListener('DOMContentLoaded', () => {
    renderIcons();
    lpInitTheme(document.getElementById('themeToggleBtn'));

    const $ = (id) => document.getElementById(id);
    const loadingState = $('loadingState');
    const emptyState = $('emptyState');
    const noResultsState = $('noResultsState');
    const historyList = $('historyList');
    const searchInput = $('searchInput');
    const pagination = $('pagination');
    const pageInfo = $('pageInfo');
    const pageNav = $('pageNav');
    const clearAllBtn = $('clearAllBtn');
    const exportBtn = $('exportBtn');
    const menu = $('menu');

    const PAGE_SIZE = 30;
    // source → [icon, label]; filter "Google" = google_dict.
    const SOURCES = {
        google_dict: ['globe', 'Google'],
        chrome: ['cpu', 'Chrome'],
        mymemory: ['database', 'MyMemory'],
        ai: ['sparkles', 'Gemini AI'],
    };

    let allEntries = [];
    let filteredEntries = [];
    let currentPage = 1;
    let searchDebounceTimer = null;
    let currentSourceFilter = 'all';

    const showToast = (message, type = 'success') => lpToast(message, { type });

    loadHistory();

    function loadHistory() {
        showState('loading');
        chrome.runtime.sendMessage({ action: 'getHistory' }, (response) => {
            allEntries = response && response.success ? response.data || [] : [];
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
        filteredEntries = !query
            ? base
            : base.filter((e) =>
                  [e.originalText, e.translation, getHostname(e.pageUrl)].some((s) => (s || '').toLowerCase().includes(query))
              );

        const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
        currentPage = Math.min(Math.max(currentPage, 1), totalPages);

        const isEmpty = allEntries.length === 0;
        searchInput.disabled = isEmpty && !searchInput.value;
        exportBtn.disabled = isEmpty;
        clearAllBtn.disabled = isEmpty;

        if (isEmpty) {
            pagination.hidden = true;
            return showState('empty');
        }
        if (filteredEntries.length === 0) {
            pagination.hidden = true;
            return showState('noResults');
        }

        const start = (currentPage - 1) * PAGE_SIZE;
        const pageItems = filteredEntries.slice(start, start + PAGE_SIZE);
        renderHistoryItems(pageItems);

        pagination.hidden = false;
        const shown = filteredEntries.length;
        pageInfo.textContent =
            `Hiển thị ${start + 1}–${start + pageItems.length} trong ${shown} mục` +
            (shown !== allEntries.length ? ` (lọc từ ${allEntries.length})` : '');
        renderPageNav(totalPages);
    }

    // 1 … 4 5 6 … 27
    function renderPageNav(totalPages) {
        pageNav.innerHTML = '';
        const span = currentPage === 1 || currentPage === totalPages ? 2 : 1;
        const pageBtn = (label, page, { iconName, current, disabled } = {}) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = `btn btn--sm ${current ? 'btn--secondary' : 'btn--ghost'}${iconName ? ' btn-icon' : ''}`;
            if (iconName) {
                b.innerHTML = icon(iconName, { size: 14 });
                b.setAttribute('aria-label', label);
            } else {
                b.textContent = label;
                b.setAttribute('aria-label', `Trang ${label}`);
            }
            if (current) b.setAttribute('aria-current', 'page');
            b.disabled = !!disabled;
            b.addEventListener('click', () => goToPage(page));
            pageNav.appendChild(b);
        };
        pageBtn('Trang trước', currentPage - 1, { iconName: 'chevron-left', disabled: currentPage === 1 });
        let gap = false;
        for (let i = 1; i <= totalPages; i++) {
            if (i === 1 || i === totalPages || Math.abs(i - currentPage) <= span) {
                pageBtn(String(i), i, { current: i === currentPage });
                gap = false;
            } else if (!gap) {
                const dots = document.createElement('span');
                dots.className = 'pagination-info';
                dots.textContent = '…';
                pageNav.appendChild(dots);
                gap = true;
            }
        }
        pageBtn('Trang sau', currentPage + 1, { iconName: 'chevron-right', disabled: currentPage === totalPages });
    }

    function goToPage(page) {
        currentPage = page;
        applyFilterAndRender();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function renderHistoryItems(items) {
        historyList.innerHTML = '';
        const fragment = document.createDocumentFragment();

        groupByDate(items).forEach(({ label, items }) => {
            const groupEl = document.createElement('section');
            groupEl.className = 'hist-group';
            groupEl.innerHTML = '<h2 class="label-caps hist-group-label"><span></span><span class="hist-group-count"></span></h2><div class="card hist-group-rows" role="list"></div>';
            groupEl.querySelector('.hist-group-label span').textContent = label;
            groupEl.querySelector('.hist-group-count').textContent = items.length;
            const rows = groupEl.querySelector('.hist-group-rows');
            items.forEach((entry) => rows.appendChild(buildEntryEl(entry)));
            fragment.appendChild(groupEl);
        });

        historyList.appendChild(fragment);
        showState('list');
    }

    function buildEntryEl(entry) {
        const el = document.createElement('div');
        el.className = 'hist-row';
        el.setAttribute('role', 'listitem');
        el.dataset.id = entry.id;

        const [srcIcon, srcLabel] = SOURCES[entry.source] || ['', entry.source || 'Không rõ'];
        const act = (name, label) =>
            `<button class="btn btn--ghost btn--xs btn-icon" type="button" data-act="${name}" aria-label="${label}" title="${label}">`;
        el.innerHTML = `
            <div class="hist-orig"></div>
            <div class="hist-trans"></div>
            <div class="hist-meta">
                <span class="badge-src${entry.source === 'ai' ? ' badge-src--ai' : ''}">${srcIcon ? icon(srcIcon, { size: 12 }) : ''}<span></span></span>
                <span class="hist-domain"></span>
                <span class="hist-time mono"></span>
            </div>
            <div class="hist-row-actions">
                ${act('copy', 'Sao chép bản dịch')}${icon('copy', { size: 14 })}</button>
                ${act('save', 'Lưu thành thẻ từ')}${icon('bookmark-plus', { size: 14 })}</button>
                ${act('delete', 'Xoá khỏi lịch sử')}${icon('trash-2', { size: 14 })}</button>
                ${act('more', 'Thao tác')}${icon('ellipsis', { size: 14 })}</button>
            </div>`;

        // Untrusted text → textContent only.
        const orig = el.querySelector('.hist-orig');
        const trans = el.querySelector('.hist-trans');
        orig.textContent = orig.title = entry.originalText || '';
        trans.textContent = trans.title = entry.translation || '';
        el.querySelector('.badge-src span').textContent = srcLabel;
        const domain = el.querySelector('.hist-domain');
        domain.textContent = getHostname(entry.pageUrl).replace(/^www\./, '');
        domain.title = entry.pageUrl || '';
        el.querySelector('.hist-time').textContent = formatTime(entry.translatedAt);

        // Click the text to expand / collapse long entries.
        el.addEventListener('click', (e) => {
            if (e.target.closest('button') || getSelection().toString()) return;
            el.classList.toggle('is-expanded');
        });

        const actions = {
            copy: () => copyTranslation(entry),
            save: () => saveAsFlashcard(entry),
            delete: () => deleteEntry(entry.id, el),
        };
        el.querySelector('.hist-row-actions').addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-act]');
            if (!btn) return;
            if (btn.dataset.act !== 'more') return actions[btn.dataset.act]();
            openMenu(btn, [
                { label: 'Sao chép bản dịch', icon: 'copy', onClick: actions.copy },
                { label: 'Lưu thành thẻ từ', icon: 'bookmark-plus', onClick: actions.save },
                { label: 'Xoá', icon: 'trash-2', danger: true, onClick: actions.delete },
            ]);
        });

        return el;
    }

    function copyTranslation(entry) {
        navigator.clipboard.writeText(entry.translation || '').then(
            () => showToast('Đã sao chép bản dịch'),
            () => showToast('Không sao chép được', 'error')
        );
    }

    function saveAsFlashcard(entry) {
        const data = { word: entry.originalText, translation: entry.translation, context: entry.pageUrl };
        chrome.runtime.sendMessage({ action: 'saveFlashcard', data }, (response) => {
            if (response && response.success) lpToast(response.duplicate ? 'Từ này đã có trong thẻ từ' : 'Đã lưu thẻ từ', { desc: entry.originalText });
            else showToast(`Lưu thẻ thất bại: ${response ? response.error : 'lỗi không xác định'}`, 'error');
        });
    }

    function deleteEntry(id, el) {
        chrome.runtime.sendMessage({ action: 'deleteHistoryEntry', id }, (response) => {
            if (!response || !response.success) return showToast('Xoá thất bại', 'error');
            allEntries = allEntries.filter((e) => e.id !== id);
            el.classList.add('is-removing');
            setTimeout(() => {
                applyFilterAndRender();
                showToast('Đã xoá khỏi lịch sử');
            }, 180);
        });
    }

    function confirmClearAll() {
        if (allEntries.length === 0) return;
        lpToast(`Xoá toàn bộ ${allEntries.length} mục lịch sử?`, {
            type: 'info',
            desc: 'Không thể hoàn tác.',
            duration: 8000,
            action: { label: 'Xoá tất cả', onClick: clearAll },
        });
    }

    function clearAll() {
        chrome.runtime.sendMessage({ action: 'clearHistory' }, (response) => {
            if (!response || !response.success) return showToast('Xoá thất bại', 'error');
            allEntries = [];
            currentPage = 1;
            applyFilterAndRender();
            showToast('Đã xoá toàn bộ lịch sử');
        });
    }
    clearAllBtn.addEventListener('click', confirmClearAll);

    searchInput.addEventListener('input', () => {
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
            currentPage = 1;
            applyFilterAndRender();
        }, 200);
    });

    // ===== Popover menu (Xuất, mobile ⋯ menus) =====
    let menuAnchor = null;
    function openMenu(anchor, items) {
        const wasOpen = menuAnchor === anchor;
        closeMenu();
        if (wasOpen) return;
        menu.innerHTML = '';
        items.forEach(({ label, icon: iconName, danger, disabled, onClick }) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = `hist-menu-item${danger ? ' is-danger' : ''}`;
            b.setAttribute('role', 'menuitem');
            b.disabled = !!disabled;
            b.innerHTML = icon(iconName, { size: 15 });
            b.append(label);
            b.addEventListener('click', () => {
                closeMenu();
                onClick();
            });
            menu.appendChild(b);
        });
        menu.hidden = false;
        const r = anchor.getBoundingClientRect();
        const { offsetWidth: w, offsetHeight: h } = menu;
        menu.style.left = `${Math.max(8, Math.min(r.right - w, innerWidth - w - 8))}px`;
        menu.style.top = `${r.bottom + 4 + h > innerHeight ? r.top - h - 4 : r.bottom + 4}px`;
        anchor.setAttribute('aria-expanded', 'true');
        menuAnchor = anchor;
        const first = menu.querySelector('button:not(:disabled)');
        if (first) first.focus();
    }
    function closeMenu() {
        if (!menuAnchor) return;
        menu.hidden = true;
        menuAnchor.setAttribute('aria-expanded', 'false');
        menuAnchor = null;
    }
    document.addEventListener('click', (e) => {
        if (menuAnchor && !menu.contains(e.target) && !menuAnchor.contains(e.target)) closeMenu();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !menuAnchor) return;
        const anchor = menuAnchor;
        closeMenu();
        anchor.focus();
    });
    window.addEventListener('scroll', closeMenu, { passive: true });
    window.addEventListener('resize', closeMenu);

    const exportItems = () => [
        { label: 'Xuất CSV', icon: 'download', disabled: !allEntries.length, onClick: () => exportHistory('csv') },
        { label: 'Xuất JSON', icon: 'file-json', disabled: !allEntries.length, onClick: () => exportHistory('json') },
    ];
    exportBtn.addEventListener('click', () => openMenu(exportBtn, exportItems()));
    // Mobile: page-level actions collapse into the header ⋯ menu.
    $('moreBtn').addEventListener('click', (e) =>
        openMenu(e.currentTarget, [
            { label: 'Nhập từ file', icon: 'upload', onClick: () => $('importFileInput').click() },
            ...exportItems(),
            { label: 'Xoá tất cả', icon: 'trash-2', danger: true, disabled: !allEntries.length, onClick: confirmClearAll },
        ])
    );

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
        showToast(`Đã xuất ${data.length} mục (${format.toUpperCase()})`);
    }

    // ===== Import (JSON / CSV) =====
    const importBtn = document.getElementById('importBtn');
    const emptyImportBtn = document.getElementById('emptyImportBtn');
    const importFileInput = document.getElementById('importFileInput');

    [importBtn, emptyImportBtn].forEach((btn) => {
        if (btn) btn.addEventListener('click', () => importFileInput.click());
    });

    importFileInput.addEventListener('change', () => {
        const file = importFileInput.files && importFileInput.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
            let entries;
            try {
                let text = String(reader.result || '');
                if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // strip BOM
                const isJson = /\.json$/i.test(file.name) || /^\s*[\[{]/.test(text);
                entries = isJson ? parseJsonHistory(text) : parseCsvHistory(text);
            } catch (err) {
                showToast(`File không hợp lệ: ${err.message}`, 'error');
                importFileInput.value = '';
                return;
            }

            if (!entries.length) {
                showToast('Không tìm thấy mục hợp lệ trong file', 'error');
                importFileInput.value = '';
                return;
            }

            chrome.runtime.sendMessage({ action: 'importHistory', entries }, (response) => {
                importFileInput.value = '';
                if (!response || !response.success) {
                    showToast(`Nhập thất bại: ${response ? response.error : 'lỗi không xác định'}`, 'error');
                    return;
                }
                const { added, skipped, trimmed = 0 } = response;
                let msg = skipped > 0 ? `Đã nhập ${added} mục (bỏ qua ${skipped} trùng)` : `Đã nhập ${added} mục`;
                if (trimmed > 0) msg += ` — đã xoá ${trimmed} mục cũ nhất (giới hạn 200)`;
                showToast(msg, added > 0 ? 'success' : 'error');
                if (added > 0) loadHistory();
            });
        };
        reader.onerror = () => {
            showToast('Không đọc được file', 'error');
            importFileInput.value = '';
        };
        reader.readAsText(file);
    });

    function parseJsonHistory(text) {
        const data = JSON.parse(text);
        const arr = Array.isArray(data) ? data : Array.isArray(data.entries) ? data.entries : null;
        if (!arr) throw new Error('JSON phải là một mảng các mục');
        return arr.map(normalizeImportedEntry).filter(Boolean);
    }

    function parseCsvHistory(text) {
        const rows = parseCsv(text);
        if (rows.length < 2) return [];
        const headers = rows[0].map((h) => h.trim());
        const entries = [];
        for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            if (row.length === 1 && row[0] === '') continue; // skip blank line
            const obj = {};
            headers.forEach((h, idx) => {
                obj[h] = row[idx] != null ? row[idx] : '';
            });
            const norm = normalizeImportedEntry(obj);
            if (norm) entries.push(norm);
        }
        return entries;
    }

    // Index sorts as string → must be ISO or trimming deletes the wrong entries.
    function toIso(v) {
        const d = new Date(v);
        return v && !isNaN(d) ? d.toISOString() : '';
    }

    function normalizeImportedEntry(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const originalText = (raw.originalText ?? '').toString().trim();
        const translation = (raw.translation ?? '').toString().trim();
        if (!originalText && !translation) return null;
        return {
            originalText,
            translation,
            targetLang: (raw.targetLang ?? '').toString().trim() || 'vi',
            source: (raw.source ?? '').toString().trim() || 'unknown',
            pageUrl: (raw.pageUrl ?? '').toString().trim(),
            translatedAt: toIso(raw.translatedAt),
        };
    }

    // RFC-4180-ish CSV parser: handles quoted fields, escaped quotes ("") and
    // newlines inside quotes.
    function parseCsv(text) {
        const rows = [];
        let row = [];
        let field = '';
        let inQuotes = false;
        for (let i = 0; i < text.length; i++) {
            const c = text[i];
            if (inQuotes) {
                if (c === '"') {
                    if (text[i + 1] === '"') {
                        field += '"';
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    field += c;
                }
            } else if (c === '"') {
                inQuotes = true;
            } else if (c === ',') {
                row.push(field);
                field = '';
            } else if (c === '\n') {
                row.push(field);
                rows.push(row);
                row = [];
                field = '';
            } else if (c === '\r') {
                if (text[i + 1] !== '\n') {
                    row.push(field);
                    rows.push(row);
                    row = [];
                    field = '';
                }
            } else {
                field += c;
            }
        }
        if (field !== '' || row.length > 0) {
            row.push(field);
            rows.push(row);
        }
        return rows;
    }

    // Source filter (segmented)
    $('filterChips').addEventListener('click', (e) => {
        const chip = e.target.closest('.seg-item');
        if (!chip || chip.dataset.source === currentSourceFilter) return;
        currentSourceFilter = chip.dataset.source;
        document.querySelectorAll('#filterChips .seg-item').forEach((c) => c.setAttribute('aria-selected', String(c === chip)));
        currentPage = 1;
        applyFilterAndRender();
    });

    function showState(state) {
        loadingState.hidden = state !== 'loading';
        emptyState.hidden = state !== 'empty';
        noResultsState.hidden = state !== 'noResults';
        historyList.hidden = state !== 'list';
    }

    // ===== Helpers =====

    function dayLabel(date) {
        if (isNaN(date)) return 'Không rõ ngày';
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const d = new Date(date);
        d.setHours(0, 0, 0, 0);
        const days = Math.round((today - d) / 86400000);
        if (days === 0) return 'Hôm nay';
        if (days === 1) return 'Hôm qua';
        if (days > 1 && days < 7) return `${days} ngày trước`;
        const opts = { weekday: 'long', day: '2-digit', month: '2-digit' };
        if (d.getFullYear() !== today.getFullYear()) opts.year = 'numeric';
        return d.toLocaleDateString('vi-VN', opts);
    }

    function groupByDate(items) {
        const map = new Map();
        items.forEach((item) => {
            const label = dayLabel(new Date(item.translatedAt));
            if (!map.has(label)) map.set(label, []);
            map.get(label).push(item);
        });
        return [...map.entries()].map(([label, items]) => ({ label, items }));
    }

    function getHostname(url) {
        if (!url) return '';
        try {
            return new URL(url).hostname;
        } catch {
            return '';
        }
    }

    function formatTime(isoStr) {
        const d = new Date(isoStr);
        return isNaN(d) ? '' : d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    }
});
