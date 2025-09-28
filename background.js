importScripts('profile-presets.js', 'profile-manager.js');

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
  if (request.action === 'getProfile') {
    ProfileManager.getProfile(request.profileId).then((profile) => {
      sendResponse(profile);
    });
    return true;
  }
});