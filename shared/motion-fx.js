// Motion-driven animation layer (needs shared/vendor/motion.js → global `Motion`, motion@14.14.0, MIT).
// Plain script. Exposes lpMotionAttach(root), lpExit(el). One MutationObserver per root animates, without
// touching any page's render code:
//   - elements added to the DOM that match ENTER (outermost only, staggered per batch)
//   - elements un-hidden (`hidden` removed) and <dialog>s opened
//   - class gains: `wrong` → shake, `correct`/`matched` → pop, `.fc-card` `is-flipped` → spring flip
//   - press (scale) on buttons/cards, icon wiggle on button hover, count-up of `.st-stat-num`
// Inline transforms are cleared after each enter so CSS-driven transforms keep working.
// prefers-reduced-motion: everything is skipped (lpExit just removes).

const LP_REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches || typeof Motion === 'undefined';

const LP_ENTER = [
  '.card', '.banner', '.empty', '.toast', '.lp-overlay',
  '.pp-card', '.pp-skel', '.pp-issue', '.pp-pos-row', '.pp-preview',
  '.fc-card', '.fc-skel', '.fc-page-btn',
  '.hist-group', '.hist-row',
  '.nt-item', '.nt-trash-item', '.nt-rev',
  '.st-card', '.st-option', '.st-tile', '.st-match-btn', '.st-missed-row', '.st-feedback', '.st-key-row', '.st-row--compact',
  '.gr-col', '.gr-q', '.gr-miss',
  '.qp', '.gd', '.ai-translator-icon',
].join(',');
const LP_PRESS = 'button:not(:disabled), .btn, .card--interactive, .fc-card, .nt-item, .seg button, a.app-nav-item';
const LP_SKIP = '.nt-editor, [contenteditable="true"]';
const LP_SPRING = { type: 'spring', bounce: 0.35, duration: 0.55 };

function lpClear(els) {
  for (const el of els) { el.style.transform = ''; el.style.opacity = ''; el.style.filter = ''; }
}

function lpEnter(els) {
  if (LP_REDUCE || !els.length) return;
  const { animate, stagger } = Motion;
  const icons = els.filter((el) => el.matches('.ai-translator-icon'));
  const rest = els.filter((el) => !icons.includes(el));
  if (icons.length) {
    animate(icons, { scale: [0.3, 1], rotate: [-90, 0], opacity: [0, 1] }, { type: 'spring', bounce: 0.55, duration: 0.5 })
      .then(() => lpClear(icons));
  }
  if (rest.length) {
    animate(rest, { opacity: [0, 1], y: [14, 0], scale: [0.96, 1], filter: ['blur(4px)', 'blur(0px)'] },
      { ...LP_SPRING, delay: stagger(0.035, { ease: 'easeOut' }) })
      .then(() => lpClear(rest));
  }
}

// Fade/slide out, then remove (toasts etc.).
function lpExit(el) {
  if (LP_REDUCE) return el.remove();
  Motion.animate(el, { opacity: 0, x: 40, scale: 0.9 }, { duration: 0.22, ease: 'easeIn' }).then(() => el.remove());
}

function lpCountUp(el) {
  const target = Number(el.textContent.replace(/[^\d.-]/g, ''));
  if (!Number.isFinite(target) || target === 0) return;
  const suffix = el.textContent.replace(/[\d.,-]/g, '');
  Motion.animate(0, target, {
    duration: 0.9, ease: 'easeOut',
    onUpdate: (v) => { el.textContent = Math.round(v) + suffix; },
  });
}

// Keep only elements that have no ancestor in the set (animate a list item once, not item + children).
function lpOutermost(set) {
  return [...set].filter((el) => {
    for (let p = el.parentElement; p; p = p.parentElement) if (set.has(p)) return false;
    return true;
  });
}

