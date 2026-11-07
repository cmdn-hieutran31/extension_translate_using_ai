# Flashcard Enrichment + Nút "Chi tiết" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Khi lưu một từ tiếng Anh thành thẻ, tự bổ sung phiên âm, file phát âm thật, định nghĩa tiếng Anh, ví dụ và từ đồng nghĩa từ Free Dictionary API; phát âm ưu tiên file audio thật; thêm nút "Chi tiết" rõ ràng trên mỗi thẻ.

**Architecture:** Một module thuần `shared/dictionary.js` (parse + fetch, có self-check chạy bằng node) được service worker `importScripts`. Background lưu thẻ như cũ rồi chạy enrichment bất đồng bộ (không chặn việc lưu), ghi thêm trường vào thẻ qua `updateFlashcard`; trang Thẻ từ gọi backfill cho thẻ cũ. Một helper phát âm dùng chung `shared/pronounce.js` thay cho 2 bản `speechSynthesis` trùng lặp ở `flashcards.js` và `study.js`.

**Tech Stack:** Chrome MV3, vanilla JS (không build, không package.json), IndexedDB, Free Dictionary API `https://api.dictionaryapi.dev/api/v2/entries/en/<word>` (miễn phí, không key), Web Speech API làm fallback, Playwright (cài sẵn ở `/private/tmp/claude-502/exttest`) để kiểm thử e2e.

## Global Constraints

- Mọi chữ giao diện bằng tiếng Việt; comment code bằng tiếng Anh.
- Không thêm dependency, không build step. Script trang nạp theo thứ tự: `icons.js` → `ui.js` → helper chung → script trang.
- Dữ liệu từ API/thẻ là không tin cậy: chỉ gán qua `textContent`/dựng DOM, không `innerHTML` chuỗi thô (xem `escapeHtml` quirk trong `.claude/CLAUDE.md`).
- Enrichment **không được** làm chậm hay làm hỏng việc lưu thẻ: lưu trước, bổ sung sau; lỗi mạng chỉ log, không ném.
- Chỉ tra từ điển cho chuỗi giống tiếng Anh, tối đa 3 từ: `/^[A-Za-z][A-Za-z'’ -]{0,40}$/`.
- Không ghi đè dữ liệu người dùng đã có: `example` chỉ được điền khi đang rỗng.
- 404 từ API = "không có trong từ điển" → vẫn đặt `enrichedAt` để không tra lại; lỗi mạng/timeout → không đặt `enrichedAt` để lần sau thử lại.
- Timeout gọi từ điển: 4000 ms (dùng `fetchWithTimeout` có sẵn trong `src/background.js`).
- **Ngoài phạm vi (YAGNI):** Gemini TTS. Endpoint TTS mới (`/v1beta/interactions`) chưa được kiểm chứng; fallback là giọng `speechSynthesis` sẵn có. Làm sau nếu audio từ điển + giọng máy chưa đủ.
- **Điều kiện trước Task 1:** 31 file thay đổi từ các đợt trước phải được commit (người dùng duyệt) để mỗi task bên dưới có commit riêng, sạch.

## Data model (thêm vào thẻ trong store `flashcards`)

```js
{
  // ...các trường hiện có...
  phonetic: '/ˌser.ənˈdɪp.ə.ti/',   // '' nếu không có
  audioUrl: 'https://api.dictionaryapi.dev/media/pronunciations/en/xxx-us.mp3', // '' nếu không có
  definitions: [{ pos: 'Danh từ', definition: 'The occurrence of ...', example: '...' }], // tối đa 6
  synonyms: ['luck', 'chance'],     // tối đa 8
  enrichedAt: '2026-11-07T...Z',    // có = đã tra xong (kể cả không tìm thấy)
}
```

## File Structure

| File | Trách nhiệm |
|---|---|
| `shared/dictionary.js` (mới) | Parse JSON Free Dictionary → object chuẩn; `lookup(word, fetchFn)`; self-check node |
| `shared/pronounce.js` (mới) | `lpPronounce(text, {audioUrl, slow})`: phát audio thật, lỗi thì fallback `speechSynthesis` + chọn giọng; self-check node cho đoán ngôn ngữ |
| `src/background.js` | `importScripts` dictionary.js; `enrichFlashcard(id)`; gọi sau `saveFlashcard`; action `enrichFlashcards` (backfill) |
| `manifest.json` | thêm host permission `https://api.dictionaryapi.dev/*` |
| `pages/flashcards/flashcards.{html,js,css}` | nút "Chi tiết"; phiên âm trên thẻ + drawer; mục "Định nghĩa"; gộp từ đồng nghĩa; dùng `lpPronounce`; kích hoạt backfill |
| `pages/flashcards/study.{html,js,css}` | phiên âm dưới từ (dạng chọn nghĩa, gõ nghĩa); dùng `lpPronounce` |
| `.claude/CLAUDE.md` | schema mới, action mới, bỏ dòng `theme.css`/`page.css` đã xoá |

