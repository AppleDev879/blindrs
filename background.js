// Simplified background script for category-based blur extension

// Initialize with default settings on install
chrome.runtime.onInstalled.addListener(async (details) => {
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
      patternSettings: defaultSettings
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
        patternSettings: defaultSettings
      });
    }
  }
});

// Handle keyboard shortcuts
chrome.commands.onCommand.addListener((command) => {
  if (command === 'toggle-blurs') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'toggleAllBlurs' });
      }
    });
  }
});