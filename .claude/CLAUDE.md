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

There are no build steps, lint commands, or test commands in this repo.

## File Layout

- `src/background.js` — service worker (all API calls, IndexedDB, alarms, context menu, shortcuts)
- `src/content.js` — content script injected on `<all_urls>`
- `pages/popup/`, `pages/settings/`, `pages/flashcards/` (+ `study.html`), `pages/history/` — each a paired `.html`/`.js`/`.css`
- `shared/icons.js`, `shared/page.css`, `shared/theme.css` — shared across content script and extension pages
- `shared/local-ai.js` — on-device Chrome AI (Translator, LanguageDetector, Prompt API/Gemini Nano); window contexts only, so the background reaches it through the offscreen document `pages/offscreen/` (`runLocalAI()`). Also loaded by Settings for status + model download (download needs a user gesture)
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
- Hover-translation: `mousemove` (400ms debounce) walks the DOM via `caretRangeFromPoint`/`TreeWalker` to find the sentence under the cursor and translates it (5-minute in-memory cache, `skipHistory: true`)
- Grammar auto-check: `MutationObserver` wires up textareas/inputs/contenteditables, 1.5s debounce, 5-char minimum, shows a small indicator rather than auto-popping the diff modal
- Word-diff for grammar corrections is a custom LCS implementation (`diffWords`), not a library
- Syncs `globalTheme` across tabs via `chrome.storage.onChanged`; falls back to `prefers-color-scheme` if unset (see Known Quirks)

### Extension Pages
- **`popup.html`**: translation UI, image upload/OCR, language selector, TTS, grammar check
  - Also served as the Chrome Side Panel (`side_panel.default_path`). `popup.js` detects mode via `chrome.extension.getViews({type:'popup'}).includes(window)`; non-popup adds `html.lp-panel` (fluid width/full height, hides the header "Mở trong Side Panel" button). Settings toggle `openSidePanelOnClick` (default false) → `background.js` calls `sidePanel.setPanelBehavior` + `action.setPopup('')` so the icon opens the panel instead of the popup.
- **`settings.html`**: API key(s), model selection, feature toggles, translation engine override, study reminder toggle, usage stats
- **`flashcards.html`**: grid of saved words, 3D flip cards, inline example editing, dictionary drawer
- **`study.html`**: spaced-repetition review session (see Study Mode below)
- **`history.html`**: translation history browser (delete/clear/import)

## Message Protocol

All messages follow `{action: string, ...data}`. Content-script → background actions handled in `background.js`'s `onMessage` listener:

| Action | Payload | Description |
|--------|---------|-------------|
| `callTranslateAPI` | `{text, targetLang, forceAI, context, skipHistory}` | Translate text (cascading fallback), caches result, writes to history unless `skipHistory` |
| `callGrammarCheckAPI` | `{text, forceAI}` | LanguageTool → Gemini fallback |
| `callExtractTextAPI` | `{imageData}` | OCR via Gemini Vision |
| `saveFlashcard` | `{data}` | Create card with SRS defaults |
| `getFlashcards` | — | All cards, sorted desc by `createdAt` |
| `deleteFlashcard` | `{id}` | Delete by UUID |
| `updateFlashcard` | `{id, data}` | Merge partial update, bump `updatedAt` |
| `getDueCards` | `{limit}` | Cards where `nextReviewAt <= now` |
| `reviewCard` | `{id, quality}` | Apply FSRS scheduling (see SRS below) |
| `importFlashcards` | `{cards}` | Bulk-insert (one transaction, fresh UUIDs), validates/coerces fields, skips word-less entries and word+translation duplicates (case-insensitive), keeps SRS fields → `{success, added, skipped}` |
| `getHistory` / `deleteHistoryEntry` / `clearHistory` / `importHistory` | `{id}` / `{entries}` | History CRUD (200-entry cap, oldest trimmed) |
| `openSettings` | — | Open settings tab |
| `updateUsageStats` | — | Forwarded to any open settings tab to refresh its stats dashboard |

Background → content-script actions (triggered by context menu / keyboard shortcuts): `getSelectedText`, `translateFromContextMenu`, `checkGrammarFromContextMenu`, `translateFromShortcut`, `checkGrammarFromShortcut`, `settingsUpdated`.

## Translation Routing (`callTranslateAPI`)

