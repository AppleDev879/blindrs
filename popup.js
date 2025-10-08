// Category-based popup for Blindrs
const perfStart = performance.now();
let currentSettings = {};

// Show loading state immediately (DOM is already loaded since script is at end of body)
document.getElementById('statsText').textContent = 'Loading...';

async function init() {
  try {
    // Start storage read in parallel (don't block)
    const storagePromise = chrome.storage.sync.get(['patternSettings', 'globalPowerState']);

    // Allow popup to render first
    await new Promise(resolve => setTimeout(resolve, 0));

    const data = await storagePromise;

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

    // Render categories using requestAnimationFrame for smooth UI
    requestAnimationFrame(() => {
      renderCategories();
      updateStats();
      console.log(`[Popup] Init completed in ${(performance.now() - perfStart).toFixed(2)}ms`);
    });
  } catch (error) {
    console.error('[Popup] Init error:', error);
  }
}

function renderCategories() {
  const container = document.getElementById('categoriesContainer');
  container.innerHTML = '';

  // Use DocumentFragment for batch DOM insertion (much faster)
  const fragment = document.createDocumentFragment();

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
      e.stopPropagation(); // Prevent triggering header click
      toggleCategory(categoryId, e.target.checked);
    });

    header.appendChild(titleSpan);
    header.appendChild(toggleAll);

    // Patterns container (create before expandBtn so it's in scope)
    const patternsDiv = document.createElement('div');
    patternsDiv.className = 'patterns-container collapsed';

    // Expand/collapse button
    const expandBtn = document.createElement('button');
    expandBtn.className = 'expand-btn';
    expandBtn.textContent = '▶';
    expandBtn.addEventListener('click', (e) => {
      e.stopPropagation(); // Prevent triggering header click twice
      patternsDiv.classList.toggle('collapsed');
      expandBtn.textContent = patternsDiv.classList.contains('collapsed') ? '▶' : '▼';
    });
    header.appendChild(expandBtn);

    // Make entire header clickable for expand/collapse
    header.addEventListener('click', () => {
      patternsDiv.classList.toggle('collapsed');
      expandBtn.textContent = patternsDiv.classList.contains('collapsed') ? '▶' : '▼';
    });

    categoryDiv.appendChild(header);

    // Individual patterns - use fragment here too
    const patternsFragment = document.createDocumentFragment();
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

      patternsFragment.appendChild(patternDiv);
    });

    patternsDiv.appendChild(patternsFragment);
    categoryDiv.appendChild(patternsDiv);
    fragment.appendChild(categoryDiv);
  });

  // Single DOM insertion - much faster than appending each category individually
  container.appendChild(fragment);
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

  // Send to active tab (include custom patterns so they don't get removed)
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      chrome.tabs.sendMessage(tabs[0].id, {
        action: 'updateSettings',
        settings: { ...currentSettings, customPatterns }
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


// Toggle toolbar button
document.getElementById('toggleToolbarBtn').addEventListener('click', async () => {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs[0]) return;

    const response = await chrome.tabs.sendMessage(tabs[0].id, { action: 'toggleToolbar' });

    if (response && response.toolbarVisible !== undefined) {
      const btn = document.getElementById('toggleToolbarBtn');
      btn.textContent = response.toolbarVisible ? '🔧 Hide Toolbar' : '🔧 Show Toolbar';
    }
  } catch (error) {
    console.warn('[Popup] Error toggling toolbar:', error);
  }
});

// Toggle all blurs button
document.getElementById('toggleAllBtn').addEventListener('click', async () => {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs[0]) {
      console.warn('[Popup] No active tab found');
      return;
    }

    const tabId = tabs[0].id;

    // Get current power state
    const stateResponse = await chrome.tabs.sendMessage(tabId, { action: 'getPowerState' });

    if (!stateResponse || stateResponse.powerState === undefined) {
      console.warn('[Popup] No power state response from content script');
      return;
    }

    const currentPowerState = stateResponse.powerState;
    const newPowerState = !currentPowerState;

    // Update button immediately for responsive UI
    updatePowerButton(newPowerState);

    // Toggle the power state (don't await to prevent popup closing delay)
    chrome.tabs.sendMessage(tabId, { action: 'toggleAllBlurs' }).catch(err => {
      console.warn('[Popup] Error toggling blurs:', err);
      // Revert button state on error
      updatePowerButton(currentPowerState);
    });

  } catch (error) {
    if (error.message?.includes('Could not establish connection')) {
      console.warn('[Popup] Content script not loaded on this page');
    } else {
      console.error('[Popup] Error in toggle blurs:', error);
    }
  }
});

