// Category-based popup for blur extension
let currentSettings = {};

async function init() {
  // Load current settings and power state
  chrome.storage.sync.get(['patternSettings', 'globalPowerState'], (data) => {
    if (data.patternSettings) {
      currentSettings = data.patternSettings;
    } else {
      // Load defaults
      currentSettings = {
        phone: true,
        email: true,
        ssn: true,
        creditCard: true,
        dollar: true,
        passport: false,
        driversLicense: false,
        dateOfBirth: false,
        bankAccount: false,
        routingNumber: false,
        iban: false,
        bitcoin: false,
        url: false,
        ipAddress: false,
        macAddress: false,
        apiKey: false,
        jwtToken: false,
        uuid: false,
        medicalRecord: false,
        insuranceId: false,
        vin: false,
        licensePlate: false
      };
    }

    // Update power button based on global state
    const globalPowerState = data.globalPowerState !== false; // Default to true if not set
    updatePowerButton(globalPowerState);

    renderCategories();
    updateStats();
  });
}

function renderCategories() {
  const container = document.getElementById('categoriesContainer');
  container.innerHTML = '';

  // Group patterns by category from BLUR_PROFILES
  Object.entries(BLUR_PROFILES).forEach(([categoryId, category]) => {
    const categoryDiv = document.createElement('div');
    categoryDiv.className = 'category';

    // Category header
    const header = document.createElement('div');
    header.className = 'category-header';

    const titleSpan = document.createElement('span');
    titleSpan.innerHTML = `${category.icon} ${category.label}`;

    // Toggle all checkbox for category
    const toggleAll = document.createElement('input');
    toggleAll.type = 'checkbox';
    toggleAll.className = 'category-toggle';
    toggleAll.dataset.category = categoryId;

    // Check if all patterns in category are enabled
    const patternIds = Object.keys(category.profiles);
    const allEnabled = patternIds.every(id => currentSettings[id] === true);
    const someEnabled = patternIds.some(id => currentSettings[id] === true);

    toggleAll.checked = allEnabled;
    toggleAll.indeterminate = !allEnabled && someEnabled;

    toggleAll.addEventListener('change', (e) => {
      toggleCategory(categoryId, e.target.checked);
    });

    header.appendChild(titleSpan);
    header.appendChild(toggleAll);

    // Expand/collapse button
    const expandBtn = document.createElement('button');
    expandBtn.className = 'expand-btn';
    expandBtn.textContent = '▼';
    expandBtn.addEventListener('click', () => {
      patternsDiv.classList.toggle('collapsed');
      expandBtn.textContent = patternsDiv.classList.contains('collapsed') ? '▶' : '▼';
    });
    header.appendChild(expandBtn);

    categoryDiv.appendChild(header);

    // Patterns container
    const patternsDiv = document.createElement('div');
    patternsDiv.className = 'patterns-container';

    // Individual patterns
    Object.entries(category.profiles).forEach(([patternId, pattern]) => {
      const patternDiv = document.createElement('div');
      patternDiv.className = 'pattern-item';

      const label = document.createElement('label');

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = patternId;
      checkbox.checked = currentSettings[patternId] === true;
      checkbox.addEventListener('change', (e) => {
        updatePattern(patternId, e.target.checked);
      });

      const span = document.createElement('span');
      span.textContent = pattern.name;

      label.appendChild(checkbox);
      label.appendChild(span);
      patternDiv.appendChild(label);

      // Show examples on hover
      if (pattern.examples && pattern.examples.length > 0) {
        const exampleSpan = document.createElement('span');
        exampleSpan.className = 'example';
        exampleSpan.textContent = pattern.examples[0];
        patternDiv.appendChild(exampleSpan);
      }

      patternsDiv.appendChild(patternDiv);
    });

    categoryDiv.appendChild(patternsDiv);
    container.appendChild(categoryDiv);
  });
}

function toggleCategory(categoryId, enabled) {
  const category = BLUR_PROFILES[categoryId];
  if (!category) return;

  Object.keys(category.profiles).forEach(patternId => {
    currentSettings[patternId] = enabled;
    const checkbox = document.getElementById(patternId);
    if (checkbox) checkbox.checked = enabled;
  });

  saveAndApplySettings();
}

function updatePattern(patternId, enabled) {
  currentSettings[patternId] = enabled;

  // Update category checkbox state
  updateCategoryCheckboxes();

  saveAndApplySettings();
}

function updateCategoryCheckboxes() {
  Object.entries(BLUR_PROFILES).forEach(([categoryId, category]) => {
    const toggleCheckbox = document.querySelector(`.category-toggle[data-category="${categoryId}"]`);
    if (!toggleCheckbox) return;

    const patternIds = Object.keys(category.profiles);
    const allEnabled = patternIds.every(id => currentSettings[id] === true);
    const someEnabled = patternIds.some(id => currentSettings[id] === true);

    toggleCheckbox.checked = allEnabled;
    toggleCheckbox.indeterminate = !allEnabled && someEnabled;
  });
}

