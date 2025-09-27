const defaultSettings = {
  phone: true,
  ssn: true,
  email: true,
  dollar: true,
  creditCard: true
};

function loadSettings() {
  chrome.storage.sync.get(defaultSettings, (settings) => {
    document.getElementById('phoneToggle').checked = settings.phone;
    document.getElementById('ssnToggle').checked = settings.ssn;
    document.getElementById('emailToggle').checked = settings.email;
    document.getElementById('dollarToggle').checked = settings.dollar;
    document.getElementById('creditCardToggle').checked = settings.creditCard;
  });
}

function saveSettings() {
  const settings = {
    phone: document.getElementById('phoneToggle').checked,
    ssn: document.getElementById('ssnToggle').checked,
    email: document.getElementById('emailToggle').checked,
    dollar: document.getElementById('dollarToggle').checked,
    creditCard: document.getElementById('creditCardToggle').checked
  };

  chrome.storage.sync.set(settings, () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'updateSettings', settings });
      }
    });
  });
}

function loadShortcut() {
  chrome.commands.getAll((commands) => {
    const toggleCommand = commands.find(cmd => cmd.name === 'toggle-blurs');
    if (toggleCommand && toggleCommand.shortcut) {
      document.getElementById('shortcutDisplay').textContent = toggleCommand.shortcut;
    }
  });
}

function openShortcutsPage() {
  chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
}

document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  loadShortcut();
});

document.getElementById('phoneToggle').addEventListener('change', saveSettings);
document.getElementById('ssnToggle').addEventListener('change', saveSettings);
document.getElementById('emailToggle').addEventListener('change', saveSettings);
document.getElementById('dollarToggle').addEventListener('change', saveSettings);
document.getElementById('creditCardToggle').addEventListener('change', saveSettings);
document.getElementById('customizeShortcut').addEventListener('click', openShortcutsPage);