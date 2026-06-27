// Settings page JavaScript

// DOM Elements
const newApiKeyInput = document.getElementById('newApiKey');
const apiKeysList = document.getElementById('apiKeysList');
const addApiKeyBtn = document.getElementById('addApiKey');
const toggleApiKeyBtn = document.getElementById('toggleApiKey');
const targetLangSelect = document.getElementById('targetLang');
const geminiModelSelect = document.getElementById('geminiModel');
const translationEngineSelect = document.getElementById('translationEngine');
const saveApiKeyBtn = document.getElementById('saveApiKey');
const grammarCheckToggle = document.getElementById('grammarCheckEnabled');
const inlineTranslationToggle = document.getElementById('inlineTranslationEnabled');
const hoverTranslationToggle = document.getElementById('hoverTranslationEnabled');
const studyReminderToggle = document.getElementById('studyReminderEnabled');
const myMemoryUsage = document.getElementById('myMemoryUsage');
const myMemoryProgressBar = document.getElementById('myMemoryProgressBar');
const grammarUsage = document.getElementById('grammarUsage');
const aiTranslateUsage = document.getElementById('aiTranslateUsage');
const resetTimeElement = document.getElementById('resetTime');

// State
let apiKeyVisible = false;
let apiKeys = []; // list of Gemini API keys (rotated automatically by background)

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  renderIcons();
  loadSettings();
  loadUsageStats();
  setupEventListeners();

  // Load initial theme (light is default)
  chrome.storage.local.get(['globalTheme'], (data) => {
    applyTheme(data.globalTheme === 'dark' ? 'dark' : 'light');
  });
});

// Load saved settings
async function loadSettings() {
  try {
    const data = await chrome.storage.local.get([
      'apiKey',
      'apiKeys',
      'savedTargetLang',
      'geminiModel',
      'translationEngine',
      'grammarCheckEnabled',
      'inlineTranslationEnabled',
      'hoverTranslationEnabled',
      'studyReminderEnabled',
    ]);

    // Load keys, migrating a legacy single `apiKey` into the list.
    apiKeys = Array.isArray(data.apiKeys) ? data.apiKeys.filter(Boolean) : [];
    if (apiKeys.length === 0 && data.apiKey) {
      apiKeys = [data.apiKey];
    }
    renderApiKeys();

    if (data.savedTargetLang) {
      targetLangSelect.value = data.savedTargetLang;
    }

    if (data.geminiModel) {
      geminiModelSelect.value = data.geminiModel;
    }

    if (data.translationEngine) {
      translationEngineSelect.value = data.translationEngine;
    }

    if (data.grammarCheckEnabled !== undefined) {
      grammarCheckToggle.checked = data.grammarCheckEnabled;
    }

    if (data.inlineTranslationEnabled !== undefined) {
      inlineTranslationToggle.checked = data.inlineTranslationEnabled;
    }

    if (data.hoverTranslationEnabled !== undefined) {
      hoverTranslationToggle.checked = data.hoverTranslationEnabled;
    }

    // Study reminder defaults to ON when never set.
    studyReminderToggle.checked = data.studyReminderEnabled !== false;

  } catch (error) {
    console.error('Failed to load settings:', error);
  }
}

// Load usage statistics
async function loadUsageStats() {
  try {
    const data = await chrome.storage.local.get([
      'myMemoryChars',
      'myMemoryLastDate',
      'grammarCheckCount',
      'grammarLastDate',
      'aiTranslateCount',
      'aiTranslateLastDate',
    ]);

    const today = new Date().toDateString();

    // MyMemory quota
    const myMemoryLastDate = data.myMemoryLastDate || today;
    if (today !== myMemoryLastDate) {
      await chrome.storage.local.set({
        myMemoryChars: 0,
        myMemoryLastDate: today,
      });
      updateMyMemoryDisplay(0);
    } else {
      updateMyMemoryDisplay(data.myMemoryChars || 0);
    }

    // Grammar Check usage
    const grammarLastDate = data.grammarLastDate || today;
    if (today !== grammarLastDate) {
      await chrome.storage.local.set({
        grammarCheckCount: 0,
        grammarLastDate: today,
      });
      // Show count / Unlimited (since limit is per minute)
      grammarUsage.innerHTML = `0 <span class="lp-stat-limit">(Limit: 20/min)</span>`;
    } else {
      const grammarCount = data.grammarCheckCount || 0;
      grammarUsage.innerHTML = `${grammarCount} <span class="lp-stat-limit">(Limit: 20/min)</span>`;
    }

    // AI Translate usage
    const aiTranslateLastDate = data.aiTranslateLastDate || today;
    if (today !== aiTranslateLastDate) {
      await chrome.storage.local.set({
        aiTranslateCount: 0,
        aiTranslateLastDate: today,
      });
      aiTranslateUsage.textContent = '0 / 20';
    } else {
      const aiCount = data.aiTranslateCount || 0;
      aiTranslateUsage.textContent = `${aiCount} / 20`;
    }

    // Calculate reset time
    updateResetTime();
  } catch (error) {
    console.error('Failed to load usage stats:', error);
  }
}