function updatePowerButton(powerState) {
  const toggleBtn = document.getElementById('toggleAllBtn');
  if (toggleBtn) {
    toggleBtn.textContent = powerState ? '⏻ Disable Blurs' : '⏻ Enable Blurs';
    toggleBtn.style.background = powerState ? '#667eea' : '#999';
    toggleBtn.style.color = 'white';
  }
}

function saveAndApplySettings() {
  // Save settings to storage
  chrome.storage.sync.set({ patternSettings: currentSettings }, () => {
    console.log('Settings saved');
  });

  // Send to active tab
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      chrome.tabs.sendMessage(tabs[0].id, {
        action: 'updateSettings',
        settings: currentSettings
      });
    }
  });

  updateStats();
}

function updateStats() {
  const enabledCount = Object.values(currentSettings).filter(v => v === true).length;
  const totalCount = Object.keys(currentSettings).length;

  document.getElementById('statsText').textContent = `${enabledCount} of ${totalCount} patterns active`;
}

// Quick presets
document.getElementById('presetDefault').addEventListener('click', () => {
  currentSettings = {
    phone: true,
    email: true,
    ssn: true,
    creditCard: true,
    dollar: true,
    passport: false,
    driversLicense: false,
    dateOfBirth: false,
    bankAccount: false,
    routingNumber: false,
    iban: false,
    bitcoin: false,
    url: false,
    ipAddress: false,
    macAddress: false,
    apiKey: false,
    jwtToken: false,
    uuid: false,
    medicalRecord: false,
    insuranceId: false,
    vin: false,
    licensePlate: false
  };
  renderCategories();
  saveAndApplySettings();
});

document.getElementById('presetMaximum').addEventListener('click', () => {
  // Enable all patterns
  Object.keys(currentSettings).forEach(key => {
    currentSettings[key] = true;
  });
  renderCategories();
  saveAndApplySettings();
});

document.getElementById('presetMinimum').addEventListener('click', () => {
  // Disable all patterns
  Object.keys(currentSettings).forEach(key => {
    currentSettings[key] = false;
  });
  renderCategories();
  saveAndApplySettings();
});

// Toggle toolbar button
document.getElementById('toggleToolbarBtn').addEventListener('click', () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      chrome.tabs.sendMessage(tabs[0].id, { action: 'toggleToolbar' }, (response) => {
        if (response && response.toolbarVisible !== undefined) {
          const btn = document.getElementById('toggleToolbarBtn');
          btn.textContent = response.toolbarVisible ? '🔧 Hide Toolbar' : '🔧 Show Toolbar';
        }
      });
    }
  });
});

// Toggle all blurs button
document.getElementById('toggleAllBtn').addEventListener('click', () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      // First get the current power state
      chrome.tabs.sendMessage(tabs[0].id, { action: 'getPowerState' }, (response) => {
        if (response && response.powerState !== undefined) {
          const currentPowerState = response.powerState;
          const newPowerState = !currentPowerState;

          // Update button immediately for responsive UI
          updatePowerButton(newPowerState);

          // Toggle the power state
          chrome.tabs.sendMessage(tabs[0].id, { action: 'toggleAllBlurs' });
        }
      });
    }
  });
});

// Settings button
document.getElementById('settingsBtn').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

// Reset exceptions button
document.getElementById('resetExceptionsBtn').addEventListener('click', () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      chrome.tabs.sendMessage(tabs[0].id, { action: 'resetSiteExceptions' }, (response) => {
        if (response && response.success) {
          console.log('Manual exceptions reset successfully');
          // Update the exception count display
          document.getElementById('exceptionCount').textContent = response.count;
          updateResetButtonState(response.count);
        }
      });
    }
  });
});

function updateExceptionCount() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      chrome.tabs.sendMessage(tabs[0].id, { action: 'getExceptionCount' }, (response) => {
        if (response && response.count !== undefined) {
          document.getElementById('exceptionCount').textContent = response.count;
          updateResetButtonState(response.count);
        }
      });
    }
  });
}

function updateResetButtonState(count) {
  const resetBtn = document.getElementById('resetExceptionsBtn');
  if (resetBtn) {
    resetBtn.disabled = count === 0;
    resetBtn.style.opacity = count === 0 ? '0.5' : '1';
  }
}

// Get blur count and toolbar state
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  if (tabs[0]) {
    // Get blur count
    chrome.tabs.sendMessage(tabs[0].id, { action: 'getBlurCount' }, (response) => {
      if (response && response.count !== undefined) {
        document.getElementById('blurCountText').textContent = `${response.count} items blurred on this page`;
      }
    });

    // Get toolbar state
    chrome.tabs.sendMessage(tabs[0].id, { action: 'getToolbarState' }, (response) => {
      if (response && response.toolbarVisible !== undefined) {
        const btn = document.getElementById('toggleToolbarBtn');
        btn.textContent = response.toolbarVisible ? '🔧 Hide Toolbar' : '🔧 Show Toolbar';
      }
    });

    // Get power state
    chrome.tabs.sendMessage(tabs[0].id, { action: 'getPowerState' }, (response) => {
      if (response && response.powerState !== undefined) {
        updatePowerButton(response.powerState);
      }
    });

    // Get exception count
    updateExceptionCount();
  }
});

// Initialize on load
init();