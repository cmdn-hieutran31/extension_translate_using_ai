#!/usr/bin/env node
// Repo check (no deps): `node scripts/check.js`
//  1. Every class used in HTML/JS markup has a CSS rule — catches redesigns that drop CSS still in use.
//     Classes that are only JS hooks (never styled) go in HOOKS.
//  2. Runs the self-checks of shared/fsrs.js and pages/notes/markdown.js.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const HOOKS = new Set([
  'hist-group', 'st-missed', 'st-slow', 'st-key-badge', 'nt-history-view', 'pp-ticker-label', 'hero-copy',
]);

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
  const p = path.join(dir, d.name);
  if (d.isDirectory()) return ['docs', 'vendor', 'node_modules', 'scripts'].includes(d.name) || d.name.startsWith('.') ? [] : walk(p);
  return [p];
});
const files = walk(ROOT);
const read = (p) => fs.readFileSync(p, 'utf8');

// Defined: any `.class` token in CSS files and in content.js's inline CONTENT_CSS.
const defined = new Set();
const cssText = files.filter((f) => f.endsWith('.css')).map(read)
  .concat(files.filter((f) => f.endsWith('.html')).flatMap((f) => [...read(f).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1])));
const contentCss = (read(path.join(ROOT, 'src/content.js')).match(/CONTENT_CSS = `([\s\S]*?)`;/) || [])[1] || '';
for (const css of [...cssText, contentCss]) {
  for (const m of css.replace(/url\([^)]*\)/g, '').matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)) defined.add(m[1]);
}

// Used: class="…" in HTML/JS, className = '…', classList.add/toggle('…').
const used = new Map(); // class → first file
const add = (list, file) => {
  for (const c of list.split(/\s+/)) {
    if (c && !/[${}]/.test(c) && /^[a-zA-Z_-][\w-]*$/.test(c) && !used.has(c)) used.set(c, path.relative(ROOT, file));
  }
};
for (const f of files.filter((f) => /\.(html|js)$/.test(f))) {
  const src = read(f);
  for (const m of src.matchAll(/class="([^"]*)"/g)) add(m[1].replace(/\$\{[^}]*\}/g, '$'), f);
  for (const m of src.matchAll(/className\s*=\s*['"`]([^'"`]*)['"`]/g)) add(m[1].replace(/\$\{[^}]*\}/g, '$'), f);
  for (const m of src.matchAll(/classList\.(?:add|toggle)\(\s*['"]([\w-]+)['"]/g)) add(m[1], f);
}

const missing = [...used].filter(([c]) => !defined.has(c) && !HOOKS.has(c));
let failed = false;
if (missing.length) {
  failed = true;
  console.log(`✗ ${missing.length} class(es) used but not styled anywhere:`);
  for (const [c, f] of missing.sort()) console.log(`    .${c}  (${f})`);
} else {
  console.log(`✓ CSS: ${used.size} used classes all styled`);
}

// Grammar lesson data (pages/grammar/lessons/*.js push into globalThis.GRAMMAR_LESSONS).
const lessonDir = path.join(ROOT, 'pages/grammar/lessons');
if (fs.existsSync(lessonDir)) {
  require(path.join(ROOT, 'pages/grammar/grade.js'));
  for (const f of fs.readdirSync(lessonDir).filter((f) => f.endsWith('.js')).sort()) require(path.join(lessonDir, f));
  const lessons = globalThis.GRAMMAR_LESSONS || [];
  const errs = globalThis.GrammarGrade.validateLessons(lessons);
  if (errs.length) {
    failed = true;
    console.log(`✗ grammar: ${errs.length} lỗi dữ liệu bài học:`);
    for (const e of errs) console.log(`    ${e}`);
  } else {
    console.log(`✓ grammar: ${lessons.length} bài, ${lessons.reduce((n, l) => n + l.exercises.length, 0)} câu`);
  }
}

for (const f of ['shared/fsrs.js', 'pages/notes/markdown.js', 'pages/grammar/grade.js', 'pages/grammar/progress.js']) {
  try {
    execFileSync(process.execPath, [path.join(ROOT, f)], { stdio: 'pipe' });
    console.log(`✓ ${f} self-check`);
  } catch (e) {
    failed = true;
    console.log(`✗ ${f} self-check\n${e.stdout}${e.stderr}`);
  }
}
process.exit(failed ? 1 : 0);