// Update MyMemory display with progress bar
function updateMyMemoryDisplay(charsUsed) {
  const MY_MEMORY_DAILY_LIMIT = 10000;
  myMemoryUsage.textContent = `${charsUsed.toLocaleString()} / ${MY_MEMORY_DAILY_LIMIT.toLocaleString()}`;

  const percentage = Math.min((charsUsed / MY_MEMORY_DAILY_LIMIT) * 100, 100);
  myMemoryProgressBar.style.width = `${percentage}%`;

  // Update progress bar color based on usage
  myMemoryProgressBar.classList.remove('warning', 'danger');
  if (percentage >= 90) {
    myMemoryProgressBar.classList.add('danger');
  } else if (percentage >= 70) {
    myMemoryProgressBar.classList.add('warning');
  }
}

// Update reset time display
function updateResetTime() {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);

  const diff = tomorrow - now;
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

  resetTimeElement.textContent = `Next reset: ${hours}h ${minutes}m`;
}

// Setup event listeners
function setupEventListeners() {
  // Toggle new-key input visibility
  toggleApiKeyBtn.addEventListener('click', () => {
    apiKeyVisible = !apiKeyVisible;
    newApiKeyInput.type = apiKeyVisible ? 'text' : 'password';
    setIcon(toggleApiKeyBtn, apiKeyVisible ? 'eye-off' : 'eye', { size: 18 });
  });

  // Add a Gemini API key to the rotation list
  addApiKeyBtn.addEventListener('click', addApiKey);
  newApiKeyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addApiKey();
    }
  });

  // Save other settings (target language, model, engine)
  saveApiKeyBtn.addEventListener('click', async () => {
    try {
      await chrome.storage.local.set({
        savedTargetLang: targetLangSelect.value,
        geminiModel: geminiModelSelect.value,
        translationEngine: translationEngineSelect.value,
      });
      showToast('Đã lưu cài đặt!', 'success');

      // Notify all tabs to update
      chrome.tabs.query({}, (tabs) => {
        tabs.forEach((tab) => {
          chrome.tabs
            .sendMessage(tab.id, { action: 'settingsUpdated' })
            .catch(() => {
              // Ignore errors for tabs without content script
            });
        });
      });
    } catch (error) {
      console.error('Failed to save settings:', error);
      showToast('Lưu cài đặt thất bại', 'error');
    }
  });

  // Save model preference
  geminiModelSelect.addEventListener('change', async () => {
    try {
      await chrome.storage.local.set({
        geminiModel: geminiModelSelect.value,
      });
      const selectedText = geminiModelSelect.options[geminiModelSelect.selectedIndex].text;
      showToast(`Model đã đổi: ${selectedText}`, 'success');
    } catch (error) {
      console.error('Failed to save model:', error);
    }
  });

  // Save translation engine preference
  translationEngineSelect.addEventListener('change', async () => {
    try {
      await chrome.storage.local.set({
        translationEngine: translationEngineSelect.value,
      });
      const selectedText =
        translationEngineSelect.options[translationEngineSelect.selectedIndex].text;
      showToast(`Engine dịch đã đổi: ${selectedText}`, 'success');
    } catch (error) {
      console.error('Failed to save translation engine:', error);
    }
  });

  // Save language preference
  targetLangSelect.addEventListener('change', async () => {
    try {
      await chrome.storage.local.set({
        savedTargetLang: targetLangSelect.value,
      });
      showToast('Language preference saved', 'success');
    } catch (error) {
      console.error('Failed to save language:', error);
    }
  });

  // Toggle grammar check
  grammarCheckToggle.addEventListener('change', async () => {
    try {
      await chrome.storage.local.set({
        grammarCheckEnabled: grammarCheckToggle.checked,
      });
      showToast(
        grammarCheckToggle.checked
          ? 'Grammar check enabled'
          : 'Grammar check disabled',
        'success'
      );

      // Notify all tabs
      chrome.tabs.query({}, (tabs) => {
        tabs.forEach((tab) => {
          chrome.tabs
            .sendMessage(tab.id, { action: 'settingsUpdated' })
            .catch(() => { });
        });
      });
    } catch (error) {
      console.error('Failed to update grammar check setting:', error);
      showToast('Failed to update setting', 'error');
    }
  });

  // Toggle inline translation
  inlineTranslationToggle.addEventListener('change', async () => {
    try {
      await chrome.storage.local.set({
        inlineTranslationEnabled: inlineTranslationToggle.checked,
      });
      showToast(
        inlineTranslationToggle.checked
          ? 'Inline translation enabled'
          : 'Inline translation disabled',
        'success'
      );

      // Notify all tabs
      chrome.tabs.query({}, (tabs) => {
        tabs.forEach((tab) => {
          chrome.tabs
            .sendMessage(tab.id, { action: 'settingsUpdated' })
            .catch(() => { });
        });
      });
    } catch (error) {
      console.error('Failed to update inline translation setting:', error);
      showToast('Failed to update setting', 'error');
    }
  });

  // Toggle hover translation
  hoverTranslationToggle.addEventListener('change', async () => {
    try {
      await chrome.storage.local.set({
        hoverTranslationEnabled: hoverTranslationToggle.checked,
      });
      showToast(
        hoverTranslationToggle.checked
          ? 'Hover translation enabled'
          : 'Hover translation disabled',
        'success'
      );

      chrome.tabs.query({}, (tabs) => {
        tabs.forEach((tab) => {
          chrome.tabs.sendMessage(tab.id, { action: 'settingsUpdated' }).catch(() => {});
        });
      });
    } catch (error) {
      console.error('Failed to update hover translation setting:', error);
      showToast('Failed to update setting', 'error');
    }
  });

  // Toggle study reminder
  studyReminderToggle.addEventListener('change', async () => {
    try {
      await chrome.storage.local.set({
        studyReminderEnabled: studyReminderToggle.checked,
      });
      showToast(
        studyReminderToggle.checked
          ? 'Đã bật nhắc ôn từ vựng'
          : 'Đã tắt nhắc ôn từ vựng',
        'success'
      );
    } catch (error) {
      console.error('Failed to update study reminder setting:', error);
      showToast('Failed to update setting', 'error');
    }
  });

}

