const defaultSettings = {
  phone: true,
  ssn: true,
  email: true,
  dollar: true
};

function loadSettings() {
  chrome.storage.sync.get(defaultSettings, (settings) => {
    document.getElementById('phoneToggle').checked = settings.phone;
    document.getElementById('ssnToggle').checked = settings.ssn;
    document.getElementById('emailToggle').checked = settings.email;
    document.getElementById('dollarToggle').checked = settings.dollar;
  });
}

function saveSettings() {
  const settings = {
    phone: document.getElementById('phoneToggle').checked,
    ssn: document.getElementById('ssnToggle').checked,
    email: document.getElementById('emailToggle').checked,
    dollar: document.getElementById('dollarToggle').checked
  };

  chrome.storage.sync.set(settings, () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'updateSettings', settings });
      }
    });
  });
}

document.addEventListener('DOMContentLoaded', loadSettings);

document.getElementById('phoneToggle').addEventListener('change', saveSettings);
document.getElementById('ssnToggle').addEventListener('change', saveSettings);
document.getElementById('emailToggle').addEventListener('change', saveSettings);
document.getElementById('dollarToggle').addEventListener('change', saveSettings);