---

### Task 1: Module từ điển `shared/dictionary.js`

**Files:**
- Create: `shared/dictionary.js`

**Interfaces:**
- Produces: `globalThis.LingoDict = { isLookupCandidate(word): boolean, parseEntries(json): Enrichment|null, lookup(word, fetchFn): Promise<Enrichment|null|'not_found'> }`
  - `Enrichment = { phonetic: string, audioUrl: string, definitions: {pos, definition, example}[], synonyms: string[], firstExample: string }`
  - `lookup` trả `'not_found'` khi HTTP 404, `null` khi chuỗi không phải ứng viên, **ném lỗi** khi lỗi mạng/HTTP khác (để caller biết mà thử lại sau).

- [ ] **Step 1: Viết self-check (test) trước, phần implementation để trống**

Tạo `shared/dictionary.js` với nội dung:

```js
// Free Dictionary API (api.dictionaryapi.dev) → normalized enrichment for flashcards.
// Pure module: no DOM / chrome APIs. Loaded by the service worker via importScripts,
// exposes globalThis.LingoDict. Run `node shared/dictionary.js` to execute self-checks.
(function () {
    const LingoDict = {};
    globalThis.LingoDict = LingoDict;

    // Self-checks (node only).
    if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
        const assert = require('assert');
        const FIXTURE = [
            {
                word: 'resilient',
                phonetics: [
                    { text: '/rɪˈzɪl.jənt/', audio: '' },
                    { audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/resilient-uk.mp3' },
                    { audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/resilient-us.mp3' },
                ],
                meanings: [
                    {
                        partOfSpeech: 'adjective',
                        definitions: [
                            { definition: 'Returning quickly to a previous state.', example: 'She is resilient.', synonyms: ['tough'] },
                            { definition: 'Able to recover quickly.' },
                            { definition: 'Third definition, dropped (max 2 per part of speech).' },
                        ],
                        synonyms: ['bendable', 'flexible', 'tough'],
                    },
                    { partOfSpeech: 'noun', definitions: [{ definition: 'A resilient thing.' }], synonyms: [] },
                ],
            },
        ];

        // isLookupCandidate
        assert.strictEqual(LingoDict.isLookupCandidate('serendipity'), true);
        assert.strictEqual(LingoDict.isLookupCandidate('take off'), true);
        assert.strictEqual(LingoDict.isLookupCandidate('one two three four'), false, 'max 3 words');
        assert.strictEqual(LingoDict.isLookupCandidate('xin chào'), false, 'non-English letters');
        assert.strictEqual(LingoDict.isLookupCandidate('The weather is nice.'), false);
        assert.strictEqual(LingoDict.isLookupCandidate(''), false);

        // parseEntries
        const r = LingoDict.parseEntries(FIXTURE);
        assert.strictEqual(r.phonetic, '/rɪˈzɪl.jənt/');
        assert.ok(r.audioUrl.endsWith('-us.mp3'), 'prefers US audio');
        assert.deepStrictEqual(r.definitions.map((d) => d.pos), ['Tính từ', 'Tính từ', 'Danh từ']);
        assert.strictEqual(r.definitions[0].example, 'She is resilient.');
        assert.strictEqual(r.definitions[1].example, '');
        assert.deepStrictEqual(r.synonyms, ['tough', 'bendable', 'flexible']);
        assert.strictEqual(r.firstExample, 'She is resilient.');
        assert.strictEqual(LingoDict.parseEntries([]), null);
        assert.strictEqual(LingoDict.parseEntries({ title: 'No Definitions Found' }), null);

        // lookup with a fake fetch
        (async () => {
            const ok = await LingoDict.lookup('Resilient ', async (url) => {
                assert.strictEqual(url, 'https://api.dictionaryapi.dev/api/v2/entries/en/resilient');
                return { status: 200, ok: true, json: async () => FIXTURE };
            });
            assert.strictEqual(ok.phonetic, '/rɪˈzɪl.jənt/');
            assert.strictEqual(await LingoDict.lookup('asdfqwer', async () => ({ status: 404, ok: false })), 'not_found');
            assert.strictEqual(await LingoDict.lookup('xin chào', async () => assert.fail('must not fetch')), null);
            await assert.rejects(LingoDict.lookup('word', async () => ({ status: 500, ok: false })));
            console.log('dictionary.js self-checks passed');
        })().catch((e) => { console.error(e); process.exit(1); });
    }
})();
```

- [ ] **Step 2: Chạy self-check, xác nhận FAIL**

Run: `node shared/dictionary.js`
Expected: FAIL với `TypeError: LingoDict.isLookupCandidate is not a function`

