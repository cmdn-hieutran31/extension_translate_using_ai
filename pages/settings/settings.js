// Settings page — every change auto-saves to chrome.storage.local and shows a "Đã lưu" toast.

const $ = (id) => document.getElementById(id);
const newApiKeyInput = $('newApiKey');
const apiKeysList = $('apiKeysList');
const addApiKeyBtn = $('addApiKey');
const toggleApiKeyBtn = $('toggleApiKey');
const targetLangSelect = $('targetLang');
const TOGGLES = ['grammarCheckEnabled', 'inlineTranslationEnabled', 'hoverTranslationEnabled', 'studyReminderEnabled', 'openSidePanelOnClick'];
const DEFAULT_MODEL = 'gemini-3.5-flash-lite'; // keep in sync with DEFAULT_GEMINI_MODEL in background.js
const MY_MEMORY_DAILY_LIMIT = 10000;

let apiKeys = []; // Gemini API keys, rotated automatically by background
const nf = new Intl.NumberFormat('vi-VN');

document.addEventListener('DOMContentLoaded', () => {
  renderIcons();
  lpInitTheme($('themeToggleBtn'));
  loadSettings();
  loadUsageStats();
  setupEventListeners();
  setupScrollSpy();
  renderShortcuts();
  $('appVersion').textContent = chrome.runtime.getManifest().version;
});

// ===== Saving =====
function broadcastSettingsUpdated() {
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach((tab) => chrome.tabs.sendMessage(tab.id, { action: 'settingsUpdated' }).catch(() => {}));
  });
}

async function save(values, desc) {
  try {
    await chrome.storage.local.set(values);
    lpToast('Đã lưu', { desc, duration: 2000 });
    broadcastSettingsUpdated();
  } catch (error) {
    console.error('Failed to save settings:', error);
    lpToast('Lưu thất bại', { type: 'error', desc: error.message, duration: 4000 });
  }
}

const checkedRadio = (name) => document.querySelector(`input[name="${name}"]:checked`);
const radioText = (input) => (input.closest('label').querySelector('.st-label') || input.closest('label')).textContent.trim();
function setRadio(name, value) {
  const input = document.querySelector(`input[name="${name}"][value="${CSS.escape(value)}"]`);
  if (input) input.checked = true;
  return !!input;
}

// ===== Load =====
async function loadSettings() {
  try {
    const data = await chrome.storage.local.get([
      'apiKey', 'apiKeys', 'savedTargetLang', 'geminiModel', 'translationEngine', ...TOGGLES,
    ]);

    // Load keys, migrating a legacy single `apiKey` into the list.
    apiKeys = Array.isArray(data.apiKeys) ? data.apiKeys.filter(Boolean) : [];
    if (apiKeys.length === 0 && data.apiKey) apiKeys = [data.apiKey];
    renderApiKeys();

    if (data.savedTargetLang) targetLangSelect.value = data.savedTargetLang;
    // Saved model may have been retired (no longer listed) → keep the default selected.
    if (!data.geminiModel || !setRadio('geminiModel', data.geminiModel)) setRadio('geminiModel', DEFAULT_MODEL);
    if (data.translationEngine) setRadio('translationEngine', data.translationEngine);

    for (const key of TOGGLES) {
      if (data[key] !== undefined) $(key).checked = data[key] === true;
    }
    // Study reminder defaults to ON, side panel to OFF when never set.
    $('studyReminderEnabled').checked = data.studyReminderEnabled !== false;
    $('openSidePanelOnClick').checked = data.openSidePanelOnClick === true;
  } catch (error) {
    console.error('Failed to load settings:', error);
  }
}