1. `forceAI: true` (popup's "Dịch AI" button) skips routing entirely → Gemini, source `'ai'`.
2. Otherwise reads user setting `translationEngine` from `chrome.storage.local` (default `'auto'`). A forced single engine (`ai`/`google`/`mymemory`/`chrome`) still falls through to the auto cascade on failure.
3. **Auto cascade**:
   - Text ≤ 3 words → try Google Translate free endpoint first (dictionary lookup with part-of-speech breakdown, source `'google_dict'`).
   - Otherwise (or on failure) → on-device Chrome Translator if its model is already downloaded (source `'chrome'`).
   - On failure → MyMemory (source `'mymemory'`).
   - On failure → Gemini AI (source `'ai'`).

LanguageTool is **not** part of translation — it's grammar-check only.

## Grammar Check Flow

`callGrammarCheckAPI`: on-device Gemini Nano first if available (source `'chrome'`, en/ja/es/de/fr only), then LanguageTool (applies its own first-suggestion replacements, source `'languagetool'`) unless `forceAI` or LanguageTool fails, then falls back to Gemini (source `'ai'`, requires API key). The content script's "Kiểm tra sâu (AI)" button re-runs with `forceAI: true`.

## IndexedDB Schema (`AITranslatorDB`, v3)

**`flashcards`** store (keyPath `id`, indexes on `createdAt`, `nextReviewAt`):
```js
{
  id: UUID, word, translation, context, example,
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

Usage stats (AI/grammar/MyMemory counters) live in `chrome.storage.local`, **not** IndexedDB — there is no separate stats store.

## Spaced Repetition (Study Mode)

Scheduling uses **FSRS-6** (default weights w[0..20], desired retention 0.9) implemented in `shared/fsrs.js` (pure, exposes `globalThis.FSRS`, loaded via `importScripts('../shared/fsrs.js')` at the top of `background.js`; `node shared/fsrs.js` runs its self-checks). `reviewCard`'s `scheduleNext()` maps `quality` → rating: <3 Again, 3 Hard, 4 Good, ≥5 Easy (study.js only sends 0 or 4). Again → `interval` 0, `repetitions` 0, retry in 10 minutes (state Learning/Relearning, `lapses++` if it was in Review); otherwise interval from stability, rounded, clamped to 1–365 days. Reviews <1 day after the last one use the FSRS short-term stability formula. Legacy (pre-FSRS) cards are migrated lazily on their next review: `interval`/`repetitions` > 0 → Review state with `stability = max(interval, 1)`, difficulty 5; otherwise treated as New.

The flashcards page has Xuất/Nhập buttons: export downloads all cards as JSON, import sends the parsed array to `importFlashcards`.

`pages/flashcards/study.js` pulls due cards, shuffles them into a queue, and picks one of 8 exercise types per card (`choice`, `reverse`, `type`, `fill`, `listen`, `scramble`, `dictation`, `match` — some gated by card content, e.g. `fill` needs the word to appear in `example`). Uses the Web Speech API (`speechSynthesis`) for audio exercises; language is guessed from `card.word` by script (Korean/Japanese/Chinese ranges, Vietnamese-only letters → `vi-VN`, else `en-US`) and a matching voice is picked from `getVoices()` when available. On a wrong answer the client also locally re-queues the card within the session, independent of the persisted `nextReviewAt`.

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
- Source attribution on translation results: `'google_dict'`, `'chrome'`, `'mymemory'`, or `'ai'` (also `'languagetool'` for grammar).
- All CSS uses custom properties (`shared/tokens.css`; the content script uses the same tokens inside its shadow root) for theming.

## Known Quirks

- **Gemini model default lives in two places**: `background.js`'s `getGeminiModel()` fallback and the `selected` option in `settings.html` must stay in sync (`DEFAULT_GEMINI_MODEL`, currently `gemini-3.5-flash-lite`; also popup.js badge fallback). Retired ids are remapped by `RETIRED_GEMINI_MODELS`. The API key is sent via the `x-goog-api-key` header, not the URL.
- **Rendering untrusted text**: translations, page text and card content must go through `escapeHtml()` before `innerHTML` — `content.js` runs on every site.
- **Theme default mismatch**: content-script surfaces default to dark (falling back to `prefers-color-scheme` only if light) while extension pages default to light when `globalTheme` is unset.
- `docs/superpowers/` contains prior design specs/plans (popup, settings, history, study, flashcards redesigns) — check there before redesigning a page, in case there's existing spec context.