- [ ] **Step 3: Viết implementation**

Thay dòng `const LingoDict = {};` bằng:

```js
    const API = 'https://api.dictionaryapi.dev/api/v2/entries/en/';
    const MAX_DEFINITIONS = 6;
    const DEFS_PER_POS = 2;
    const MAX_SYNONYMS = 8;
    const POS_VI = {
        noun: 'Danh từ', verb: 'Động từ', adjective: 'Tính từ', adverb: 'Trạng từ',
        pronoun: 'Đại từ', preposition: 'Giới từ', conjunction: 'Liên từ', interjection: 'Thán từ',
    };
    const CANDIDATE = /^[A-Za-z][A-Za-z'’ -]{0,40}$/;
    const str = (v) => (typeof v === 'string' ? v.trim() : '');

    function isLookupCandidate(word) {
        const w = str(word);
        return CANDIDATE.test(w) && w.split(/\s+/).length <= 3;
    }

    function parseEntries(json) {
        if (!Array.isArray(json) || !json.length) return null;
        const phonetics = json.flatMap((e) => (Array.isArray(e.phonetics) ? e.phonetics : []));
        const phonetic = str(json.find((e) => str(e.phonetic))?.phonetic) || str(phonetics.find((p) => str(p.text))?.text);
        const audios = phonetics.map((p) => str(p.audio)).filter(Boolean);
        const audioUrl = audios.find((a) => a.endsWith('-us.mp3')) || audios[0] || '';

        const definitions = [];
        const synonyms = new Set();
        for (const entry of json) {
            for (const m of entry.meanings || []) {
                const pos = POS_VI[m.partOfSpeech] || str(m.partOfSpeech);
                for (const d of (m.definitions || []).slice(0, DEFS_PER_POS)) {
                    (d.synonyms || []).forEach((s) => str(s) && synonyms.add(str(s)));
                    if (definitions.length < MAX_DEFINITIONS && str(d.definition)) {
                        definitions.push({ pos, definition: str(d.definition), example: str(d.example) });
                    }
                }
                (m.synonyms || []).forEach((s) => str(s) && synonyms.add(str(s)));
            }
        }
        if (!definitions.length && !phonetic && !audioUrl) return null;
        return {
            phonetic,
            audioUrl,
            definitions,
            synonyms: [...synonyms].slice(0, MAX_SYNONYMS),
            firstExample: definitions.find((d) => d.example)?.example || '',
        };
    }

    // fetchFn(url) → Response-like {status, ok, json()}. Throws on network / non-404 HTTP errors.
    async function lookup(word, fetchFn) {
        if (!isLookupCandidate(word)) return null;
        const res = await fetchFn(API + encodeURIComponent(str(word).toLowerCase()));
        if (res.status === 404) return 'not_found';
        if (!res.ok) throw new Error(`Dictionary API error: ${res.status}`);
        return parseEntries(await res.json()) || 'not_found';
    }

    const LingoDict = { isLookupCandidate, parseEntries, lookup };
```

- [ ] **Step 4: Chạy self-check, xác nhận PASS**

Run: `node shared/dictionary.js && node --check shared/dictionary.js`
Expected: `dictionary.js self-checks passed`

- [ ] **Step 5: Commit**

```bash
git add shared/dictionary.js
git commit -m "feat(flashcards): add Free Dictionary API parser module"
```

---

### Task 2: Enrichment ở background (lưu thẻ mới + backfill)

**Files:**
- Modify: `manifest.json` (`host_permissions`)
- Modify: `src/background.js` (đầu file cạnh `importScripts('../shared/fsrs.js')`; nhánh `saveFlashcard` trong `onMessage`; thêm hàm sau `updateFlashcard`)
- Modify: `.claude/CLAUDE.md` (schema + bảng message)
- Test: `/private/tmp/claude-502/exttest/enrich-check.mjs` (script e2e ngoài repo)

**Interfaces:**
- Consumes: `LingoDict.lookup(word, fetchFn)` (Task 1); `updateFlashcard(id, data)`, `getAllFlashcards()`, `fetchWithTimeout(url, {timeout})` có sẵn trong `src/background.js`.
- Produces: `enrichFlashcard(card): Promise<object|null>`; message action `enrichFlashcards` → `{success, enriched: number}`; các trường thẻ `phonetic, audioUrl, definitions, synonyms, enrichedAt` (xem Data model).

- [ ] **Step 1: Viết test e2e trước**

Tạo `/private/tmp/claude-502/exttest/enrich-check.mjs`:

```js
// E2E: saving an English word enriches it; non-English / 404 words get enrichedAt without data.
import { chromium } from 'playwright';
import assert from 'assert';
const EXT = '/Users/hieu.tran/Documents/working/AI/extension_translate';
const ctx = await chromium.launchPersistentContext('', { channel: 'chromium', headless: true,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); sw ??= await ctx.waitForEvent('serviceworker');
const id = sw.url().split('/')[2];
const p = await ctx.newPage();
await p.goto(`chrome-extension://${id}/pages/popup/popup.html`);
const send = (m) => p.evaluate((x) => chrome.runtime.sendMessage(x), m);
const save = async (word) => (await send({ action: 'saveFlashcard', data: { word, translation: 'x' } })).data.id;
const ids = { en: await save('resilient'), vi: await save('xin chào'), missing: await save('asdfqwerzx') };
await p.waitForTimeout(5000);
const cards = (await send({ action: 'getFlashcards' })).data;
const byId = Object.fromEntries(cards.map((c) => [c.id, c]));
const en = byId[ids.en];
assert.ok(en.enrichedAt, 'english word enriched');
assert.ok(en.audioUrl.startsWith('https://api.dictionaryapi.dev/media/'), 'audio url');
assert.ok(en.definitions.length > 0, 'definitions');
assert.ok(!byId[ids.vi].enrichedAt, 'non-English skipped (not a candidate)');
assert.ok(byId[ids.missing].enrichedAt && !byId[ids.missing].definitions?.length, '404 marked, no data');
// backfill: strip enrichment then ask background to refill
await send({ action: 'updateFlashcard', id: ids.en, data: { enrichedAt: null, definitions: [], audioUrl: '', phonetic: '' } });
const bf = await send({ action: 'enrichFlashcards' });
assert.ok(bf.success && bf.enriched >= 1, 'backfill enriched');
const again = (await send({ action: 'getFlashcards' })).data.find((c) => c.id === ids.en);
assert.ok(again.audioUrl, 'backfill restored audio');
console.log('enrich-check passed');
await ctx.close();
```

- [ ] **Step 2: Chạy, xác nhận FAIL**

Run: `cd /private/tmp/claude-502/exttest && node enrich-check.mjs`
Expected: FAIL với `AssertionError: english word enriched`

- [ ] **Step 3: Thêm host permission**

Trong `manifest.json`, thêm dòng cuối mảng `host_permissions`:

```json
    "https://api.languagetool.org/*",
    "https://api.dictionaryapi.dev/*"
```

- [ ] **Step 4: Nạp module + hàm enrichment trong `src/background.js`**

Ngay dưới `importScripts('../shared/fsrs.js');` thêm:

```js
// Free Dictionary parser (defines self.LingoDict).
importScripts('../shared/dictionary.js');
```

Ngay sau hàm `updateFlashcard` thêm:

```js
// ========== Flashcard enrichment (Free Dictionary API) ==========
// Adds phonetic / audio / definitions / synonyms. Never throws; returns the updated card or null.
// 'not_found' still sets enrichedAt so we don't retry; network errors leave it unset for a later retry.
async function enrichFlashcard(card) {
    if (!card || card.enrichedAt || !LingoDict.isLookupCandidate(card.word)) return null;
    try {
        const r = await LingoDict.lookup(card.word, (url) => fetchWithTimeout(url, { timeout: 4000 }));
        if (r === null) return null;
        const data = { enrichedAt: new Date().toISOString() };
        if (r !== 'not_found') {
            Object.assign(data, {
                phonetic: r.phonetic,
                audioUrl: r.audioUrl,
                definitions: r.definitions,
                synonyms: r.synonyms,
            });
            if (!card.example && r.firstExample) data.example = r.firstExample; // never overwrite user data
        }
        return await updateFlashcard(card.id, data);
    } catch (e) {
        console.log('[AI Translator] Enrichment skipped:', card.word, e.message || e);
        return null;
    }
}

