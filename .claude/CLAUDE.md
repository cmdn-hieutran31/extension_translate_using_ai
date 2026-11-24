# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Language Rule

**IMPORTANT: Always respond in Vietnamese**, regardless of what language the user writes in.

## Project Overview

Chrome Extension (Manifest V3) for AI-powered text translation, grammar checking, image OCR, and vocabulary flashcards/spaced-repetition study, using Google Gemini plus several free translation/grammar APIs. Pure vanilla JS (ES6+), no framework, no build system, no package.json, no tests.

## Development Workflow

**Loading the extension:**
1. Open `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked" → select this directory

**After code changes:** Click the reload icon next to the extension in `chrome://extensions/`. For content script changes, also reload the target webpage.

There are no build steps or dependencies. `node scripts/check.js` is the one check: it fails if a class used in HTML/JS markup has no CSS rule anywhere (catches redesigns dropping CSS still in use; pure JS-hook classes go in its `HOOKS` set) and runs the `fsrs.js`/`markdown.js` self-checks. Run it after CSS/markup changes.

## File Layout

- `src/background.js` — service worker (all API calls, IndexedDB, alarms, context menu, shortcuts)
- `src/content.js` — content script injected on `<all_urls>`
- `src/highlight.js` — content script that marks words already saved as flashcards via the CSS Custom Highlight API (`CSS.highlights`, `::highlight(lingo-saved)`; no DOM changes). Gets words via `getSavedWords`, re-scans on `flashcardsChangedAt` storage bumps, toggle `savedWordHighlightEnabled` (default on)
- `pages/popup/`, `pages/settings/`, `pages/flashcards/` (+ `study.html`), `pages/history/`, `pages/notes/`, `pages/grammar/` — each a paired `.html`/`.js`/`.css`
- `shared/icons.js`, `shared/page.css`, `shared/theme.css` — shared across content script and extension pages
- `shared/icons.js` — Hugeicons free stroke-rounded SVGs (from `@hugeicons/core-free-icons`), inlined; keys keep the old Lucide-style names so `icon('x')`/`data-icon` callers never changed
- Fonts: system stacks only (`--font`, `--font-display` serif, `--mono` in `shared/tokens.css`); nothing bundled
- `shared/vendor/motion.js` (Motion UMD, global `Motion`) + `shared/motion-fx.js` — all animation. One MutationObserver per root animates entering elements (`LP_ENTER` selectors), un-`hidden` elements, opened `<dialog>`s, `wrong`/`correct`/`matched` class gains (shake/pop), `.fc-card` flips, plus button press/hover-wiggle and first-paint stagger; auto-attached on extension pages. Not a content script: `content.js` `import()`s `motion.js` then `motion-fx.js` (both web-accessible) the first time its UI appears, then calls `globalThis.lpMotionAttach(uiRoot)` — so the very first translate icon on a page isn't animated. New list items just need a class in `LP_ENTER`. Off under `prefers-reduced-motion`
- `shared/tts.js` — shared text-to-speech (`TTS.speak/stop/isSpeaking`) on `chrome.tts` with `enqueue:false` (needs the `tts` permission). Not `window.speechSynthesis`: Web Speech utterances queue browser-wide behind any stuck utterance and stayed pending forever. Content scripts have no `chrome.tts`, so they relay via `ttsSpeak`/`ttsStop` to the background (which `importScripts` the same file)
- `shared/fsrs.js` — FSRS scheduler, `importScripts`'d by the service worker; `node shared/fsrs.js` runs its self-check

## Architecture

Three runtime contexts communicate via `chrome.runtime.sendMessage` / `chrome.runtime.onMessage`. Extension pages (popup/settings/flashcards/study/history) talk only to the background worker, never directly to `content.js`.

