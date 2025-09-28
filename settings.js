// Category-based settings for blur extension
let currentSettings = {};

async function loadSettings() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(['patternSettings'], (data) => {
      if (data.patternSettings) {
        currentSettings = data.patternSettings;
      } else {
        // Load defaults from BLUR_PROFILES
        currentSettings = {};
        Object.values(BLUR_PROFILES).forEach(category => {
          Object.entries(category.profiles).forEach(([id, profile]) => {
            currentSettings[id] = profile.defaultEnabled;
          });
        });
      }
      resolve();
    });
  });
}

async function saveSettings() {
  return new Promise((resolve) => {
    chrome.storage.sync.set({ patternSettings: currentSettings }, () => {
      console.log('Settings saved');
      resolve();
    });
  });
}

function renderCategories() {
  const container = document.getElementById('categoriesContainer');
  container.innerHTML = '';

  Object.entries(BLUR_PROFILES).forEach(([categoryId, category]) => {
    const categoryDiv = document.createElement('div');
    categoryDiv.className = 'category';

    // Category header
    const header = document.createElement('div');
    header.className = 'category-header';

    const titleDiv = document.createElement('div');
    titleDiv.className = 'category-title';
    titleDiv.innerHTML = `
      <span class="category-icon">${category.icon}</span>
      ${category.label}
    `;

    const metaDiv = document.createElement('div');
    metaDiv.className = 'category-meta';

    // Count enabled patterns in this category
    const patternIds = Object.keys(category.profiles);
    const enabledCount = patternIds.filter(id => currentSettings[id] === true).length;

    const countSpan = document.createElement('span');
    countSpan.className = 'category-count';
    countSpan.textContent = `${enabledCount}/${patternIds.length}`;

    const arrowSpan = document.createElement('span');
    arrowSpan.className = 'category-arrow';
    arrowSpan.textContent = '▶';

    metaDiv.appendChild(countSpan);
    metaDiv.appendChild(arrowSpan);

    header.appendChild(titleDiv);
    header.appendChild(metaDiv);

    // Category content (patterns)
    const content = document.createElement('div');
    content.className = 'category-content';

    Object.entries(category.profiles).forEach(([patternId, pattern]) => {
      const settingDiv = document.createElement('div');
      settingDiv.className = 'setting';

      const label = document.createElement('label');
      label.textContent = pattern.name;
      label.setAttribute('for', patternId);

      const toggleDiv = document.createElement('div');
      toggleDiv.className = 'toggle';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = patternId;
      checkbox.checked = currentSettings[patternId] || false;

      const slider = document.createElement('div');
      slider.className = 'slider';

      checkbox.addEventListener('change', async (e) => {
        currentSettings[patternId] = e.target.checked;
        await saveSettings();

        // Update count display
        const newEnabledCount = patternIds.filter(id => currentSettings[id] === true).length;
        countSpan.textContent = `${newEnabledCount}/${patternIds.length}`;
      });

      toggleDiv.appendChild(checkbox);
      toggleDiv.appendChild(slider);

      settingDiv.appendChild(label);
      settingDiv.appendChild(toggleDiv);
      content.appendChild(settingDiv);
    });

    // Toggle expand/collapse
    header.addEventListener('click', () => {
      const isExpanded = content.classList.contains('expanded');
      if (isExpanded) {
        content.classList.remove('expanded');
        arrowSpan.classList.remove('expanded');
        header.classList.remove('active');
      } else {
        content.classList.add('expanded');
        arrowSpan.classList.add('expanded');
        header.classList.add('active');
      }
    });

    categoryDiv.appendChild(header);
    categoryDiv.appendChild(content);
    container.appendChild(categoryDiv);
  });
}

// Tab switching
function initTabs() {
  const tabs = document.querySelectorAll('.tab');
  const panels = document.querySelectorAll('.tab-panel');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetTab = tab.dataset.tab;

      // Update active tab
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      // Update active panel
      panels.forEach(panel => {
        panel.classList.remove('active');
        if (panel.id === `${targetTab}Tab`) {
          panel.classList.add('active');
        }
      });
    });
  });
}

// Export/Import functionality
function initDataManagement() {
  const exportBtn = document.getElementById('exportBtn');
  const importBtn = document.getElementById('importBtn');
  const exportDataBtn = document.getElementById('exportDataBtn');
  const importDataBtn = document.getElementById('importDataBtn');

  [exportBtn, exportDataBtn].forEach(btn => {
    if (btn) {
      btn.addEventListener('click', exportSettings);
    }
  });

  [importBtn, importDataBtn].forEach(btn => {
    if (btn) {
      btn.addEventListener('click', importSettings);
    }
  });
}

function exportSettings() {
  const data = {
    patternSettings: currentSettings,
    exportDate: new Date().toISOString(),
    version: '2.0'
  };

  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `blur-extension-settings-${new Date().toISOString().split('T')[0]}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function importSettings() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';

  input.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = JSON.parse(e.target.result);

        if (data.patternSettings) {
          currentSettings = data.patternSettings;
          await saveSettings();
          renderCategories();
          alert('Settings imported successfully!');
        } else {
          alert('Invalid settings file format.');
        }
      } catch (error) {
        alert('Error reading settings file: ' + error.message);
      }
    };
    reader.readAsText(file);
  });

  input.click();
}

// Reset functionality
function initReset() {
  const resetBtn = document.getElementById('resetBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', async () => {
      if (confirm('Are you sure you want to reset all settings to defaults? This cannot be undone.')) {
        // Reset to defaults
        currentSettings = {};
        Object.values(BLUR_PROFILES).forEach(category => {
          Object.entries(category.profiles).forEach(([id, profile]) => {
            currentSettings[id] = profile.defaultEnabled;
          });
        });

        await saveSettings();
        renderCategories();
        alert('Settings have been reset to defaults.');
      }
    });
  }
}

// Keyboard shortcuts
function initKeyboardShortcuts() {
  const customizeBtn = document.getElementById('customizeShortcut');
  const shortcutDisplay = document.getElementById('shortcutDisplay');

  // Function to update shortcut display
  function updateShortcutDisplay() {
    if (chrome.commands && chrome.commands.getAll) {
      chrome.commands.getAll((commands) => {
        const toggleCommand = commands.find(cmd => cmd.name === 'toggle-blurs');
        if (toggleCommand && shortcutDisplay) {
          const shortcut = toggleCommand.shortcut || 'Not set';
          shortcutDisplay.textContent = shortcut;
        }
      });
    }
  }

  // Initial load
  updateShortcutDisplay();

  // Refresh when page becomes visible (user might have changed shortcuts)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      updateShortcutDisplay();
    }
  });

  // Also refresh on window focus
  window.addEventListener('focus', updateShortcutDisplay);

  if (customizeBtn) {
    customizeBtn.addEventListener('click', () => {
      chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    });
  }
}

// Initialize everything
async function init() {
  await loadSettings();
  renderCategories();
  initTabs();
  initDataManagement();
  initReset();
  initKeyboardShortcuts();

  // Expand first category by default
  const firstCategory = document.querySelector('.category-header');
  if (firstCategory) {
    firstCategory.click();
  }
}

// Start when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}