// ===== Usage statistics =====
async function loadUsageStats() {
  try {
    const data = await chrome.storage.local.get([
      'myMemoryChars', 'myMemoryLastDate', 'grammarCheckCount', 'grammarLastDate', 'aiTranslateCount', 'aiTranslateLastDate',
    ]);
    const today = new Date().toDateString();

    // Reset any counter whose day has passed, then display.
    const daily = async (countKey, dateKey) => {
      if ((data[dateKey] || today) !== today) {
        await chrome.storage.local.set({ [countKey]: 0, [dateKey]: today });
        return 0;
      }
      return data[countKey] || 0;
    };

    updateMyMemoryDisplay(await daily('myMemoryChars', 'myMemoryLastDate'));
    $('grammarUsage').textContent = nf.format(await daily('grammarCheckCount', 'grammarLastDate'));
    $('aiTranslateUsage').textContent = nf.format(await daily('aiTranslateCount', 'aiTranslateLastDate'));
    updateResetTime();
  } catch (error) {
    console.error('Failed to load usage stats:', error);
  }
}

function updateMyMemoryDisplay(charsUsed) {
  $('myMemoryUsage').textContent = nf.format(charsUsed);
  $('myMemoryLimit').textContent = nf.format(MY_MEMORY_DAILY_LIMIT);
  const pct = Math.min((charsUsed / MY_MEMORY_DAILY_LIMIT) * 100, 100);
  const bar = $('myMemoryProgressBar');
  bar.style.width = `${pct}%`;
  bar.classList.toggle('is-danger', pct >= 90);
  bar.classList.toggle('is-warning', pct >= 70 && pct < 90);
  $('myMemoryProgress').setAttribute('aria-valuenow', String(Math.round(pct)));
}

function updateResetTime() {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diff = midnight - now;
  const hours = Math.floor(diff / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  $('resetTime').textContent = `Số liệu đặt lại lúc 00:00 hằng ngày · còn ${hours} giờ ${minutes} phút`;
}
setInterval(updateResetTime, 60000);

// ===== Event listeners =====
function setupEventListeners() {
  toggleApiKeyBtn.addEventListener('click', () => {
    const visible = newApiKeyInput.type === 'password';
    newApiKeyInput.type = visible ? 'text' : 'password';
    toggleApiKeyBtn.setAttribute('aria-pressed', String(visible));
    setIcon(toggleApiKeyBtn, visible ? 'eye-off' : 'eye', { size: 14 });
  });

  addApiKeyBtn.addEventListener('click', () => addApiKey());
  newApiKeyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addApiKey();
    }
  });
  // A pasted key must never be silently dropped: a complete Gemini key is added after 400ms,
  // anything else non-empty is added when the field loses focus.
  let keyTimer;
  newApiKeyInput.addEventListener('input', () => {
    clearTimeout(keyTimer);
    keyTimer = setTimeout(() => {
      if (/^AIza[\w-]{35}$/.test(newApiKeyInput.value.trim())) addApiKey({ quiet: true });
    }, 400);
  });
  newApiKeyInput.addEventListener('blur', () => {
    if (newApiKeyInput.value.trim()) addApiKey({ quiet: true });
  });
  toggleApiKeyBtn.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus (no blur-add) in the input

  document.querySelectorAll('input[name="geminiModel"]').forEach((input) =>
    input.addEventListener('change', () => save({ geminiModel: input.value }, `Model: ${radioText(input)}`)));

  document.querySelectorAll('input[name="translationEngine"]').forEach((input) =>
    input.addEventListener('change', () => save({ translationEngine: input.value }, `Engine dịch: ${radioText(input)}`)));

  targetLangSelect.addEventListener('change', async () => {
    await save({ savedTargetLang: targetLangSelect.value }, `Ngôn ngữ đích: ${targetLangSelect.selectedOptions[0].text}`);
    refreshLocalAI(); // translator availability depends on the target language
  });

  // openSidePanelOnClick is applied by background.js via storage.onChanged.
  TOGGLES.forEach((key) => {
    const el = $(key);
    el.addEventListener('change', () => save({ [key]: el.checked }, `${el.dataset.label}: ${el.checked ? 'Bật' : 'Tắt'}`));
  });

  // chrome:// URLs can't be opened by a plain link from an extension page.
  $('openShortcutsLink').addEventListener('click', (e) => {
    e.preventDefault();
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  });
}

