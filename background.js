// Import profile presets
importScripts('profile-presets.js');

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    await chrome.storage.sync.set({
      blurProfiles: {},
      siteProfiles: {},
      defaultProfile: 'default',
      profileMigrationDone: true
    });

    chrome.tabs.create({ url: chrome.runtime.getURL('settings.html') });
  } else if (details.reason === 'update') {
    const data = await chrome.storage.sync.get(['profileMigrationDone']);
    if (!data.profileMigrationDone) {
      chrome.tabs.create({ url: chrome.runtime.getURL('settings.html') });
    }
  }
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'toggle-blurs') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'toggleAllBlurs' });
      }
    });
  }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('[BG] Message received:', request);

  if (request.action === 'getProfile') {
    console.log('[BG] Getting profile:', request.profileId);

    // First check built-in profiles
    const builtinProfile = getPresetProfile(request.profileId);
    if (builtinProfile) {
      console.log('[BG] Found builtin profile:', builtinProfile);
      sendResponse(builtinProfile);
      return true;
    }

    // Then check custom profiles
    chrome.storage.sync.get(['blurProfiles'], (data) => {
      const customProfiles = data.blurProfiles || {};
      const customProfile = customProfiles[request.profileId];

      if (customProfile) {
        console.log('[BG] Found custom profile:', customProfile);
        sendResponse(customProfile);
      } else {
        // Fallback to default profile
        console.log('[BG] Profile not found, returning default');
        const defaultProfile = getPresetProfile('default');
        sendResponse(defaultProfile);
      }
    });

    return true; // Will respond asynchronously
  }

  return false;
});