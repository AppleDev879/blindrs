let currentDomain = '';
let currentTab = null;
let allProfiles = {};

async function init() {
  await ProfileManager.migrateOldSettings();

  chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
    if (tabs[0]) {
      currentTab = tabs[0];
      currentDomain = getDomainFromUrl(tabs[0].url);

      document.getElementById('currentSite').textContent = currentDomain;

      await loadProfiles();
      await updateUI();
    }
  });
}

function getDomainFromUrl(url) {
  try {
    if (url.startsWith('file://')) {
      return new URL(url).pathname;
    }
    return new URL(url).hostname || url;
  } catch {
    return url;
  }
}

async function loadProfiles() {
  allProfiles = await ProfileManager.getAllProfiles();
  populateProfileSelect();
}

function populateProfileSelect() {
  const select = document.getElementById('profileSelect');
  select.innerHTML = '';

  const sortedProfiles = Object.values(allProfiles).sort((a, b) => {
    if (a.builtin && !b.builtin) return -1;
    if (!a.builtin && b.builtin) return 1;
    return a.name.localeCompare(b.name);
  });

  sortedProfiles.forEach(profile => {
    const option = document.createElement('option');
    option.value = profile.id;
    option.textContent = `${profile.icon} ${profile.name}${profile.builtin ? '' : ' (Custom)'}`;
    select.appendChild(option);
  });
}

async function updateUI() {
  const defaultProfile = await ProfileManager.getDefaultProfile();
  const siteProfile = await ProfileManager.getActiveProfileForSite(currentDomain);

  const isSiteSpecific = await hasSiteSpecificProfile(currentDomain);

  document.getElementById('profileSelect').value = siteProfile;

  if (isSiteSpecific) {
    document.getElementById('useSiteDefaultBtn').style.display = 'block';
    document.getElementById('applyToSiteBtn').textContent = '📌 Update Site Profile';
    showProfileStatus(`Site-specific: ${allProfiles[siteProfile]?.name || siteProfile}`);
  } else {
    document.getElementById('useSiteDefaultBtn').style.display = 'none';
    document.getElementById('applyToSiteBtn').textContent = '📌 Apply to This Site';
    showProfileStatus(`Using default: ${allProfiles[defaultProfile]?.name || defaultProfile}`);
  }

  queryBlurCount();
}

async function hasSiteSpecificProfile(domain) {
  const data = await chrome.storage.sync.get([ProfileManager.STORAGE_KEY_SITE_PROFILES]);
  const siteProfiles = data[ProfileManager.STORAGE_KEY_SITE_PROFILES] || {};
  return domain in siteProfiles;
}

function showProfileStatus(message) {
  const status = document.getElementById('profileStatus');
  status.textContent = message;
  status.classList.add('visible');
}

function hideProfileStatus() {
  const status = document.getElementById('profileStatus');
  status.classList.remove('visible');
}

async function applyProfileToSite() {
  const selectedProfileId = document.getElementById('profileSelect').value;

  await ProfileManager.setActiveProfileForSite(currentDomain, selectedProfileId);

  const profile = allProfiles[selectedProfileId];
  const settings = {
    ...profile.switches,
    customPatterns: profile.customPatterns || []
  };

  chrome.tabs.sendMessage(currentTab.id, {
    action: 'updateSettings',
    settings: settings
  });

  showProfileStatus(`Applied ${profile.name} to this site`);

  setTimeout(() => {
    updateUI();
  }, 500);
}

async function useSiteDefault() {
  await ProfileManager.clearSiteProfile(currentDomain);

  const defaultProfile = await ProfileManager.getDefaultProfile();
  const profile = allProfiles[defaultProfile];
  const settings = {
    ...profile.switches,
    customPatterns: profile.customPatterns || []
  };

  chrome.tabs.sendMessage(currentTab.id, {
    action: 'updateSettings',
    settings: settings
  });

  showProfileStatus('Cleared site-specific profile');

  setTimeout(() => {
    updateUI();
  }, 500);
}

function queryBlurCount() {
  if (!currentTab) return;

  chrome.tabs.sendMessage(currentTab.id, { action: 'getBlurCount' }, (response) => {
    if (chrome.runtime.lastError || !response) {
      document.getElementById('blurCount').textContent = '0 blurs';
      return;
    }

    const count = response.count || 0;
    document.getElementById('blurCount').textContent = count === 1 ? '1 blur' : `${count} blurs`;
  });
}

function openSettings() {
  chrome.tabs.create({ url: chrome.runtime.getURL('settings.html') });
}

function refreshBlurs() {
  if (!currentTab) return;

  chrome.tabs.sendMessage(currentTab.id, { action: 'reapplyBlurs' });

  showProfileStatus('Refreshing blurs...');

  setTimeout(() => {
    queryBlurCount();
    hideProfileStatus();
  }, 1000);
}

document.addEventListener('DOMContentLoaded', init);

document.getElementById('profileSelect').addEventListener('change', () => {
  const selectedProfileId = document.getElementById('profileSelect').value;
  showProfileStatus(`Selected: ${allProfiles[selectedProfileId]?.name}`);
});

document.getElementById('applyToSiteBtn').addEventListener('click', applyProfileToSite);
document.getElementById('useSiteDefaultBtn').addEventListener('click', useSiteDefault);
document.getElementById('openSettingsBtn').addEventListener('click', openSettings);
document.getElementById('refreshBlursBtn').addEventListener('click', refreshBlurs);
document.getElementById('advancedLink').addEventListener('click', (e) => {
  e.preventDefault();
  openSettings();
});