### Background Service Worker (`src/background.js`)
The logic layer — all external API calls, IndexedDB access, and scheduled/triggered work:
- Translation and grammar-check routing with cascading fallback (see below)
- Gemini calls: `translateTextWithGemini()`, `checkGrammarWithGemini()`, `extractTextWithGemini()` (OCR)
- Gemini API key rotation with per-key cooldowns: 60s on 429 rate-limit, 10min on 400/401/403 (`KEY_COOLDOWN_RATE_LIMIT`/`KEY_COOLDOWN_INVALID`)
- `fetchWithTimeout()` wraps all network calls — Gemini 15s, LanguageTool 8s, MyMemory 3s, Google Dict 2s
- IndexedDB `AITranslatorDB` (v3): `flashcards` and `history` stores (schema below)
- In-memory translation cache: 10-minute TTL, 300-entry cap, keyed by `engine|targetLang|text`
- `chrome.alarms` (`studyReminder`, hourly) → `checkAndNotifyDueCards()` shows a Chrome notification when flashcards are due, gated by a `studyReminderEnabled` setting and a 3-hour re-notify cooldown
- Context menu and keyboard command handlers forward to `content.js` (`translateFromContextMenu`, `checkGrammarFromShortcut`, etc.) rather than acting on the page directly

### Content Script (`src/content.js`)
Injected into all webpages; all UI renders inside one open Shadow DOM host `#ai-translator-root` (`getUILayer()`), styled by `shared/tokens.css` + `shared/components.css` (`<link>`s, listed in `web_accessible_resources`) plus a small constructable `CONTENT_CSS` sheet; theme is `data-theme` on the `.lp-layer` wrapper inside the shadow root:
- Selection detection (`mouseup`/`mousedown`) → floating translate icon → floating popup (translate result, dictionary, TTS, force-AI, save-to-flashcard)
- Hover-translation: only while Alt/Option is held (`mousemove` with `altKey`, or pressing Alt over text; 400ms debounce) walks the DOM via `caretRangeFromPoint`/`TreeWalker` to find the sentence under the cursor and translates it (5-minute in-memory cache, `skipHistory: true`)
- Grammar auto-check: `MutationObserver` wires up textareas/inputs/contenteditables, 1.5s debounce, 5-char minimum, shows a small indicator rather than auto-popping the diff modal
- Word-diff for grammar corrections is a custom LCS implementation (`diffWords`), not a library
- Syncs `globalTheme` across tabs via `chrome.storage.onChanged`; falls back to `prefers-color-scheme` if unset (see Known Quirks)

### Extension Pages
- **`popup.html`**: translation UI, image upload/OCR, language selector, TTS, grammar check
  - Also served as the Chrome Side Panel (`side_panel.default_path`). `popup.js` detects mode via `chrome.extension.getViews({type:'popup'}).includes(window)`; non-popup adds `html.lp-panel` (fluid width/full height, hides the header "Mở trong Side Panel" button). Settings toggle `openSidePanelOnClick` (default false) → `background.js` calls `sidePanel.setPanelBehavior` + `action.setPopup('')` so the icon opens the panel instead of the popup.