// ===== Section menu: smooth scroll + scroll-spy =====
function setupScrollSpy() {
  const links = [...document.querySelectorAll('#settingsMenu a')];
  const setActive = (id) => links.forEach((a) => {
    const on = a.getAttribute('href') === `#${id}`;
    if (on) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
    if (on && matchMedia('(max-width: 720px)').matches) a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  const sections = links.map((a) => document.querySelector(a.getAttribute('href')));
  const onScroll = () => {
    // Active = last section whose top passed a line just below the sticky headers; last one at the bottom.
    const atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
    const line = 160;
    let current = sections[0];
    for (const s of sections) if (s.getBoundingClientRect().top <= line) current = s;
    setActive(atBottom ? sections[sections.length - 1].id : current.id);
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// ===== API key list =====
function maskApiKey(key) {
  return key.slice(0, 4) + '••••' + key.slice(-3);
}

async function renderApiKeys() {
  const { geminiKeyIndex = 0, geminiKeyCooldowns = {} } = await chrome.storage.local.get(['geminiKeyIndex', 'geminiKeyCooldowns']);
  const now = Date.now();
  apiKeysList.replaceChildren(...apiKeys.map((key, index) => {
    const row = document.createElement('div');
    row.className = 'st-key-row';
    row.innerHTML = `${icon('key-round', { size: 14 })}<span class="st-key-text mono"></span><span class="st-key-badge"></span><span class="app-nav-spacer"></span>
      <button class="btn btn--ghost btn--sm btn-icon st-key-del" type="button">${icon('trash-2', { size: 14 })}</button>`;
    row.querySelector('.st-key-text').textContent = maskApiKey(key);
    const badge = row.querySelector('.st-key-badge');
    if (geminiKeyCooldowns[key] > now) {
      badge.className = 'badge-status badge-status--due';
      badge.textContent = 'Đang tạm nghỉ';
    } else if (index === geminiKeyIndex % apiKeys.length) {
      badge.className = 'badge-status badge-status--learning st-badge-accent';
      badge.textContent = 'Đang dùng';
    } else {
      badge.remove();
    }
    const del = row.querySelector('.st-key-del');
    del.setAttribute('aria-label', `Xoá key ${maskApiKey(key)}`);
    del.title = 'Xoá key';
    del.addEventListener('click', () => removeApiKey(index));
    return row;
  }));
}

async function persistApiKeys() {
  await chrome.storage.local.set({
    apiKeys,
    apiKey: apiKeys[0] || '', // legacy single key, kept for backward compatibility
    // Reset rotation pointer & cooldowns whenever the key set changes.
    geminiKeyIndex: 0,
    geminiKeyCooldowns: {},
  });
  broadcastSettingsUpdated(); // content scripts / popup refresh their "missing key" banner
}

let addingKey = false;
let lastKeyAddAt = 0;
async function addApiKey({ quiet = false } = {}) {
  const key = newApiKeyInput.value.trim();
  if (addingKey) return;
  if (!key) {
    // "Thêm" clicked right after the input's blur already added the key → nothing to complain about.
    if (!quiet && Date.now() - lastKeyAddAt > 1500) {
      lpToast('Vui lòng nhập API key', { type: 'error', duration: 2500 });
      newApiKeyInput.focus();
    }
    return;
  }
  if (apiKeys.includes(key)) {
    newApiKeyInput.value = '';
    lpToast('Key này đã có trong danh sách', { type: 'error', duration: 2500 });
    return;
  }
  addingKey = true;
  try {
    apiKeys.push(key);
    await persistApiKeys();
    newApiKeyInput.value = '';
    lastKeyAddAt = Date.now();
    await renderApiKeys();
    lpToast('Đã lưu', { desc: `Đã thêm key (tổng ${apiKeys.length})`, duration: 2000 });
  } catch (error) {
    apiKeys = apiKeys.filter((k) => k !== key);
    console.error('Failed to save API key:', error);
    lpToast('Lưu key thất bại', { type: 'error', desc: error.message, duration: 4000 });
  } finally {
    addingKey = false;
  }
}

async function removeApiKey(index) {
  apiKeys.splice(index, 1);
  await persistApiKeys();
  await renderApiKeys();
  lpToast('Đã lưu', { desc: 'Đã xoá key', duration: 2000 });
}

// ===== Live refresh =====
chrome.runtime.onMessage.addListener((request) => {
  if (request.action === 'updateUsageStats') loadUsageStats();
  else if (request.action === 'reloadSettings') loadSettings();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (['myMemoryChars', 'grammarCheckCount', 'aiTranslateCount'].some((k) => k in changes)) loadUsageStats();
  if ('geminiKeyCooldowns' in changes) renderApiKeys();
});

// ===== Keyboard shortcuts (live bindings from Chrome, incl. user customisations) =====
const COMMAND_LABELS = {
  'translate-selection': 'Dịch đoạn đang chọn',
  'check-grammar': 'Kiểm tra ngữ pháp',
  'open-flashcards': 'Mở Thẻ từ',
  'open-settings': 'Mở Cài đặt',
  'open-history': 'Mở Lịch sử',
};

async function renderShortcuts() {
  const order = Object.keys(COMMAND_LABELS);
  const commands = (await chrome.commands.getAll())
    .filter((c) => COMMAND_LABELS[c.name])
    .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  $('shortcutList').replaceChildren(...commands.map((c) => {
    const row = document.createElement('div');
    row.className = 'st-row st-row--compact';
    const label = document.createElement('div');
    label.className = 'st-label st-row-text';
    label.textContent = COMMAND_LABELS[c.name];
    const keys = document.createElement('div');
    keys.className = 'st-kbds';
    // Mac reports "⌥⇧T", others "Alt+Shift+T".
    const parts = c.shortcut ? (c.shortcut.includes('+') ? c.shortcut.split('+') : [...c.shortcut]) : [];
    if (parts.length) {
      parts.forEach((p) => {
        const k = document.createElement('kbd');
        k.className = 'kbd';
        k.textContent = p;
        keys.appendChild(k);
      });
    } else {
      keys.innerHTML = '<span class="st-desc">Chưa đặt</span>';
    }
    row.append(label, keys);
    return row;
  }));
}

// ===== On-device Chrome AI status / download =====
const LOCAL_AI_BADGE = {
  available: ['Sẵn sàng', 'badge-status--ready'],
  downloadable: ['Chưa tải', ''],
  downloading: ['Đang tải…', 'badge-status--learning'],
  unavailable: ['Không hỗ trợ', 'badge-status--plain'],
  unsupported: ['Không hỗ trợ', 'badge-status--plain'],
};
const localAiTargetLang = async () => (await chrome.storage.local.get('savedTargetLang')).savedTargetLang || 'vi';

function setLocalAiBadge(el, value) {
  const [text, cls] = LOCAL_AI_BADGE[value] || [String(value), ''];
  el.className = `badge-status ${cls}`;
  el.innerHTML = cls === 'badge-status--plain' ? icon('ban', { size: 11 }) : '';
  el.append(text);
  el.title = value === 'unsupported' ? 'Chrome này chưa hỗ trợ API' : '';
}

async function refreshLocalAI() {
  try {
    const s = await LocalAI.status(await localAiTargetLang());
    setLocalAiBadge($('localAiDetector'), s.detector);
    setLocalAiBadge($('localAiTranslator'), s.translator);
    setLocalAiBadge($('localAiGrammar'), s.grammar);
    $('localAiDownload').hidden = Object.values(s).every((v) => ['available', 'unavailable', 'unsupported'].includes(v));
  } catch {
    ['localAiDetector', 'localAiTranslator', 'localAiGrammar'].forEach((id) => setLocalAiBadge($(id), 'Không kiểm tra được'));
  }
}

$('localAiDownload').addEventListener('click', async () => {
  const btn = $('localAiDownload');
  btn.disabled = true;
  btn.classList.add('loading');
  setIcon(btn.querySelector('[data-icon]'), 'loader-circle', { size: 14 });
  btn.lastElementChild.textContent = 'Đang tải… (vài phút)';
  try {
    await LocalAI.download(await localAiTargetLang()); // must start inside this click (user activation)
  } finally {
    btn.disabled = false;
    btn.classList.remove('loading');
    setIcon(btn.querySelector('[data-icon]'), 'download', { size: 14 });
    btn.lastElementChild.textContent = 'Tải model';
    refreshLocalAI();
  }
});
refreshLocalAI();