// Settings button
document.getElementById('settingsBtn').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});



// Get blur count and toolbar state (defer to not block popup rendering)
setTimeout(async () => {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs[0]) return;

    const tabId = tabs[0].id;

    // Get blur count
    chrome.tabs.sendMessage(tabId, { action: 'getBlurCount' }).then(response => {
      if (response && response.count !== undefined) {
        document.getElementById('blurCountText').textContent = `${response.count} items blurred on this page`;
      }
    }).catch(() => {
      // Content script not loaded (e.g., chrome:// pages)
    });

    // Get toolbar state
    chrome.tabs.sendMessage(tabId, { action: 'getToolbarState' }).then(response => {
      if (response && response.toolbarVisible !== undefined) {
        const btn = document.getElementById('toggleToolbarBtn');
        btn.textContent = response.toolbarVisible ? '🔧 Hide Toolbar' : '🔧 Show Toolbar';
      }
    }).catch(() => {});

    // Get power state from content script, with storage fallback
    chrome.tabs.sendMessage(tabId, { action: 'getPowerState' }).then(response => {
      if (response && response.powerState !== undefined) {
        updatePowerButton(response.powerState);
      }
    }).catch(async () => {
      // Fallback to storage if content script not available
      const data = await chrome.storage.sync.get(['globalPowerState']);
      const powerState = data.globalPowerState !== false; // Default to true
      updatePowerButton(powerState);
    });

  } catch (error) {
    console.error('[Popup] Error fetching tab state:', error);
  }
}, 0);

// Custom Patterns functionality
let customPatterns = [];
let isRegexMode = false;

function loadCustomPatterns() {
  chrome.storage.sync.get(['customPatterns'], (data) => {
    customPatterns = data.customPatterns || [];
    renderCustomPatterns();
  });
}

function saveCustomPatterns() {
  chrome.storage.sync.set({ customPatterns }, () => {
    // Notify content scripts to reload patterns
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach(tab => {
        chrome.tabs.sendMessage(tab.id, {
          action: 'updateSettings',
          settings: { ...currentSettings, customPatterns }
        }).catch(() => {});
      });
    });
  });
}

function renderCustomPatterns() {
  const listContainer = document.getElementById('customPatternsList');
  listContainer.innerHTML = '';

  if (customPatterns.length === 0) {
    listContainer.innerHTML = '<div style="text-align: center; color: #999; font-size: 11px; padding: 8px 0;">No custom patterns yet</div>';
    return;
  }

  customPatterns.forEach((pattern, index) => {
    const item = document.createElement('div');
    item.className = 'custom-pattern-item';

    const label = document.createElement('label');

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = pattern.enabled;
    checkbox.addEventListener('change', () => {
      customPatterns[index].enabled = checkbox.checked;
      saveCustomPatterns();
    });

    const info = document.createElement('div');
    info.className = 'custom-pattern-info';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'custom-pattern-name';
    nameSpan.textContent = pattern.pattern;

    const typeSpan = document.createElement('span');
    typeSpan.className = 'custom-pattern-regex';
    typeSpan.textContent = pattern.isRegex ? '(regex)' : '(text)';

    info.appendChild(nameSpan);
    info.appendChild(typeSpan);

    label.appendChild(checkbox);
    label.appendChild(info);

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn';
    deleteBtn.textContent = '×';
    deleteBtn.addEventListener('click', () => {
      customPatterns.splice(index, 1);
      saveCustomPatterns();
      renderCustomPatterns();
    });

    item.appendChild(label);
    item.appendChild(deleteBtn);
    listContainer.appendChild(item);
  });
}