function lpMotionAttach(root = document) {
  if (LP_REDUCE) return;
  const { animate } = Motion;
  const visible = (el) => el.isConnected && el.getClientRects().length > 0 && !el.closest(LP_SKIP);

  const observer = new MutationObserver((records) => {
    const enter = new Set();
    for (const r of records) {
      if (r.type === 'childList') {
        for (const n of r.addedNodes) {
          if (n.nodeType !== 1) continue;
          if (n.matches(LP_ENTER)) enter.add(n);
          n.querySelectorAll(LP_ENTER).forEach((el) => enter.add(el));
        }
        continue;
      }
      const el = r.target;
      if (r.attributeName === 'hidden' && !el.hidden && r.oldValue !== null) {
        enter.add(el);
        el.querySelectorAll('.st-stat-num').forEach(lpCountUp);
      } else if (r.attributeName === 'open' && el.tagName === 'DIALOG' && el.open) {
        animate(el, { opacity: [0, 1], scale: [0.9, 1], y: [24, 0] }, { type: 'spring', bounce: 0.3, duration: 0.5 })
          .then(() => lpClear([el]));
      } else if (r.attributeName === 'class') {
        const had = (c) => (` ${r.oldValue || ''} `).includes(` ${c} `);
        const gained = (c) => el.classList.contains(c) && !had(c);
        if (gained('wrong')) {
          animate(el, { x: [0, -10, 10, -7, 7, -3, 0] }, { duration: 0.45 }).then(() => lpClear([el]));
        } else if (gained('correct') || gained('matched')) {
          animate(el, { scale: [1, 1.07, 1] }, { type: 'spring', bounce: 0.6, duration: 0.45 }).then(() => lpClear([el]));
        }
        if (el.matches('.fc-card') && had('is-flipped') !== el.classList.contains('is-flipped')) {
          const inner = el.querySelector('.fc-inner');
          if (inner) {
            inner.style.transition = 'none'; // the CSS transition would fight the per-frame spring
            // Explicit start: the class already moved the CSS transform to its end value.
            animate(inner, { rotateY: el.classList.contains('is-flipped') ? [0, 180] : [180, 0] }, { type: 'spring', bounce: 0.4, duration: 0.7 });
          }
        }
      }
    }
    lpEnter(lpOutermost(new Set([...enter].filter(visible))));
  });
  observer.observe(root, {
    childList: true, subtree: true,
    attributes: true, attributeOldValue: true, attributeFilter: ['hidden', 'open', 'class'],
  });

  // Press: squash on pointerdown, spring back on release.
  let pressed = null;
  const release = () => {
    if (!pressed) return;
    const el = pressed; pressed = null;
    animate(el, { scale: 1 }, { type: 'spring', bounce: 0.6, duration: 0.4 }).then(() => { el.style.transform = ''; });
  };
  root.addEventListener('pointerdown', (e) => {
    const el = e.target.closest?.(LP_PRESS);
    if (!el || el.closest(LP_SKIP)) return;
    pressed = el;
    animate(el, { scale: el.matches('.card--interactive, .fc-card, .nt-item') ? 0.97 : 0.92 }, { duration: 0.12, ease: 'easeOut' });
  });
  root.addEventListener('pointerup', release);
  root.addEventListener('pointercancel', release);
  root.addEventListener('pointerout', (e) => { if (pressed && !pressed.contains(e.relatedTarget)) release(); });

  // Hover: wiggle the button's icon once per entry.
  root.addEventListener('pointerover', (e) => {
    const btn = e.target.closest?.('.btn, .seg button, a.app-nav-item');
    if (!btn || btn.contains(e.relatedTarget)) return;
    const svg = btn.querySelector('svg');
    if (svg && !btn.classList.contains('loading')) {
      animate(svg, { rotate: [0, -14, 10, -5, 0], scale: [1, 1.15, 1] }, { duration: 0.5 });
    }
  });

  // First paint: stagger the page's main blocks in; below-the-fold ones reveal on scroll.
  if (root === document) {
    const run = () => {
      const blocks = lpOutermost(new Set([...document.querySelectorAll(
        '.app-nav, .app-tabbar, .page-header, .pp-header, .pp-tabs, .st-top, .st-aside, main > *, .nt-side, .st-section'
      )].filter(visible)));
      const above = blocks.filter((el) => el.getBoundingClientRect().top < innerHeight);
      lpEnter(above);
      for (const el of blocks.filter((b) => !above.includes(b))) {
        el.style.opacity = '0';
        Motion.inView(el, () => { lpEnter([el]); }, { amount: 0.1 });
      }
    };
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', run) : run();
  }
}

// The content script import()s this file as a module, so publish the entry points explicitly.
globalThis.lpMotionAttach = lpMotionAttach;
globalThis.lpExit = lpExit;

// Extension pages attach to the whole document; the content script calls lpMotionAttach(shadowRoot) itself.
if (typeof chrome !== 'undefined' && location.protocol === 'chrome-extension:') lpMotionAttach(document);
