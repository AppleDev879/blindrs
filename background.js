// Simplified background script for Blindrs

// Helper to check if extension context is valid
function isContextValid() {
  return !!(chrome.runtime && chrome.runtime.id);
}

// Initialize with default settings on install
chrome.runtime.onInstalled.addListener(async (details) => {
  if (!isContextValid()) return;
  if (details.reason === 'install') {
    // Set default pattern settings
    const defaultSettings = {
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

    await chrome.storage.sync.set({
      patternSettings: defaultSettings,
      globalPowerState: true  // Extension enabled by default
    });

    // Open settings page on first install
    chrome.tabs.create({ url: chrome.runtime.getURL('settings.html') });
  } else if (details.reason === 'update') {
    // Handle migration from old profile system if needed
    const data = await chrome.storage.sync.get(['patternSettings']);

    if (!data.patternSettings) {
      // Migrate from old system if needed
      console.log('Migrating to new category-based system');

      // Try to get current profile settings
      const profileData = await chrome.storage.sync.get(['siteProfiles', 'defaultProfile']);

      // Set reasonable defaults
      const defaultSettings = {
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

      await chrome.storage.sync.set({
        patternSettings: defaultSettings,
        globalPowerState: true  // Extension enabled by default
      });
    }
  }
});

// Handle messages for power state synchronization
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (!isContextValid()) {
    return false;
  }

  if (request.action === 'syncPowerState') {
    if (!isContextValid()) {
      sendResponse({ success: false, error: 'Context invalid' });
      return true;
    }

    // Save power state to storage
    chrome.storage.sync.set({ globalPowerState: request.powerState }, () => {
      if (chrome.runtime.lastError) {
        console.warn('[Background] Error saving power state:', chrome.runtime.lastError);
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
        return;
      }

      console.log('[Background] Power state saved:', request.powerState);

      // Broadcast power state change to all tabs
      chrome.tabs.query({}, (tabs) => {
        if (!isContextValid()) return;

        tabs.forEach(tab => {
          if (tab.id !== sender.tab?.id) { // Don't send to originating tab
            chrome.tabs.sendMessage(tab.id, {
              action: 'powerStateChanged',
              powerState: request.powerState
            }, (response) => {
              // Check for errors in callback to avoid console warnings
              if (chrome.runtime.lastError) {
                // Expected for tabs that can't receive messages (e.g., chrome:// pages)
                console.debug('Could not sync to tab:', tab.id, chrome.runtime.lastError.message);
              }
            });
          }
        });
      });

      sendResponse({ success: true });
    });
    return true;
  }
});


// Handle keyboard shortcuts
chrome.commands.onCommand.addListener((command) => {
  if (!isContextValid()) return;

  if (command === 'toggle-blurs') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!isContextValid()) return;

      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'toggleAllBlurs' }, (response) => {
          if (chrome.runtime.lastError) {
            console.debug('Could not send to tab:', chrome.runtime.lastError.message);
          }
        });
      }
    });
  }
});