// ===== API key list management =====
function maskApiKey(key) {
  if (key.length <= 12) return key.slice(0, 4) + '••••';
  return key.slice(0, 6) + '••••••' + key.slice(-4);
}

function renderApiKeys() {
  apiKeysList.innerHTML = '';
  apiKeys.forEach((key, index) => {
    const masked = maskApiKey(key);
    const row = document.createElement('div');
    row.className = 'lp-key-row';
    row.innerHTML = `
      <span class="lp-key-icon">${icon('key-round', { size: 16 })}</span>
      <span class="lp-key-text" title="${masked}">${masked}</span>
      <span class="lp-key-badge">Key ${index + 1}</span>
      <button class="lp-key-delete" type="button" title="Xoá key">${icon('trash', { size: 16 })}</button>
    `;
    row.querySelector('.lp-key-delete').addEventListener('click', () => removeApiKey(index));
    apiKeysList.appendChild(row);
  });
}

async function persistApiKeys() {
  await chrome.storage.local.set({
    apiKeys,
    // Keep the legacy single key in sync for backward compatibility.
    apiKey: apiKeys[0] || '',
    // Reset rotation pointer & cooldowns whenever the key set changes.
    geminiKeyIndex: 0,
    geminiKeyCooldowns: {},
  });

  // Let content scripts / popup refresh their "missing key" banner.
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach((tab) => {
      chrome.tabs.sendMessage(tab.id, { action: 'settingsUpdated' }).catch(() => {});
    });
  });
}

