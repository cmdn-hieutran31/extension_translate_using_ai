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
                const { added, skipped } = response;
                const msg =
                    skipped > 0 ? `Đã nhập ${added} mục (bỏ qua ${skipped} trùng)` : `Đã nhập ${added} mục`;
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
            translatedAt: (raw.translatedAt ?? '').toString().trim(),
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