// Backfill cards saved before enrichment existed. Sequential to be polite to the free API.
async function enrichPendingFlashcards(limit = 30) {
    const pending = (await getAllFlashcards())
        .filter((c) => !c.enrichedAt && LingoDict.isLookupCandidate(c.word))
        .slice(0, limit);
    let enriched = 0;
    for (const card of pending) if (await enrichFlashcard(card)) enriched++;
    return enriched;
}
```

- [ ] **Step 5: Gọi enrichment sau khi lưu + thêm action backfill**

Trong `onMessage`, thay nhánh `saveFlashcard`:

```js
    } else if (request.action === 'saveFlashcard') {
        (async () => {
            try {
                const newCard = await addFlashcard(request.data);
                sendResponse({ success: true, data: newCard });
                enrichFlashcard(newCard); // fire-and-forget: saving never waits on the dictionary
            } catch (error) {
                sendResponse({ success: false, error: error.toString() });
            }
        })();
        return true;
    } else if (request.action === 'enrichFlashcards') {
        (async () => {
            try {
                sendResponse({ success: true, enriched: await enrichPendingFlashcards() });
            } catch (error) {
                sendResponse({ success: false, error: error.toString() });
            }
        })();
        return true;
```

- [ ] **Step 6: Chạy lại test + kiểm tra cũ không vỡ**

Run: `cd /Users/hieu.tran/Documents/working/AI/extension_translate && node --check src/background.js && python3 -m json.tool manifest.json >/dev/null && cd /private/tmp/claude-502/exttest && node enrich-check.mjs && node smoke.mjs | tail -3`
Expected: `enrich-check passed` và smoke kết thúc bằng `ERRORS: none`

- [ ] **Step 7: Cập nhật `.claude/CLAUDE.md`**

Trong khối schema `flashcards`, thêm sau dòng `stability, difficulty, state, lapses ...`:

```js
  phonetic, audioUrl, definitions: [{pos, definition, example}], synonyms: [],
  enrichedAt   // set after a Free Dictionary lookup (also on 404); unset = retry later
```

Trong bảng Message Protocol, thêm hàng:

```markdown
| `enrichFlashcards` | — | Backfill dictionary data (`shared/dictionary.js`) for up to 30 cards without `enrichedAt` → `{success, enriched}`. `saveFlashcard` also enriches the new card in the background |
```

Trong File Layout, thay dòng `shared/icons.js`, `shared/page.css`, `shared/theme.css` bằng:

```markdown
- `shared/tokens.css`, `shared/components.css`, `shared/icons.js` (Lucide), `shared/ui.js` (`lpInitTheme`, `lpToast`) — design system shared by all pages and (inside its shadow root) the content script
- `shared/dictionary.js` — Free Dictionary API parser, `importScripts`'d by the service worker; `node shared/dictionary.js` runs its self-check
```

và ở UI Conventions đổi `against \`shared/theme.css\`` thành `against \`shared/tokens.css\``.

- [ ] **Step 8: Commit**

```bash
git add manifest.json src/background.js .claude/CLAUDE.md
git commit -m "feat(flashcards): enrich saved words from Free Dictionary API"
```

---

### Task 3: Helper phát âm dùng chung `shared/pronounce.js`

**Files:**
- Create: `shared/pronounce.js`
- Modify: `pages/flashcards/flashcards.html:115-117`, `pages/flashcards/study.html:176-178` (thêm script)
- Modify: `pages/flashcards/flashcards.js` (hàm `speakWord`), `pages/flashcards/study.js` (hàm `speak` + `detectSpeechLang`)

**Interfaces:**
- Consumes: trường `audioUrl` của thẻ (Task 2).
- Produces: `lpPronounce(text: string, opts?: {audioUrl?: string, slow?: boolean}): void`, `lpGuessSpeechLang(text): string` (global).

- [ ] **Step 1: Viết self-check trước**

Tạo `shared/pronounce.js`:

```js
// Pronunciation for extension pages: real recording (dictionary audioUrl) first,
// falling back to speechSynthesis with a language guessed from the script.
// Plain script, exposes lpPronounce / lpGuessSpeechLang. `node shared/pronounce.js` runs self-checks.

if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
    const assert = require('assert');
    assert.strictEqual(lpGuessSpeechLang('serendipity'), 'en-US');
    assert.strictEqual(lpGuessSpeechLang('안녕하세요'), 'ko-KR');
    assert.strictEqual(lpGuessSpeechLang('ありがとう'), 'ja-JP');
    assert.strictEqual(lpGuessSpeechLang('谢谢'), 'zh-CN');
    assert.strictEqual(lpGuessSpeechLang('đường'), 'vi-VN');
    assert.strictEqual(lpGuessSpeechLang('café'), 'en-US', 'shared Latin accents are not Vietnamese');
    console.log('pronounce.js self-checks passed');
}
```

- [ ] **Step 2: Chạy, xác nhận FAIL**

Run: `node shared/pronounce.js`
Expected: FAIL với `ReferenceError: lpGuessSpeechLang is not defined`

- [ ] **Step 3: Viết implementation** — chèn vào **đầu** file, ngay dưới 3 dòng comment:

```js
// Script-based language guess (moved from study.js's detectSpeechLang).
function lpGuessSpeechLang(text) {
    if (/[가-힣]/.test(text)) return 'ko-KR';
    if (/[぀-ヿ]/.test(text)) return 'ja-JP';
    if (/[一-鿿]/.test(text)) return 'zh-CN';
    // Vietnamese-only letters (skip à/é/â/ã… which French/Portuguese share).
    if (/[ăđơưĩũẠ-ỹ]/i.test(text)) return 'vi-VN';
    return 'en-US';
}

let lpCurrentAudio = null;

function lpSpeakSynth(text, slow) {
    if (!globalThis.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (slow) u.rate = 0.6;
    u.lang = lpGuessSpeechLang(text);
    const voices = speechSynthesis.getVoices();
    const base = u.lang.split('-')[0];
    const voice = voices.find((v) => v.lang.replace('_', '-') === u.lang)
        || voices.find((v) => v.lang.toLowerCase().startsWith(base));
    if (voice) u.voice = voice;
    speechSynthesis.speak(u);
}

function lpPronounce(text, opts = {}) {
    const { audioUrl = '', slow = false } = opts;
    if (!text) return;
    if (lpCurrentAudio) lpCurrentAudio.pause();
    if (globalThis.speechSynthesis) speechSynthesis.cancel();
    if (!audioUrl) return lpSpeakSynth(text, slow);
    const audio = new Audio(audioUrl);
    audio.playbackRate = slow ? 0.7 : 1;
    lpCurrentAudio = audio;
    audio.play().catch(() => lpSpeakSynth(text, slow)); // offline / blocked → synthetic voice
}
```

- [ ] **Step 4: Chạy self-check, xác nhận PASS**

Run: `node shared/pronounce.js && node --check shared/pronounce.js`
Expected: `pronounce.js self-checks passed`

- [ ] **Step 5: Nạp script ở 2 trang**

Trong `pages/flashcards/flashcards.html` và `pages/flashcards/study.html`, chèn trước dòng script của trang (`flashcards.js` / `study.js`):

```html
<script src="../../shared/pronounce.js"></script>
```

- [ ] **Step 6: Dùng helper ở `flashcards.js`**

Thay toàn bộ hàm `speakWord` (khối `// ---------- TTS ----------`) bằng:

```js
    // ---------- TTS ----------
    function speakWord(card) {
        lpPronounce(card.word, { audioUrl: card.audioUrl });
    }
```

Đổi 2 chỗ gọi: `if (act === 'speak') return speakWord(card.word);` → `if (act === 'speak') return speakWord(card);` và trong `openDrawer` `speak.addEventListener('click', () => speakWord(card.word));` → `speak.addEventListener('click', () => speakWord(card));`. Rồi chạy `grep -n "speakWord(" pages/flashcards/flashcards.js` — mọi chỗ gọi phải truyền `card`.

- [ ] **Step 7: Dùng helper ở `study.js`**

Xoá hai hàm `speak(text, slow = false)` và `detectSpeechLang(text)` (khối `// Audio` ~dòng 720-743), thay bằng:

```js
    // Audio — real recording when the card has one (shared/pronounce.js).
    function speak(text, slow = false) {
        const card = currentCard && currentCard.word === text ? currentCard : null;
        lpPronounce(text, { audioUrl: card?.audioUrl, slow });
    }
```

Chạy `grep -n "detectSpeechLang" pages/flashcards/study.js` → không còn kết quả. Lưu ý `speak(card.word)` trong danh sách từ sai ở màn kết thúc (≈dòng 269) không phải `currentCard` nên sẽ dùng giọng máy — sửa thành `lpPronounce(card.word, { audioUrl: card.audioUrl })` cho đúng.

- [ ] **Step 8: Kiểm tra**

Run: `cd /Users/hieu.tran/Documents/working/AI/extension_translate && node --check pages/flashcards/flashcards.js && node --check pages/flashcards/study.js && cd /private/tmp/claude-502/exttest && node smoke.mjs | tail -1`
Expected: không lỗi cú pháp; `ERRORS: none`

- [ ] **Step 9: Commit**

```bash
git add shared/pronounce.js pages/flashcards/flashcards.html pages/flashcards/flashcards.js pages/flashcards/study.html pages/flashcards/study.js
git commit -m "feat(flashcards): play real dictionary audio, shared pronunciation helper"
```

---

### Task 4: Trang Thẻ từ — nút "Chi tiết", phiên âm, định nghĩa, backfill

**Files:**
- Modify: `pages/flashcards/flashcards.js` (`CARD_ACTIONS`, `buildCard`, handler click thẻ, `openDrawer`, khởi động trang)
- Modify: `pages/flashcards/flashcards.css`
- Test: `/private/tmp/claude-502/exttest/fc-detail-check.mjs`

**Interfaces:**
- Consumes: trường `phonetic, definitions, synonyms` (Task 2), action `enrichFlashcards` (Task 2), `speakWord(card)` (Task 3), `openDrawer(card, returnFocus)` có sẵn.
- Produces: nút `[data-act="detail"]` trên mỗi thẻ; phần tử `.fc-phonetic` (mặt trước thẻ) và `.fc-d-phonetic` (drawer); mục drawer "Định nghĩa".

- [ ] **Step 1: Viết test e2e trước**

Tạo `/private/tmp/claude-502/exttest/fc-detail-check.mjs`:

```js
import { chromium } from 'playwright';
import assert from 'assert';
const EXT = '/Users/hieu.tran/Documents/working/AI/extension_translate';
const ctx = await chromium.launchPersistentContext('', { channel: 'chromium', headless: true,
  viewport: { width: 1280, height: 860 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); sw ??= await ctx.waitForEvent('serviceworker');
const id = sw.url().split('/')[2];
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`chrome-extension://${id}/pages/flashcards/flashcards.html`);
await p.evaluate(() => chrome.runtime.sendMessage({ action: 'saveFlashcard', data: { word: 'resilient', translation: 'kiên cường' } }));
await p.waitForTimeout(5000);
await p.reload(); await p.waitForTimeout(1200);
const card = p.locator('.fc-card').first();
assert.ok(await card.locator('[data-act="detail"]').isVisible(), 'detail button visible');
assert.match(await card.locator('.fc-phonetic').textContent(), /\//, 'phonetic on card front');
await card.locator('[data-act="detail"]').click(); await p.waitForTimeout(400);
assert.ok(await p.locator('#drawer').isVisible(), 'drawer opens from button');
assert.match(await p.locator('.fc-d-phonetic').textContent(), /\//, 'phonetic in drawer');
assert.ok(await p.locator('#drawer').getByText('Định nghĩa').isVisible(), 'definitions section');
await p.screenshot({ path: 'out-flashcards/detail-enriched.png' });
assert.deepStrictEqual(errs, []);
console.log('fc-detail-check passed');
await ctx.close();
```

- [ ] **Step 2: Chạy, xác nhận FAIL**

Run: `cd /private/tmp/claude-502/exttest && node fc-detail-check.mjs`
Expected: FAIL với `AssertionError: detail button visible`

- [ ] **Step 3: Nút "Chi tiết" (tính năng 2)**

Trong `CARD_ACTIONS`, chèn nút đầu tiên (trước nút `speak`):

```js
            <button class="btn btn--ghost btn--xs btn-icon" type="button" data-act="detail" aria-label="Xem chi tiết" title="Xem chi tiết">${icon('info', { size: 14 })}</button>
```

Trong handler click của thẻ, thêm dòng đầu tiên sau `const act = ...`:

```js
            if (act === 'detail') return openDrawer(card, e.target.closest('button'));
```

- [ ] **Step 4: Phiên âm trên mặt trước thẻ**

Trong template `buildCard`, ngay sau `<button class="fc-word" type="button" title="Xem chi tiết"></button>` thêm `<span class="fc-phonetic mono" hidden></span>`; trong phần gán dữ liệu (sau `el.querySelector('.fc-word').textContent = card.word;`) thêm:

```js
        if (card.phonetic) {
            const ph = el.querySelector('.fc-phonetic');
            ph.textContent = card.phonetic;
            ph.hidden = false;
        }
```

- [ ] **Step 5: Drawer — phiên âm, định nghĩa, gộp từ đồng nghĩa**

Trong `openDrawer`, ngay sau `head.append(wordRow, badges);` thêm (phải đặt sau dòng này: `after()` không có tác dụng khi `wordRow` chưa có cha):

```js
        if (card.phonetic) wordRow.after(node('div', 'fc-d-phonetic mono', card.phonetic));
```

Sau `body.append(section('Nghĩa', meaning));` thêm:

```js
        // English definitions from Free Dictionary (enrichment)
        if (card.definitions?.length) {
            const defs = node('div', 'fc-d-list');
            card.definitions.forEach((d) => {
                const row = node('div', 'fc-d-row');
                if (d.pos) row.append(node('span', 'fc-pos', d.pos));
                const text = node('div', 'fc-d-def');
                text.append(node('div', '', d.definition));
                if (d.example) text.append(node('div', 'fc-d-def-example', d.example));
                row.append(text);
                defs.append(row);
            });
            body.append(section('Định nghĩa (tiếng Anh)', defs));
        }
```

Thay `const related = new Set();` bằng `const related = new Set(card.synonyms || []);`.

- [ ] **Step 6: Backfill khi mở trang**

Ngay sau lời gọi `loadCards();` lúc khởi động trang (hàm `loadCards()` ≈dòng 30 gọi `getFlashcards`), thêm:

```js
    // Fill in dictionary data for cards saved before enrichment existed, then refresh once.
    chrome.runtime.sendMessage({ action: 'enrichFlashcards' }, (res) => {
        if (chrome.runtime.lastError) return;
        if (res?.success && res.enriched > 0) loadCards();
    });
```

- [ ] **Step 7: CSS** — thêm cuối `pages/flashcards/flashcards.css`:

```css
/* Enrichment */
.fc-phonetic { display: block; margin-top: 2px; font-size: var(--fs-12); color: var(--text-3); }
.fc-d-phonetic { margin-top: 2px; font-size: var(--fs-13); color: var(--text-3); }
.fc-d-def { display: flex; flex-direction: column; gap: 2px; }
.fc-d-def-example { font-size: var(--fs-12); color: var(--text-3); font-style: italic; }
```

- [ ] **Step 8: Chạy test**

Run: `cd /Users/hieu.tran/Documents/working/AI/extension_translate && node --check pages/flashcards/flashcards.js && cd /private/tmp/claude-502/exttest && node fc-detail-check.mjs && node fc-check.mjs | tail -2`
Expected: `fc-detail-check passed`; `fc-check.mjs` (kiểm thử cũ của trang) vẫn pass. Đọc `out-flashcards/detail-enriched.png`, đối chiếu ngăn chi tiết với `design/Flashcards_1.png` (phiên âm mono dưới từ, mục Định nghĩa không phá bố cục).

- [ ] **Step 9: Commit**

```bash
git add pages/flashcards/flashcards.js pages/flashcards/flashcards.css
git commit -m "feat(flashcards): detail button, phonetics and English definitions in drawer"
```

---

### Task 5: Màn hình Học — hiện phiên âm

**Files:**
- Modify: `pages/flashcards/study.html:75-78, 91-94`
- Modify: `pages/flashcards/study.js` (render `choice` ≈dòng 277, `type` ≈dòng 286)
- Modify: `pages/flashcards/study.css`

**Interfaces:**
- Consumes: `card.phonetic` (Task 2).
- Produces: phần tử `#choicePhonetic`, `#typePhonetic`.

- [ ] **Step 1: Markup** — trong `study.html`, ngay sau mỗi `</div>` đóng `.st-word-row` của `panelChoice` và `panelType`, thêm (tương ứng):

```html
                <div class="st-phonetic mono" id="choicePhonetic" hidden></div>
```

```html
                <div class="st-phonetic mono" id="typePhonetic" hidden></div>
```

- [ ] **Step 2: Render** — trong `study.js`, khai báo cạnh `choiceWord`/`typeWord`:

```js
    const choicePhonetic = document.getElementById('choicePhonetic');
    const typePhonetic = document.getElementById('typePhonetic');
    const showPhonetic = (el, card) => { el.textContent = card.phonetic || ''; el.hidden = !card.phonetic; };
```

Sau `choiceWord.textContent = currentCard.word;` thêm `showPhonetic(choicePhonetic, currentCard);`; sau `typeWord.textContent = currentCard.word;` thêm `showPhonetic(typePhonetic, currentCard);`.

- [ ] **Step 3: CSS** — thêm cuối `study.css`:

```css
.st-phonetic { margin-top: 4px; text-align: center; font-size: var(--fs-13); color: var(--text-3); }
```

- [ ] **Step 4: Kiểm tra**

Run: `cd /Users/hieu.tran/Documents/working/AI/extension_translate && node --check pages/flashcards/study.js && cd /private/tmp/claude-502/exttest && node study-check.mjs | tail -2`
Expected: không lỗi; `study-check.mjs` (kiểm thử cũ) vẫn pass. Chụp một bài dạng "Chọn nghĩa" với thẻ `resilient` đã được bổ sung, kiểm tra phiên âm nằm giữa dưới từ, không xô lệch nút nghe.

- [ ] **Step 5: Commit**

```bash
git add pages/flashcards/study.html pages/flashcards/study.js pages/flashcards/study.css
git commit -m "feat(study): show phonetics under the word"
```

---

### Task 6: Kiểm thử tổng

**Files:** không sửa code (chỉ chạy kiểm thử; sửa lỗi phát hiện được vào task tương ứng)

- [ ] **Step 1: Self-check + cú pháp toàn repo**

Run: `cd /Users/hieu.tran/Documents/working/AI/extension_translate && for f in src/*.js pages/*/*.js shared/*.js; do node --check "$f" || echo "FAIL $f"; done; node shared/fsrs.js && node shared/dictionary.js && node shared/pronounce.js`
Expected: không có `FAIL`; 3 dòng `self-checks passed`

- [ ] **Step 2: E2E toàn bộ**

Run: `cd /private/tmp/claude-502/exttest && node smoke.mjs | tail -1 && node enrich-check.mjs && node fc-detail-check.mjs && node key2.mjs`
Expected: `ERRORS: none`, `enrich-check passed`, `fc-detail-check passed`, key2 hiển thị đủ 3 key

- [ ] **Step 3: Kiểm tra thủ công trên Chrome thật (người dùng)**

Reload extension → bôi đen một từ tiếng Anh trên web → "Lưu thẻ" → mở Thẻ từ: thẻ có phiên âm; bấm ⓘ mở chi tiết có Định nghĩa + Từ đồng nghĩa; bấm 🔊 nghe giọng thu âm thật (khác giọng máy). Thẻ cũ được bổ sung sau khi mở trang Thẻ từ.
