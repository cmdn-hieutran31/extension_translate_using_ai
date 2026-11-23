// Shared UI helpers for extension pages (not the content script). Plain script, needs shared/icons.js.
// Exposes: lpInitTheme(toggleBtn?), lpToast(title, opts?).

// Theme: `globalTheme` in chrome.storage.local ('light'|'dark'), light by default on extension pages.
// Sets <html data-theme>, keeps every open surface in sync, optionally wires a toggle button.
function lpInitTheme(toggleBtn) {
  const apply = (theme) => {
    document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
    if (toggleBtn) toggleBtn.setAttribute('aria-pressed', String(theme === 'dark'));
  };
  chrome.storage.local.get('globalTheme', ({ globalTheme }) => apply(globalTheme));
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.globalTheme) apply(changes.globalTheme.newValue);
  });
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      apply(next);
      chrome.storage.local.set({ globalTheme: next });
    });
  }
}

const lpDismiss = (el) => (typeof lpExit === 'function' ? lpExit(el) : el.remove());

// Toast (bottom-right). opts: { type: 'success'|'error'|'info', desc, duration (ms), action: {label, onClick} }
function lpToast(title, opts = {}) {
  const { type = 'success', desc = '', duration = 3000, action } = opts;
  let stack = document.querySelector('.toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }
  const iconName = { success: 'circle-check', error: 'circle-x', info: 'info' }[type] || 'info';
  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `${icon(iconName, { size: 16 })}
    <div class="toast-body"><div class="toast-title"></div>${desc ? '<div class="toast-desc"></div>' : ''}</div>
    ${action ? '<button class="btn btn--ghost btn--xs" data-act></button>' : ''}
    <button class="btn btn--ghost btn--xs btn-icon" aria-label="Đóng" data-close>${icon('x', { size: 14 })}</button>`;
  // textContent: titles/descriptions may contain user data.
  el.querySelector('.toast-title').textContent = title;
  if (desc) el.querySelector('.toast-desc').textContent = desc;
  if (action) {
    const b = el.querySelector('[data-act]');
    b.textContent = action.label;
    b.addEventListener('click', () => { action.onClick(); lpDismiss(el); });
  }
  el.querySelector('[data-close]').addEventListener('click', () => lpDismiss(el));
  stack.appendChild(el);
  if (duration > 0) setTimeout(() => lpDismiss(el), duration);
  return el;
}