async function addApiKey() {
  const key = newApiKeyInput.value.trim();
  if (!key) {
    showToast('Vui lòng nhập API key', 'error');
    return;
  }
  if (apiKeys.includes(key)) {
    showToast('Key này đã có trong danh sách', 'error');
    return;
  }
  apiKeys.push(key);
  await persistApiKeys();
  newApiKeyInput.value = '';
  renderApiKeys();
  showToast(`Đã thêm key (tổng ${apiKeys.length})`, 'success');
}

async function removeApiKey(index) {
  apiKeys.splice(index, 1);
  await persistApiKeys();
  renderApiKeys();
  showToast('Đã xoá key', 'success');
}

// Show toast notification
function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  const toastMessage = document.getElementById('toast-message');

  toastMessage.textContent = message;
  toast.className = 'lp-toast show ' + type;

  setTimeout(() => {
    toast.className = 'lp-toast';
  }, 3000);
}

// Listen for messages from background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'updateUsageStats') {
    loadUsageStats();
  } else if (request.action === 'reloadSettings') {
    loadSettings();
  }
  return true;
});

// Update reset time every minute
setInterval(() => {
  updateResetTime();
}, 60000);

// ========== Keyboard Shortcuts ==========
(function renderShortcuts() {
  const ua = navigator.userAgent.toUpperCase();
  const platform = (navigator.platform || '').toUpperCase();
  let detectedOS = 'win';
  if (platform.includes('MAC') || ua.includes('MAC')) detectedOS = 'mac';
  else if (platform.includes('LINUX') || ua.includes('LINUX')) detectedOS = 'linux';

  const modByOS = {
    mac: '⌥ Option + ⇧ Shift',
    win: 'Alt + Shift',
    linux: 'Alt + Shift',
  };

  function buildShortcuts(os) {
    const mod = modByOS[os];
    return [
      { keys: `${mod} + T`, desc: 'Translate selected text' },
      { keys: `${mod} + G`, desc: 'Check grammar of selected text' },
      { keys: `${mod} + F`, desc: 'Open My Flashcards' },
      { keys: `${mod} + S`, desc: 'Open Settings' },
      { keys: 'Not set', desc: 'Open Translation History', note: 'Bind manually at chrome://extensions/shortcuts (Chrome cho phép tối đa 4 phím mặc định)' },
    ];
  }

  const list = document.getElementById('shortcutList');
  const tabs = document.querySelectorAll('#osTabs .os-tab');
  if (!list) return;

  function render(os) {
    const shortcuts = buildShortcuts(os);
    list.innerHTML = shortcuts.map(s => `
      <div class="lp-shortcut-item">
        <kbd${s.keys === 'Not set' ? ' class="kbd-unset"' : ''}>${s.keys}</kbd>
        <span>
          ${s.desc}
          ${s.note ? `<small class="lp-shortcut-note">${s.note}</small>` : ''}
        </span>
      </div>
    `).join('');
    tabs.forEach(t => t.classList.toggle('active', t.dataset.os === os));
  }

  tabs.forEach(tab => {
    tab.addEventListener('click', () => render(tab.dataset.os));
  });

  render(detectedOS);
})();

// ========== Cross-nav buttons ==========
document.getElementById('openHistoryBtn')?.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('pages/history/history.html') });
});
document.getElementById('openFlashcardsBtn')?.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('pages/flashcards/flashcards.html') });
});

// ========== Theme Initialization ==========
const themeToggleBtn = document.getElementById('themeToggleBtn');
const themeIcon = document.getElementById('themeIcon');

function applyTheme(theme) {
    if (theme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        setIcon(themeIcon, 'sun', { size: 16 });
    } else {
        document.documentElement.removeAttribute('data-theme');
        setIcon(themeIcon, 'moon', { size: 16 });
    }
}

// Toggle button click
if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        const newTheme = isDark ? 'light' : 'dark';
        chrome.storage.local.set({ globalTheme: newTheme });
        applyTheme(newTheme); // Apply locally IMMEDIATELY
    });
}

// Listen for global theme changes across tabs
chrome.storage.onChanged.addListener((changes) => {
    if (changes.globalTheme) {
        applyTheme(changes.globalTheme.newValue === 'dark' ? 'dark' : 'light');
    }
});
