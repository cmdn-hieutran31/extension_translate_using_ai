// Sổ tay: notes with images, stored as Markdown. Three views of the same text, one at a time:
// - "Soạn" (default): visual editor (contenteditable) — buttons / Cmd+B…, no Markdown knowledge needed.
//   Rendered from Markdown with renderMarkdown(…, {editable}) and written back with htmlToMarkdown().
// - "Markdown": the raw source in a textarea, for people who like typing # / ** / - [ ].
// - "Xem": read-only rendering with code highlighting and copy buttons.
// note.content is the single source of truth; each view is rebuilt from it when shown. Images are pasted, dropped or picked, downscaled,
// and stored apart from the text so the Markdown stays readable: `![tên](img:<id>)`.
// Storage: chrome.storage.local — `notesIndex` [{id, title, updatedAt}], one `note:<id>` per note
// ({id, title, content, images: [imgId], createdAt, updatedAt}) and one `noteimg:<id>` data URL per image.
// "unlimitedStorage" lifts the 10 MB quota so images fit.
// Safety nets, because autosave would otherwise persist an accidental deletion:
// - `noterev:<id>`: up to 30 snapshots per note — every 10 min of editing, and right before any save
//   that deletes a big chunk (≥100 chars or ≥half the note). "Lịch sử" restores one (current state is
//   snapshotted first, so a restore is reversible too).
// - `notesTrash` [{id, title, updatedAt, deletedAt}]: deleted notes keep their data for 30 days.
document.addEventListener('DOMContentLoaded', () => {
    renderIcons();
    lpInitTheme(document.getElementById('themeToggleBtn'));

    const $ = (id) => document.getElementById(id);
    const source = $('source');
    const rich = $('rich');
    const preview = $('preview');
    const editor = $('editor');

    const MAX_IMAGE_SIDE = 1600;
    let index = [];
    let note = null;
    const images = new Map(); // imgId → data URL, for the open note

    // ---------- Storage ----------
    const noteKey = (id) => `note:${id}`;
    const imgKey = (id) => `noteimg:${id}`;
    const revKey = (id) => `noterev:${id}`;
    const REV_EVERY = 10 * 60 * 1000;
    const MAX_REVS = 30;
    const TRASH_DAYS = 30;
    let persisted = null; // the open note as last written to storage: what a snapshot preserves
    let lastRevAt = 0;

    async function getRevisions(id) {
        return (await chrome.storage.local.get(revKey(id)))[revKey(id)] || [];
    }
    async function addRevision(id, snap) {
        if (!snap.content?.trim()) return; // an empty note is nothing worth restoring
        const revs = await getRevisions(id);
        const last = revs[revs.length - 1];
        if (last && last.content === snap.content && last.title === snap.title) return;
        revs.push({ at: snap.updatedAt || Date.now(), title: snap.title || '', content: snap.content || '' });
        await chrome.storage.local.set({ [revKey(id)]: revs.slice(-MAX_REVS) });
        lastRevAt = Date.now();
    }
    const fmtDate = (ts) => new Date(ts).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

    // Saving: at most once every 3 s while editing (typing non-stop still saves every 3 s), Cmd/Ctrl+S saves
    // now, and leaving the page with unsaved changes saves immediately and asks the browser to confirm.
    const SAVE_EVERY = 3000;
    let saveTimer = null;
    let dirty = false; // edits not yet written to storage
    function setSavedState(text, state) {
        const el = $('savedState');
        el.textContent = text;
        el.dataset.state = state;
    }
    function scheduleSave() {
        dirty = true;
        setSavedState('Chưa lưu', 'dirty');
        saveTimer ??= setTimeout(saveNow, SAVE_EVERY);
    }
    async function saveNow() {
        clearTimeout(saveTimer);
        saveTimer = null;
        if (!note) return;
        dirty = false; // before the write: edits made while it runs mark the note dirty again
        setSavedState('Đang lưu…', 'saving');
        const prev = persisted;
        if (prev && prev.content !== note.content) {
            const removed = prev.content.length - note.content.length;
            const bigDelete = prev.content.trim() && (removed >= 100 || (prev.content.length >= 20 && removed >= prev.content.length / 2));
            // Keep the text as it was before a big deletion (and periodically), before autosave overwrites it.
            if (bigDelete || Date.now() - lastRevAt >= REV_EVERY) {
                try {
                    await addRevision(note.id, prev);
                } catch (e) {
                    console.warn('[Sổ tay] Snapshot failed:', e);
                }
            }
        }
        note.updatedAt = Date.now();
        index = [{ id: note.id, title: note.title, updatedAt: note.updatedAt }, ...index.filter((n) => n.id !== note.id)];
        try {
            await chrome.storage.local.set({ [noteKey(note.id)]: note, notesIndex: index });
            persisted = { title: note.title, content: note.content, updatedAt: note.updatedAt };
            if (!dirty) setSavedState(`Đã lưu ${fmtDate(note.updatedAt)}`, 'saved');
        } catch (e) {
            dirty = true;
            setSavedState('Không lưu được', 'error');
            lpToast('Không lưu được ghi chú', { type: 'error', desc: e.message });
        }
        renderList();
    }
    window.addEventListener('beforeunload', (e) => {
        if (!dirty) return;
        saveNow(); // starts writing right away; the browser's "Leave site?" prompt gives it time to finish
        setSavedState('Đang lưu trước khi thoát…', 'saving');
        e.preventDefault();
        e.returnValue = '';
    });
    // Switching tab / window or closing: write pending edits immediately.
    document.addEventListener('visibilitychange', () => document.hidden && dirty && saveNow());
    document.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
            e.preventDefault(); // not the browser's "Save page as…"
            saveNow();
        }
    });

    const blankNote = () => ({ id: crypto.randomUUID(), title: '', content: '', images: [], createdAt: Date.now(), updatedAt: Date.now() });

    // Notes made with the earlier drawing version: keep their text boxes, drop the strokes.
    function migrate(data) {
        if (typeof data.content === 'string') return data;
        const texts = (data.items || []).filter((it) => it.type === 'text' && it.text).map((it) => it.text);
        const { items, ...rest } = data;
        return { ...rest, content: texts.join('\n\n'), images: [] };
    }

    async function openNote(id) {
        if (dirty) await saveNow();
        const data = (await chrome.storage.local.get(noteKey(id)))[noteKey(id)];
        note = data ? migrate(data) : { ...blankNote(), id };
        if (!Array.isArray(note.images)) note.images = [];
        images.clear();
        if (note.images.length) {
            const stored = await chrome.storage.local.get(note.images.map(imgKey));
            note.images.forEach((imgId) => stored[imgKey(imgId)] && images.set(imgId, stored[imgKey(imgId)]));
        }
        $('noteTitle').value = note.title || '';
        persisted = { title: note.title, content: note.content, updatedAt: note.updatedAt };
        // First edit after opening snapshots the note as it was opened (unless a snapshot is recent).
        lastRevAt = (await getRevisions(note.id)).at(-1)?.at || 0;
        dirty = false;
        setSavedState(note.updatedAt ? `Đã lưu ${fmtDate(note.updatedAt)}` : '', 'saved');
        renderList();
        setView(editMode); // opening a note is for working on it: land in the editor, never in "Xem"
    }

    async function createNote() {
        if (dirty) await saveNow();
        note = blankNote();
        images.clear();
        $('noteTitle').value = '';
        setView(editMode);
        persisted = null;
        lastRevAt = Date.now();
        await saveNow();
        $('noteTitle').focus();
    }

    // ---------- Trash: deleted notes keep their data (text, images, history) for 30 days ----------
    let trash = [];
    const saveTrash = () => chrome.storage.local.set({ notesTrash: trash });

    // Nothing to recover: no title, no text, no images and no version history.
    async function isEmptyNote(id) {
        const data = note?.id === id ? note : (await chrome.storage.local.get(noteKey(id)))[noteKey(id)];
        const n = data ? migrate(data) : null;
        const blank = !n || (!n.title?.trim() && !n.content?.trim() && !n.images?.length);
        return blank && !(await getRevisions(id)).length;
    }

    async function deleteNote(id) {
        if (note?.id === id && dirty) await saveNow();
        const entry = index.find((n) => n.id === id) || { id, title: '', updatedAt: Date.now() };
        index = index.filter((n) => n.id !== id);
        if (await isEmptyNote(id)) {
            // Empty notes are removed for good instead of cluttering the trash.
            await chrome.storage.local.set({ notesIndex: index });
            await purgeNotes([id]);
            if (note?.id === id) {
                note = null;
                if (index.length) await openNote(index[0].id);
                else await createNote();
            } else renderList();
            lpToast('Đã xoá ghi chú trống');
            return;
        }
        trash = [{ ...entry, deletedAt: Date.now() }, ...trash.filter((t) => t.id !== id)];
        await chrome.storage.local.set({ notesIndex: index, notesTrash: trash });
        if (note?.id === id) {
            note = null;
            if (index.length) await openNote(index[0].id);
            else await createNote();
        } else renderList();
        renderTrashButton();
        lpToast('Đã chuyển vào thùng rác', {
            desc: `${entry.title || 'Ghi chú không tên'} · giữ ${TRASH_DAYS} ngày`,
            duration: 6000,
            action: { label: 'Hoàn tác', onClick: () => restoreNote(id) },
        });
    }

    async function restoreNote(id) {
        const entry = trash.find((t) => t.id === id);
        if (!entry) return;
        trash = trash.filter((t) => t.id !== id);
        const { deletedAt, ...rest } = entry;
        index = [rest, ...index.filter((n) => n.id !== id)].sort((x, y) => y.updatedAt - x.updatedAt);
        await chrome.storage.local.set({ notesIndex: index, notesTrash: trash });
        renderTrashButton();
        await openNote(id);
    }

    // Permanent: the note, its images and its history.
    async function purgeNotes(ids) {
        if (!ids.length) return;
        const notes = await chrome.storage.local.get(ids.map(noteKey));
        const keys = ids.flatMap((id) => [noteKey(id), revKey(id), ...(notes[noteKey(id)]?.images || []).map(imgKey)]);
        trash = trash.filter((t) => !ids.includes(t.id));
        await chrome.storage.local.remove(keys);
        await saveTrash();
        renderTrashButton();
    }

    function renderTrashButton() {
        $('trashCount').textContent = trash.length ? String(trash.length) : '';
        $('trashBtn').hidden = !trash.length;
    }

    function openTrash() {
        const list = $('trashList');
        list.replaceChildren();
        $('trashEmpty').hidden = trash.length > 0;
        $('emptyTrashBtn').hidden = !trash.length;
        trash.forEach((t) => {
            const li = document.createElement('li');
            li.className = 'nt-trash-item';
            const text = document.createElement('div');
            text.className = 'nt-item-text';
            const title = document.createElement('div');
            title.className = 'nt-item-title';
            title.textContent = t.title || 'Ghi chú không tên';
            const meta = document.createElement('div');
            meta.className = 'nt-item-date';
            const daysLeft = Math.max(0, Math.ceil(TRASH_DAYS - (Date.now() - t.deletedAt) / 86400000));
            meta.textContent = `Xoá lúc ${fmtDate(t.deletedAt)} · tự xoá hẳn sau ${daysLeft} ngày`;
            text.append(title, meta);
            const restore = document.createElement('button');
            restore.type = 'button';
            restore.className = 'btn btn--secondary btn--sm';
            restore.textContent = 'Khôi phục';
            restore.addEventListener('click', async () => {
                $('trashDialog').close();
                await restoreNote(t.id);
                lpToast('Đã khôi phục ghi chú', { desc: t.title || 'Ghi chú không tên' });
            });
            li.append(text, restore, confirmButton('Xoá vĩnh viễn', async () => {
                await purgeNotes([t.id]);
                openTrash();
            }));
            list.append(li);
        });
        if (!$('trashDialog').open) $('trashDialog').showModal();
    }

    // Two-step button for irreversible actions (no native confirm()): first click arms, second acts.
    function confirmButton(label, onConfirm) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn--ghost btn--sm nt-danger';
        b.textContent = label;
        let armed = null;
        b.addEventListener('click', () => {
            if (armed) {
                clearTimeout(armed);
                return onConfirm();
            }
            b.textContent = 'Bấm lần nữa để xoá';
            b.classList.add('is-armed');
            armed = setTimeout(() => {
                armed = null;
                b.textContent = label;
                b.classList.remove('is-armed');
            }, 3000);
        });
        return b;
    }

    $('trashBtn').addEventListener('click', openTrash);
    $('emptyTrashBtn').replaceWith(
        Object.assign(confirmButton('Dọn sạch thùng rác', async () => {
            await purgeNotes(trash.map((t) => t.id));
            openTrash();
        }), { id: 'emptyTrashBtn' })
    );
    $('closeTrashBtn').addEventListener('click', () => $('trashDialog').close());

    function renderList() {
        const list = $('noteList');
        list.replaceChildren();
        index.forEach((n) => {
            const li = document.createElement('li');
            li.className = 'nt-item' + (note?.id === n.id ? ' is-active' : '');
            li.tabIndex = 0;
            const text = document.createElement('div');
            text.className = 'nt-item-text';
            const title = document.createElement('div');
            title.className = 'nt-item-title';
            title.textContent = n.title || 'Ghi chú không tên';
            const date = document.createElement('div');
            date.className = 'nt-item-date';
            date.textContent = fmtDate(n.updatedAt);
            text.append(title, date);
            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'btn btn--ghost btn--xs btn-icon';
            del.setAttribute('aria-label', 'Xoá ghi chú');
            del.innerHTML = icon('trash-2', { size: 14 });
            del.addEventListener('click', (e) => {
                e.stopPropagation();
                deleteNote(n.id);
            });
            li.append(text, del);
            li.addEventListener('click', () => note?.id !== n.id && openNote(n.id));
            li.addEventListener('keydown', (e) => e.key === 'Enter' && li.click());
            list.append(li);
        });
    }

    $('newNoteBtn').addEventListener('click', createNote);
    $('noteTitle').addEventListener('input', () => {
        if (!note) return;
        note.title = $('noteTitle').value.trim();
        scheduleSave();
    });

    // ---------- Preview ----------
    const resolveImage = (url) => images.get(url.slice(4)) || '';
    function renderPreview() {
        preview.innerHTML = renderMarkdown(note?.content || '', resolveImage);
    }
    // Replace the whole text (restore, ticking a task…) and refresh whichever view is showing.
    function setContent(md) {
        note.content = md;
        const view = editor.dataset.view;
        if (view === 'rich') renderRich();
        else if (view === 'write') source.value = md;
        else renderPreview();
        scheduleSave();
    }
    // No live preview while typing: the rendered view is built when switching to "Xem".
    source.addEventListener('input', () => {
        if (!note) return;
        note.content = source.value;
        scheduleSave();
    });

    // ---------- Version history ----------
    let historyRevs = [];
    async function openHistory() {
        if (!note) return;
        if (dirty) await saveNow();
        historyRevs = (await getRevisions(note.id)).slice().reverse(); // newest first
        const list = $('historyList');
        list.replaceChildren();
        $('historyEmpty').hidden = historyRevs.length > 0;
        $('historyBody').hidden = !historyRevs.length;
        historyRevs.forEach((rev, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'nt-rev';
            const t = document.createElement('div');
            t.className = 'nt-item-title';
            t.textContent = fmtDate(rev.at);
            const m = document.createElement('div');
            m.className = 'nt-item-date';
            const diff = rev.content.length - note.content.length;
            m.textContent = `${rev.content.length} ký tự · ${diff === 0 ? 'bằng bản hiện tại' : diff > 0 ? `nhiều hơn ${diff}` : `ít hơn ${-diff}`}`;
            b.append(t, m);
            b.addEventListener('click', () => selectRevision(i));
            list.append(b);
        });
        if (historyRevs.length) selectRevision(0);
        $('historyDialog').showModal();
    }
    function selectRevision(i) {
        [...$('historyList').children].forEach((b, k) => b.classList.toggle('is-active', k === i));
        const rev = historyRevs[i];
        $('historyPreview').innerHTML = renderMarkdown(rev.content, (url) => images.get(url.slice(4)) || '');
        $('historyRestore').onclick = () => restoreRevision(rev);
    }
    async function restoreRevision(rev) {
        // The current text becomes a snapshot first, so restoring is itself undoable from this dialog.
        await addRevision(note.id, { title: note.title, content: note.content, updatedAt: Date.now() });
        note.title = rev.title;
        note.content = rev.content;
        $('noteTitle').value = rev.title;
        setContent(rev.content);
        await saveNow();
        $('historyDialog').close();
        lpToast('Đã khôi phục phiên bản', { desc: `Bản lúc ${fmtDate(rev.at)}. Bản vừa thay vẫn còn trong Lịch sử.` });
    }
    $('historyBtn').addEventListener('click', openHistory);
    $('closeHistoryBtn').addEventListener('click', () => $('historyDialog').close());

    // "Sao chép" on a code block.
    preview.addEventListener('click', async (e) => {
        const btn = e.target.closest('.md-copy');
        if (!btn) return;
        try {
            await navigator.clipboard.writeText(btn.closest('.md-code').querySelector('code').textContent);
            btn.textContent = 'Đã chép ✓';
        } catch {
            btn.textContent = 'Không chép được';
        }
        setTimeout(() => (btn.textContent = 'Sao chép'), 1500);
    });

    // Tick a task in the preview → flip its "[ ]" / "[x]" in the source.
    preview.addEventListener('change', (e) => {
        const box = e.target.closest('input[type="checkbox"][data-line]');
        if (!box) return;
        const lines = note.content.split('\n');
        const i = Number(box.dataset.line);
        lines[i] = lines[i].replace(/\[( |x|X)\]/, box.checked ? '[x]' : '[ ]');
        note.content = lines.join('\n');
        scheduleSave();
    });

    // ---------- Editing helpers (execCommand keeps the textarea's native undo working) ----------
    function insertText(text) {
        source.focus();
        if (!document.execCommand('insertText', false, text)) {
            source.setRangeText(text, source.selectionStart, source.selectionEnd, 'end');
            source.dispatchEvent(new Event('input'));
        }
    }
    function wrap(before, after = before, placeholder = '') {
        const { selectionStart: s, selectionEnd: e } = source;
        const sel = source.value.slice(s, e) || placeholder;
        insertText(before + sel + after);
        // Select the wrapped text so the user can keep typing over a placeholder.
        source.setSelectionRange(s + before.length, s + before.length + sel.length);
    }
    function prefixLines(makePrefix) {
        const v = source.value;
        const start = v.lastIndexOf('\n', source.selectionStart - 1) + 1;
        let end = v.indexOf('\n', source.selectionEnd);
        if (end === -1) end = v.length;
        const block = v.slice(start, end).split('\n').map((l, i) => makePrefix(i) + l).join('\n');
        source.setSelectionRange(start, end);
        insertText(block);
    }

    const ACTIONS = {
        heading: () => prefixLines(() => '## '),
        bold: () => wrap('**', '**', 'chữ đậm'),
        italic: () => wrap('*', '*', 'chữ nghiêng'),
        list: () => prefixLines(() => '- '),
        ordered: () => prefixLines((i) => `${i + 1}. `),
        task: () => prefixLines(() => '- [ ] '),
        quote: () => prefixLines(() => '> '),
        code: () => (source.value.slice(source.selectionStart, source.selectionEnd).includes('\n') ? wrap('```\n', '\n```') : wrap('`', '`', 'mã')),
        table: () => {
            // Start the table on its own line, then select the first header so typing replaces it.
            const before = source.value.slice(0, source.selectionStart);
            const lead = before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : '';
            const start = source.selectionStart + lead.length + 2;
            insertText(`${lead}| Cột 1 | Cột 2 |\n| --- | --- |\n|  |  |\n`);
            source.setSelectionRange(start, start + 5);
        },
        link: () => {
            const sel = source.value.slice(source.selectionStart, source.selectionEnd);
            if (/^https?:\/\//.test(sel)) wrap('[liên kết](', ')');
            else wrap('[', '](https://)', 'chữ hiển thị');
        },
    };
    document.querySelectorAll('.nt-toolbar > .btn').forEach((b) => b.addEventListener('mousedown', (e) => e.preventDefault())); // keep the selection
    document.querySelectorAll('[data-md]').forEach((b) =>
        b.addEventListener('click', () => {
            if (editor.dataset.view === 'preview') setView(editMode);
            (editor.dataset.view === 'rich' ? RICH : ACTIONS)[b.dataset.md]();
        })
    );

    const LIST_ITEM = /^(\s*)([-*+]|(\d+)[.)])\s+(\[[ xX]\]\s+)?/;
    source.addEventListener('keydown', (e) => {
        const mod = e.metaKey || e.ctrlKey;
        if (mod && !e.shiftKey && !e.altKey) {
            const act = { b: 'bold', i: 'italic', k: 'link' }[e.key.toLowerCase()];
            if (act) {
                e.preventDefault();
                ACTIONS[act]();
                return;
            }
        }
        if (e.isComposing) return; // Vietnamese IME: Enter confirms the composition
        const v = source.value;
        const lineStart = v.lastIndexOf('\n', source.selectionStart - 1) + 1;
        const line = v.slice(lineStart, source.selectionStart);
        const m = line.match(LIST_ITEM);
        // Enter in a list continues it ("- ", "2. ", "- [ ] "); Enter on an empty item ends the list.
        if (e.key === 'Enter' && !e.shiftKey && !mod && m && source.selectionStart === source.selectionEnd) {
            e.preventDefault();
            if (line.trim() === m[0].trim()) {
                // Replace "\n- [ ] " with "\n" (inserting a non-empty string: an empty insert at the end of
                // the textarea leaves the caret before the trailing newline in Chrome).
                const from = Math.max(0, lineStart - 1);
                source.setSelectionRange(from, source.selectionStart);
                insertText(from < lineStart ? '\n' : '');
                return;
            }
            const marker = m[3] ? `${Number(m[3]) + 1}${m[2].slice(-1)}` : m[2];
            insertText(`\n${m[1]}${marker} ${m[4] ? '[ ] ' : ''}`);
            return;
        }
        // Tab / Shift+Tab on a list line indents / outdents it; elsewhere Tab keeps moving focus.
        if (e.key === 'Tab' && LIST_ITEM.test(v.slice(lineStart))) {
            e.preventDefault();
            const caret = source.selectionStart;
            if (e.shiftKey) {
                const lead = v.slice(lineStart).match(/^ {1,2}/)?.[0].length || 0;
                if (!lead) return;
                source.setSelectionRange(lineStart, lineStart + lead);
                insertText('');
                source.setSelectionRange(caret - lead, caret - lead);
            } else {
                source.setSelectionRange(lineStart, lineStart);
                insertText('  ');
                source.setSelectionRange(caret + 2, caret + 2);
            }
        }
    });

    // ---------- Images ----------
    // Downscale big photos and re-encode as WebP: a phone screenshot drops from MBs to ~100–300 KB.
    async function imageToDataUrl(file) {
        const original = await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result);
            r.onerror = () => reject(r.error);
            r.readAsDataURL(file);
        });
        if (file.type === 'image/gif' || file.type === 'image/svg+xml') return original; // keep animation / vectors
        const bmp = await createImageBitmap(file);
        const k = Math.min(1, MAX_IMAGE_SIDE / Math.max(bmp.width, bmp.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bmp.width * k);
        canvas.height = Math.round(bmp.height * k);
        canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
        const webp = canvas.toDataURL('image/webp', 0.85);
        return webp.length < original.length ? webp : original;
    }

    async function addImages(files) {
        const list = [...files].filter((f) => f.type.startsWith('image/'));
        if (!list.length || !note) return;
        for (const file of list) {
            try {
                const dataUrl = await imageToDataUrl(file);
                const imgId = crypto.randomUUID().slice(0, 8);
                await chrome.storage.local.set({ [imgKey(imgId)]: dataUrl });
                images.set(imgId, dataUrl);
                note.images.push(imgId);
                const alt = (file.name || 'ảnh').replace(/\.[^.]+$/, '').replace(/[[\]"<>&]/g, '');
                if (editor.dataset.view === 'rich') richExec('insertHTML', `<img src="${dataUrl}" data-img="${imgId}" alt="${alt}"><br>`);
                else {
                    if (editor.dataset.view === 'preview') setView('write');
                    insertText(`![${alt}](img:${imgId})\n`);
                }
            } catch (e) {
                lpToast('Không thêm được ảnh', { type: 'error', desc: e.message });
            }
        }
        // ponytail: images removed from the text stay stored until the note is deleted (native undo can
        // bring the reference back); add a cleanup pass if storage use ever matters.
    }

    $('imageBtn').addEventListener('click', () => $('imageInput').click());
    $('imageInput').addEventListener('change', (e) => {
        addImages(e.target.files);
        e.target.value = '';
    });
    source.addEventListener('paste', (e) => {
        const files = [...(e.clipboardData?.files || [])];
        if (files.some((f) => f.type.startsWith('image/'))) {
            e.preventDefault();
            addImages(files);
        }
    });
    source.addEventListener('dragover', (e) => {
        if (![...e.dataTransfer.types].includes('Files')) return;
        e.preventDefault();
        source.classList.add('is-dropping');
    });
    source.addEventListener('dragleave', () => source.classList.remove('is-dropping'));
    source.addEventListener('drop', (e) => {
        source.classList.remove('is-dropping');
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        addImages(e.dataTransfer.files);
    });

    // ---------- Visual editor ("Soạn") ----------
    const escHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const CHECKBOX = '<input type="checkbox" contenteditable="false">';
    document.execCommand('defaultParagraphSeparator', false, 'p');

    function renderRich() {
        rich.innerHTML = renderMarkdown(note?.content || '', resolveImage, { editable: true });
    }
    // Remember the caret while the editor is unfocused (file picker, link prompt) so inserts land there.
    let richRange = null;
    document.addEventListener('selectionchange', () => {
        const sel = getSelection();
        if (sel.rangeCount && rich.contains(sel.anchorNode)) richRange = sel.getRangeAt(0).cloneRange();
    });
    function richExec(cmd, value = null) {
        if (document.activeElement !== rich) {
            rich.focus();
            if (richRange && rich.contains(richRange.startContainer)) {
                const sel = getSelection();
                sel.removeAllRanges();
                sel.addRange(richRange);
            }
        }
        document.execCommand(cmd, false, value);
        richChanged();
    }
    // Put a checkbox at the start of a list item and keep the caret after it (not before it).
    function addBox(li) {
        const sel = getSelection();
        const caretInLi = sel.rangeCount && li.contains(sel.anchorNode);
        li.insertAdjacentHTML('afterbegin', CHECKBOX + '\u00a0');
        if (caretInLi && !li.textContent.trim()) {
            const r = document.createRange();
            r.setStart(li.childNodes[1], 1);
            sel.removeAllRanges();
            sel.addRange(r);
        }
    }
    const taskText = (li) => [...li.childNodes].filter((n) => n.nodeName !== 'INPUT').map((n) => n.textContent).join('').trim();
    function richChanged() {
        if (!note) return;
        rich.querySelectorAll('li.md-task').forEach((li) => {
            if (li.querySelector(':scope > input[type="checkbox"]')) return;
            // Enter in a task list clones the class but not the box → new empty item gets one.
            // A filled item without a box means the user deleted it → plain list item.
            if (!li.textContent.trim()) addBox(li);
            else li.classList.remove('md-task');
        });
        note.content = htmlToMarkdown(rich);
        scheduleSave();
    }
    const blockIs = (tag) => String(document.queryCommandValue('formatBlock')).toLowerCase() === tag;
    const closestInRich = (sel) => {
        const node = getSelection().anchorNode;
        const el = node && (node.nodeType === 1 ? node : node.parentElement)?.closest(sel);
        return el && rich.contains(el) ? el : null;
    };
    const RICH = {
        heading: () => richExec('formatBlock', blockIs('h2') ? 'p' : 'h2'),
        bold: () => richExec('bold'),
        italic: () => richExec('italic'),
        list: () => richExec('insertUnorderedList'),
        ordered: () => richExec('insertOrderedList'),
        task: () => {
            // A real list first (insertHTML drops <ul> wrappers in Chrome), then mark the item as a task.
            if (!closestInRich('li')) richExec('insertUnorderedList');
            const li = closestInRich('li');
            if (!li) return;
            const box = li.querySelector(':scope > input[type="checkbox"]');
            if (box) {
                box.remove();
                li.classList.remove('md-task');
            } else {
                li.classList.add('md-task');
                addBox(li);
            }
            richChanged();
        },
        quote: () => richExec('formatBlock', blockIs('blockquote') ? 'p' : 'blockquote'),
        code: () => {
            const sel = getSelection().toString();
            if (sel && !sel.includes('\n')) richExec('insertHTML', `<code>${escHtml(sel)}</code>&nbsp;`);
            else richExec('insertHTML', `<pre><code>${escHtml(sel) || '<br>'}</code></pre><p><br></p>`);
        },
        link: () => {
            const sel = getSelection();
            const saved = sel.rangeCount && rich.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : richRange;
            const url = (prompt('Dán liên kết (https://…)', 'https://') || '').trim();
            if (!/^(https?:\/\/.+|mailto:.+)/i.test(url)) return;
            richRange = saved;
            const text = saved && !saved.collapsed ? saved.toString() : '';
            if (text) richExec('createLink', url);
            else richExec('insertHTML', `<a href="${escHtml(url)}">${escHtml(url)}</a>&nbsp;`);
        },
        table: () => richExec('insertHTML', '<table><thead><tr><th>Cột 1</th><th>Cột 2</th></tr></thead><tbody><tr><td><br></td><td><br></td></tr></tbody></table><p><br></p>'),
    };

    rich.addEventListener('input', richChanged);
    rich.addEventListener('click', (e) => {
        if (e.target.matches('input[type="checkbox"]')) return setTimeout(richChanged); // after the box toggles
        const a = e.target.closest('a');
        if (a && (e.metaKey || e.ctrlKey)) window.open(a.href, '_blank', 'noopener'); // Cmd/Ctrl+click opens links
    });
    rich.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            RICH.link();
            return;
        }
        // Enter on an empty task ends the list (the box keeps the item "non-empty" for the browser).
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
            const li = closestInRich('li.md-task');
            if (li && !taskText(li)) {
                e.preventDefault();
                li.querySelector(':scope > input[type="checkbox"]')?.remove();
                li.classList.remove('md-task');
                li.textContent = '';
                li.append(document.createElement('br'));
                const r = document.createRange();
                r.setStart(li, 0);
                getSelection().removeAllRanges();
                getSelection().addRange(r);
                document.execCommand('insertUnorderedList'); // toggles this item out of the list
                richChanged();
            }
        }
    });
    // Pasted content goes through Markdown and back: keeps headings / lists / bold / links / tables, drops
    // everything else (styles, scripts, trackers) — the editor only ever holds renderMarkdown output.
    rich.addEventListener('paste', (e) => {
        const files = [...(e.clipboardData?.files || [])];
        e.preventDefault();
        if (files.some((f) => f.type.startsWith('image/'))) return addImages(files);
        const html = e.clipboardData.getData('text/html');
        if (html) {
            const md = htmlToMarkdown(new DOMParser().parseFromString(html, 'text/html').body);
            richExec('insertHTML', renderMarkdown(md, resolveImage, { editable: true }));
        } else richExec('insertText', e.clipboardData.getData('text/plain'));
    });
    rich.addEventListener('dragover', (e) => {
        if (![...e.dataTransfer.types].includes('Files')) return;
        e.preventDefault();
        rich.classList.add('is-dropping');
    });
    rich.addEventListener('dragleave', () => rich.classList.remove('is-dropping'));
    rich.addEventListener('drop', (e) => {
        rich.classList.remove('is-dropping');
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        addImages(e.dataTransfer.files);
    });

    // ---------- View mode: Soạn (visual) | Markdown | Xem ----------
    let editMode = 'rich'; // the editor a note opens in; remembered (never "Xem")
    try { editMode = localStorage.getItem('notesEditMode') === 'write' ? 'write' : 'rich'; } catch { /* private mode */ }

    function setView(view) {
        if (!['rich', 'write', 'preview'].includes(view)) view = editMode;
        if (view !== 'preview') {
            editMode = view;
            try { localStorage.setItem('notesEditMode', view); } catch { /* private mode */ }
        }
        editor.dataset.view = view;
        document.querySelectorAll('.seg [data-view]').forEach((b) => {
            const on = b.dataset.view === view;
            b.classList.toggle('is-active', on);
            b.setAttribute('aria-checked', String(on));
        });
        if (!note) return;
        if (view === 'rich') {
            renderRich();
            rich.focus();
        } else if (view === 'write') {
            source.value = note.content;
            source.focus();
        } else renderPreview();
    }
    document.querySelectorAll('.seg [data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
    // Double-click the rendered note to go back to editing.
    preview.addEventListener('dblclick', (e) => {
        if (!e.target.closest('a, input, button')) setView(editMode);
    });
    document.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e') {
            e.preventDefault();
            setView(editor.dataset.view === 'preview' ? editMode : 'preview');
        }
    });

    // ---------- Note list visibility (more room for the editor) ----------
    const page = document.querySelector('.nt-page');
    function setListHidden(hidden) {
        page.classList.toggle('is-list-hidden', hidden);
        const btn = $('toggleListBtn');
        btn.setAttribute('aria-pressed', String(hidden));
        btn.setAttribute('aria-label', hidden ? 'Hiện danh sách ghi chú' : 'Ẩn danh sách ghi chú');
        try { localStorage.setItem('notesListHidden', hidden ? '1' : ''); } catch { /* private mode */ }
    }
    $('toggleListBtn').addEventListener('click', () => setListHidden(!page.classList.contains('is-list-hidden')));
    try { setListHidden(localStorage.getItem('notesListHidden') === '1'); } catch { /* private mode */ }

    // ---------- Start ----------
    (async () => {
        const { notesIndex, notesTrash } = await chrome.storage.local.get(['notesIndex', 'notesTrash']);
        index = Array.isArray(notesIndex) ? notesIndex : [];
        trash = Array.isArray(notesTrash) ? notesTrash : [];
        // Purge expired trash, and empty notes that ended up there before empty ones were deleted directly.
        const toPurge = [];
        for (const t of trash) {
            if (Date.now() - t.deletedAt > TRASH_DAYS * 86400000 || (await isEmptyNote(t.id))) toPurge.push(t.id);
        }
        await purgeNotes(toPurge);
        renderTrashButton();
        if (index.length) await openNote(index[0].id);
        else await createNote();
    })();
});