- **`settings.html`**: API key(s), model selection, feature toggles, translation engine override, study reminder toggle, usage stats
- **`flashcards.html`**: grid of saved words, 3D flip cards, add/edit card `<dialog>` (word, meaning, example), dictionary drawer
- **`study.html`**: spaced-repetition review session (see Study Mode below)
- **`history.html`**: translation history browser (delete/clear/import)
- **`grammar.html`** (Ngữ pháp): review English grammar theory, 12 tenses. Content is pre-written data, no AI at runtime: `pages/grammar/lessons/<id>.js` each does `(globalThis.GRAMMAR_LESSONS ||= []).push({id, title, viTitle, group, groupLabel, order, reviewed, md, exercises})`; `md` = cheat sheet (Công thức table / Khi nào dùng / Dấu hiệu nhận biết / Dễ nhầm với) rendered with `renderMarkdown`; exercises `{id:'<lessonId>:<n>', type:'conjugate'|'choose'|'fix', sentence, answers|options+answer, explain}`. Lesson and exercise ids are progress keys — never change them. `reviewed:false` shows a "Bản nháp" badge until the user has checked the content. `grade.js` (`GrammarGrade.normalize/isCorrect/validateLessons` — lenient on case, spacing, curly quotes, final punctuation; contractions must be listed in `answers`) and `progress.js` (`GrammarProgress.*` — an exercise enters FSRS only on its first wrong answer; wrong → Again, right → Good; "Ôn trộn" = 10 random from practised lessons, no lesson name shown) are pure with `node` self-checks. Progress lives in `chrome.storage.local` `grammarProgress = {lessons:{[id]:{doneAt,correct,total}}, items:{[exerciseId]: FSRS state}}`, never in IndexedDB. `grammar.html#<lessonId>` opens a lesson directly. New lessons/topics: add a file + its `<script>` tag in `grammar.html`; `node scripts/check.js` validates the data. In the 360px popup the footer nav hides its icons (5 labels don't fit with them)
- **`notes.html`** (Sổ tay): Markdown notes with images — note list + an 860px document column side by side, centered together; three views of the same Markdown (`note.content` is the source of truth): "Soạn" = visual contenteditable editor (default, for non-technical users; toolbar uses execCommand, rendered via `renderMarkdown(…, {editable:true})`, written back with `htmlToMarkdown()`; paste goes HTML→Markdown→HTML so styles/scripts are dropped), "Markdown" = raw textarea, "Xem" = read-only render (Ctrl/Cmd+E toggles). Opening a note uses the last edit mode (`notesEditMode`), never "Xem". Saving: at most every 3 s while editing (throttled, status "Chưa lưu" → "Đã lưu"), Ctrl/Cmd+S saves now, tab hidden saves now, and `beforeunload` with unsaved edits saves immediately + shows the browser's leave prompt, toolbar + Ctrl/Cmd+B/I/K, list continuation on Enter, Tab indents list lines, tickable task boxes in the preview. `pages/notes/markdown.js` is a small escape-first renderer (incl. GFM tables with alignment, and fenced-code syntax highlighting via a small per-language regex tokenizer — bash, python, js/ts, json, html/xml, css, sql, yaml, C-family — with a language label + copy button) (`node pages/notes/markdown.js` runs its self-check). Images (paste / drop / pick) are downscaled to ≤1600px WebP and stored apart as `noteimg:<id>`, referenced as `![alt](img:<id>)`. Stored in `chrome.storage.local`: `notesIndex`, `note:<id>` = `{id, title, content, images, createdAt, updatedAt}` (`unlimitedStorage` permission). Old drawing-version notes are migrated on open (text boxes kept, strokes dropped). Safety nets against autosaved mistakes: `noterev:<id>` keeps ≤30 snapshots per note (every 10 min of editing + right before a save that deletes ≥100 chars or ≥half the note; "Lịch sử" dialog restores, snapshotting the current text first), and deleted notes go to `notesTrash` (restorable, purged with images + history after 30 days); empty notes (no title/text/images/history) are deleted outright instead, and any found in the trash are purged on load

## Message Protocol

All messages follow `{action: string, ...data}`. Content-script → background actions handled in `background.js`'s `onMessage` listener:

| Action | Payload | Description |
|--------|---------|-------------|
| `callTranslateAPI` | `{text, targetLang, forceAI, context, skipHistory, background}` | Translate text (cascading fallback), caches result, writes to history unless `skipHistory` |
| `callGrammarCheckAPI` | `{text, forceAI}` | LanguageTool → Gemini fallback |
| `callExtractTextAPI` | `{imageData}` | OCR via Gemini Vision |
| `saveFlashcard` | `{data}` | Create card with SRS defaults; same word+translation (case-insensitive) → returns existing card with `duplicate: true`. After responding, `autoGenerateExample()` replaces the page-captured `example` with a Gemini sentence + `exampleTranslation` (setting `autoExampleEnabled`, default on; skipped without API key or for a user-typed example from the manual dialog) and broadcasts `flashcardExampleUpdate` in storage so an open Thẻ từ page updates |
| `getSavedWords` | — | Just the card words (for `src/highlight.js`); save/delete/word-edit/import also bump `flashcardsChangedAt` in storage so open tabs re-highlight |
| `getFlashcards` | — | All cards, sorted desc by `createdAt` |
| `deleteFlashcard` | `{id}` | Delete by UUID |
| `updateFlashcard` | `{id, data}` | Merge partial update, bump `updatedAt` |
| `getDueCards` | `{limit}` | Cards where `nextReviewAt <= now` |
| `reviewCard` | `{id, quality}` | Apply FSRS scheduling (see SRS below) |
| `importFlashcards` | `{cards}` | Bulk-insert (one transaction, fresh UUIDs), validates/coerces fields, skips word-less entries and word+translation duplicates (case-insensitive), keeps SRS fields → `{success, added, skipped}` |
| `getHistory` / `deleteHistoryEntry` / `clearHistory` / `importHistory` | `{id}` / `{entries}` | History CRUD (200-entry cap, oldest trimmed) |
| `openSettings` | — | Open settings tab |
| `generateExample` | `{word, translation, context}` | Gemini writes one short, easy example sentence for the word in that meaning + its translation into `savedTargetLang` → `{success, data:{example, exampleTranslation}}` or `error:'NO_API_KEY'`. Used by the flashcard dialog's "Tạo bằng AI"; only fills the fields, saving is up to the user |
| `ttsSpeak` / `ttsStop` | `{text, lang, rate}` / — | Speak via `chrome.tts` for content scripts; `ttsSpeak` answers when speech ends (`{success}` or `{success:false, error:'interrupted'…}`) |
| `openFlashcards` | — | Open flashcards tab (content script can't open extension pages; they're not web-accessible) |

Background → content-script actions (triggered by context menu / keyboard shortcuts): `getSelectedText`, `translateFromContextMenu`, `checkGrammarFromContextMenu`, `translateFromShortcut`, `checkGrammarFromShortcut`, `settingsUpdated`.

## Translation Routing (`callTranslateAPI`)

1. `forceAI: true` (popup's "Dịch AI" button) skips routing entirely → Gemini, source `'ai'`.
2. Otherwise reads user setting `translationEngine` from `chrome.storage.local` (default `'auto'`; a legacy `'chrome'` value from the removed on-device engine is treated as `'auto'`). A forced single engine (`ai`/`google`/`mymemory`) still falls through to the auto cascade on failure.
3. **Auto cascade**:
   - Text ≤ 3 words → try Google Translate free endpoint first (dictionary lookup with part-of-speech breakdown, source `'google_dict'`).
   - Otherwise (or on failure) → MyMemory (source `'mymemory'`).
   - On failure → Gemini AI (source `'ai'`).

LanguageTool is **not** part of translation — it's grammar-check only.

## Grammar Check Flow

`callGrammarCheckAPI`: LanguageTool (applies its own first-suggestion replacements, source `'languagetool'`) unless `forceAI` or LanguageTool fails, then falls back to Gemini (source `'ai'`, requires API key). The content script's "Kiểm tra sâu (AI)" button re-runs with `forceAI: true`.

## IndexedDB Schema (`AITranslatorDB`, v3)

**`flashcards`** store (keyPath `id`, indexes on `createdAt`, `nextReviewAt`):
```js
{
  id: UUID, word, translation, context, example,
  exampleTranslation,             // optional; filled with an AI-written example (generateExample)
  dictionary: [{type, meanings: []}],
  createdAt, updatedAt,           // ISO strings
  // SRS fields:
  easeFactor,    // retained for schema compat, not used by FSRS
  interval, repetitions, lastReviewedAt, nextReviewAt,
  stability, difficulty, state, lapses   // FSRS memory state (absent until first FSRS review)
}
```

**`history`** store (keyPath `id`, index `translatedAt`), capped at 200 entries (oldest trimmed):
```js
{ id, originalText, translation, targetLang, source, pageUrl, translatedAt }
```

Usage stats (AI/grammar/MyMemory counters) and Sổ tay notes live in `chrome.storage.local`, **not** IndexedDB.

## Spaced Repetition (Study Mode)

Scheduling uses **FSRS-6** (default weights w[0..20], desired retention 0.9) implemented in `shared/fsrs.js` (pure, exposes `globalThis.FSRS`, loaded via `importScripts('../shared/fsrs.js')` at the top of `background.js`; `node shared/fsrs.js` runs its self-checks). `reviewCard`'s `scheduleNext()` maps `quality` → rating: <3 Again, 3 Hard, 4 Good, ≥5 Easy (study.js only sends 0 or 4). Again → `interval` 0, `repetitions` 0, retry in 10 minutes (state Learning/Relearning, `lapses++` if it was in Review); otherwise interval from stability, rounded, clamped to 1–365 days. Reviews <1 day after the last one use the FSRS short-term stability formula. Legacy (pre-FSRS) cards are migrated lazily on their next review: `interval`/`repetitions` > 0 → Review state with `stability = max(interval, 1)`, difficulty 5; otherwise treated as New.

The flashcards page has Xuất/Nhập buttons: export downloads all cards as JSON, import sends the parsed array to `importFlashcards`.

`pages/flashcards/study.js` pulls due cards, shuffles them into a queue, and picks one of 8 exercise types per card (`choice`, `reverse`, `type`, `fill`, `listen`, `scramble`, `dictation`, `match` — gated by card content: `fill` needs the word in `example`, `dictation` ≤3 words, `scramble` ≤20 chars, `choice`/`reverse`/`listen` need ≥2 real distractors — no fake filler options). Audio exercises use `TTS.speak` (`shared/tts.js`, `chrome.tts`); language is guessed from `card.word` by script (Korean/Japanese/Chinese ranges, Vietnamese-only letters → `vi-VN`, else `en-US`) and a local voice for it is preferred. On a wrong answer the client also locally re-queues the card within the session, independent of the persisted `nextReviewAt`.

## Keyboard Shortcuts

Defined in `manifest.json` under `commands`:
- `Alt+Shift+T` — Translate selected text
- `Alt+Shift+G` — Grammar check selected text
- `Alt+Shift+S` — Open settings page
- `Alt+Shift+F` — Open flashcards page
- Open history has no default shortcut (`open-history` command)

## UI Conventions

- Dark mode default for the content-script UI; extension pages default to light. Theme is `globalTheme` (`'dark'`/`'light'`) in `chrome.storage.local`, synced across surfaces via `chrome.storage.onChanged`. Extension pages toggle `document.documentElement[data-theme]` against `shared/theme.css`; the content script sets `data-theme` on its `.lp-layer` wrapper inside the shadow root since it can't touch the host page's `<html>`.
- Spinner state on buttons during async calls: add `.loading` class, remove on completion.
- Source attribution on translation results: `'google_dict'`, `'mymemory'`, or `'ai'` (old history entries may still carry `'chrome'`) (also `'languagetool'` for grammar).
- All CSS uses custom properties (`shared/tokens.css`; the content script uses the same tokens inside its shadow root) for theming.

## Known Quirks

- **Gemini model default lives in two places**: `background.js`'s `getGeminiModel()` fallback and the `selected` option in `settings.html` must stay in sync (`DEFAULT_GEMINI_MODEL`, currently `gemini-3.5-flash-lite`; also popup.js badge fallback). Retired ids are remapped by `RETIRED_GEMINI_MODELS`. The API key is sent via the `x-goog-api-key` header, not the URL.
- **Rendering untrusted text**: translations, page text and card content must go through `escapeHtml()` before `innerHTML` — `content.js` runs on every site.
- **Theme default mismatch**: content-script surfaces default to dark (falling back to `prefers-color-scheme` only if light) while extension pages default to light when `globalTheme` is unset.
- `docs/superpowers/` contains prior design specs/plans (popup, settings, history, study, flashcards redesigns) — check there before redesigning a page, in case there's existing spec context.
