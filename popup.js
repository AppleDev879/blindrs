function buildSettingsUI() {
  const container = document.getElementById('settingsContainer');
  container.innerHTML = '';

  const sortedCategories = Object.entries(BLUR_PROFILES).sort((a, b) =>
    a[1].order - b[1].order
  );

  sortedCategories.forEach(([categoryId, category]) => {
    const categoryDiv = document.createElement('div');
    categoryDiv.className = 'category';

    const header = document.createElement('div');
    header.className = 'category-header';

    const title = document.createElement('div');
    title.className = 'category-title';

    const icon = document.createElement('span');
    icon.className = 'category-icon';
    icon.textContent = category.icon;

    const label = document.createElement('span');
    label.textContent = category.label;

    title.appendChild(icon);
    title.appendChild(label);

    const meta = document.createElement('div');
    meta.className = 'category-meta';

    const count = document.createElement('span');
    count.className = 'category-count';
    count.textContent = `${Object.keys(category.profiles).length}`;

    const arrow = document.createElement('span');
    arrow.className = 'category-arrow';
    arrow.textContent = '▶';

    meta.appendChild(count);
    meta.appendChild(arrow);

    header.appendChild(title);
    header.appendChild(meta);

    const content = document.createElement('div');
    content.className = 'category-content';

    Object.entries(category.profiles).forEach(([profileId, profile]) => {
      const settingDiv = document.createElement('div');
      settingDiv.className = 'setting';

      const settingLabel = document.createElement('label');
      settingLabel.textContent = profile.name;
      settingLabel.setAttribute('for', `${profileId}Toggle`);

      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'toggle';

      const input = document.createElement('input');
      input.type = 'checkbox';
      input.id = `${profileId}Toggle`;
      input.addEventListener('change', saveSettings);

      const slider = document.createElement('span');
      slider.className = 'slider';

      toggleLabel.appendChild(input);
      toggleLabel.appendChild(slider);

      settingDiv.appendChild(settingLabel);
      settingDiv.appendChild(toggleLabel);

      content.appendChild(settingDiv);
    });

    header.addEventListener('click', () => {
      const isExpanded = content.classList.contains('expanded');

      if (isExpanded) {
        content.classList.remove('expanded');
        header.classList.remove('active');
        arrow.classList.remove('expanded');
      } else {
        content.classList.add('expanded');
        header.classList.add('active');
        arrow.classList.add('expanded');
      }
    });

    categoryDiv.appendChild(header);
    categoryDiv.appendChild(content);
    container.appendChild(categoryDiv);
  });
}

function loadSettings() {
  const defaultSettings = getDefaultSettings();

  chrome.storage.sync.get(defaultSettings, (settings) => {
    Object.keys(settings).forEach(profileId => {
      const toggle = document.getElementById(`${profileId}Toggle`);
      if (toggle) {
        toggle.checked = settings[profileId];
      }
    });

    expandCategoriesWithEnabledProfiles(settings);
  });
}

function expandCategoriesWithEnabledProfiles(settings) {
  Object.entries(BLUR_PROFILES).forEach(([categoryId, category]) => {
    const hasEnabledProfile = Object.keys(category.profiles).some(
      profileId => settings[profileId]
    );

    if (hasEnabledProfile) {
      const categoryElements = document.querySelectorAll('.category');
      categoryElements.forEach(el => {
        const header = el.querySelector('.category-header');
        const titleText = header.querySelector('.category-title span:last-child').textContent;

        if (titleText === category.label) {
          const content = el.querySelector('.category-content');
          const arrow = el.querySelector('.category-arrow');

          content.classList.add('expanded');
          header.classList.add('active');
          arrow.classList.add('expanded');
        }
      });
    }
  });
}

function saveSettings() {
  const settings = {};

  getAllProfileIds().forEach(profileId => {
    const toggle = document.getElementById(`${profileId}Toggle`);
    if (toggle) {
      settings[profileId] = toggle.checked;
    }
  });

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
  buildSettingsUI();
  loadSettings();
  loadShortcut();
});

document.getElementById('customizeShortcut').addEventListener('click', openShortcutsPage);