// Regex safety validation (simplified version from content.js)
function isRegexSafe(patternString) {
  const dangerousPatterns = [
    /(\*|\+|\{[0-9,]+\}){2,}/,  // Consecutive quantifiers
    /\)\s*[*+]/,  // Nested quantifiers like (a+)+ or (x*)*
    /\}\s*[*+]/,  // Nested quantifiers like (a{2})+
    /\(\?\=/,  // Lookaheads
    /\(\?<=/,  // Positive lookbehinds
    /\(\?<!/,  // Negative lookbehinds
    /\{[0-9]{4,}\}/,  // Large quantifiers
    /(\(.*){3,}/,  // Multiple nested groups
  ];

  if (dangerousPatterns.some(p => p.test(patternString))) {
    return { valid: false, reason: 'Contains dangerous pattern constructs' };
  }

  // Try to compile the regex
  try {
    new RegExp(patternString);
    return { valid: true };
  } catch (e) {
    return { valid: false, reason: e.message };
  }
}

function showValidation(message, isError) {
  const validationEl = document.getElementById('validationMessage');
  validationEl.textContent = message;
  validationEl.className = isError ? 'validation-message error' : 'validation-message success';

  if (!isError) {
    setTimeout(() => {
      validationEl.textContent = '';
      validationEl.className = 'validation-message';
    }, 3000);
  }
}

function addCustomPattern() {
  const patternInput = document.getElementById('customPatternInput');
  const pattern = patternInput.value.trim();

  if (!pattern) {
    showValidation('Please enter a pattern', true);
    return;
  }

  // If regex mode, validate regex
  if (isRegexMode) {
    const validation = isRegexSafe(pattern);
    if (!validation.valid) {
      showValidation(`Invalid regex: ${validation.reason}`, true);
      return;
    }
  }

  // Add to list
  customPatterns.push({ pattern, isRegex: isRegexMode, enabled: true });
  saveCustomPatterns();
  renderCustomPatterns();

  // Clear input
  patternInput.value = '';

  showValidation(`✓ Pattern added successfully (${isRegexMode ? 'regex' : 'text'})`, false);
}

// Initialize custom patterns section
function initCustomPatterns() {
  const toggleBtn = document.getElementById('toggleCustomBtn');
  const container = document.getElementById('customPatternsContainer');
  const header = document.querySelector('.custom-patterns-header');

  // Toggle expand/collapse
  const toggleCollapse = () => {
    container.classList.toggle('collapsed');
    toggleBtn.textContent = container.classList.contains('collapsed') ? '▶' : '▼';
  };

  header.addEventListener('click', toggleCollapse);
  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleCollapse();
  });

  // Regex toggle button
  const regexToggleBtn = document.getElementById('regexToggleBtn');
  regexToggleBtn.addEventListener('click', () => {
    isRegexMode = !isRegexMode;
    regexToggleBtn.classList.toggle('active', isRegexMode);

    const patternInput = document.getElementById('customPatternInput');
    if (isRegexMode) {
      patternInput.placeholder = 'Regex pattern (e.g., \\bPROJ-\\d+)';
    } else {
      patternInput.placeholder = 'Pattern (e.g., secret-key or \\bPROJ-\\d+)';
    }
  });

  // Add pattern button
  const addBtn = document.getElementById('addCustomBtn');
  addBtn.addEventListener('click', addCustomPattern);

  // Enter key to add
  const patternInput = document.getElementById('customPatternInput');
  patternInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addCustomPattern();
  });

  // Load and render patterns
  loadCustomPatterns();
}

// Coffee button
document.getElementById('coffeeBtn').addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://buymeacoffee.com/andrew.barrett?new=1' });
});

// Initialize on load - defer custom patterns to not block popup
try {
  init();
  // Defer custom patterns init to not block popup rendering
  setTimeout(() => {
    try {
      initCustomPatterns();
    } catch (error) {
      console.error('[Popup] Custom patterns init error:', error);
    }
  }, 0);
} catch (error) {
  console.error('[Popup] Initialization error:', error);
}