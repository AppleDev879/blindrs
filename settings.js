let currentEditingProfile = null;
let profiles = {};
const ICON_OPTIONS = ['⚙️', '💻', '💰', '🏥', '🔒', '🛡️', '📺', '📋', '⭐', '🎯', '🚀', '💼', '🏠', '🎓', '🎮', '🎵'];

async function loadProfiles() {
  profiles = await ProfileManager.getAllProfiles();
  renderProfilesGrid();
}

function renderProfilesGrid() {
  const grid = document.getElementById('profilesGrid');
  grid.innerHTML = '';

  const sortedProfiles = Object.values(profiles).sort((a, b) => {
    if (a.builtin && !b.builtin) return -1;
    if (!a.builtin && b.builtin) return 1;
    return 0;
  });

  sortedProfiles.forEach(profile => {
    const card = createProfileCard(profile);
    grid.appendChild(card);
  });
}

function createProfileCard(profile) {
  const card = document.createElement('div');
  card.className = `profile-card ${profile.builtin ? 'builtin' : 'custom'}`;
  card.dataset.profileId = profile.id;

  const enabledCount = Object.values(profile.switches).filter(v => v).length;
  const totalCount = Object.keys(profile.switches).length;

  card.innerHTML = `
    <div class="profile-header">
      <div class="profile-icon">${profile.icon}</div>
      <div class="profile-info">
        <h3 class="profile-name">
          ${profile.name}
          <span class="profile-badge ${profile.builtin ? 'builtin' : 'custom'}">
            ${profile.builtin ? 'Built-in' : 'Custom'}
          </span>
        </h3>
      </div>
    </div>
    <p class="profile-description">${profile.description || 'Custom profile'}</p>
    <div class="profile-stats">
      <div class="profile-stat">
        <span>📊</span>
        <span>${enabledCount}/${totalCount} enabled</span>
      </div>
    </div>
    <div class="profile-actions">
      <button class="btn btn-edit" data-action="edit">Edit</button>
      ${profile.builtin ? '' : '<button class="btn btn-delete" data-action="delete">Delete</button>'}
      <button class="btn btn-duplicate" data-action="duplicate">Duplicate</button>
    </div>
  `;

  card.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const action = btn.dataset.action;
      handleProfileAction(profile.id, action);
    });
  });

  return card;
}

async function handleProfileAction(profileId, action) {
  const profile = profiles[profileId];

  switch (action) {
    case 'edit':
      if (profile.builtin) {
        showProfileViewer(profile);
      } else {
        showProfileEditor(profile);
      }
      break;

    case 'delete':
      showDeleteModal(profileId);
      break;

    case 'duplicate':
      const newName = prompt('Enter name for the duplicated profile:', `${profile.name} (Copy)`);
      if (newName) {
        await ProfileManager.duplicateProfile(profileId, newName);
        await loadProfiles();
      }
      break;
  }
}

function showProfileViewer(profile) {
  const panel = document.getElementById('editorPanel');
  panel.innerHTML = '';
  panel.className = 'editor-panel active';

  const header = document.createElement('div');
  header.className = 'editor-header';
  header.innerHTML = `
    <div>
      <span style="font-size: 24px; margin-right: 12px;">${profile.icon}</span>
      <span class="editor-title">${profile.name}</span>
      <span class="profile-badge builtin" style="margin-left: 12px;">Built-in</span>
    </div>
    <button class="btn btn-secondary" id="closeViewerBtn">Close</button>
  `;
  panel.appendChild(header);

  document.getElementById('closeViewerBtn').addEventListener('click', closeEditor);

  const description = document.createElement('p');
  description.textContent = profile.description;
  description.style.marginBottom = '24px';
  description.style.color = '#666';
  panel.appendChild(description);

  const switchesContainer = document.createElement('div');
  switchesContainer.id = 'switchesContainer';
  renderSwitches(switchesContainer, profile.switches, true);
  panel.appendChild(switchesContainer);

  const actions = document.createElement('div');
  actions.style.marginTop = '24px';
  actions.style.display = 'flex';
  actions.style.gap = '12px';

  const duplicateBtn = document.createElement('button');
  duplicateBtn.className = 'btn btn-primary';
  duplicateBtn.textContent = 'Duplicate to Customize';
  duplicateBtn.addEventListener('click', () => duplicateCurrentProfile(profile.id));

  const closeBtn = document.createElement('button');
  closeBtn.className = 'btn btn-secondary';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', closeEditor);

  actions.appendChild(duplicateBtn);
  actions.appendChild(closeBtn);
  panel.appendChild(actions);

  panel.scrollIntoView({ behavior: 'smooth' });
}

function showProfileEditor(profile) {
  currentEditingProfile = profile ? { ...profile } : {
    id: ProfileManager.generateCustomProfileId(),
    name: '',
    icon: '⭐',
    description: '',
    builtin: false,
    switches: getDefaultSettings()
  };

  const panel = document.getElementById('editorPanel');
  panel.innerHTML = '';
  panel.className = 'editor-panel active';

  const header = document.createElement('div');
  header.className = 'editor-header';
  header.innerHTML = `
    <div class="editor-title">${profile ? 'Edit Profile' : 'New Profile'}</div>
    <button class="btn btn-secondary" id="cancelEditorBtn">Cancel</button>
  `;
  panel.appendChild(header);

  document.getElementById('cancelEditorBtn').addEventListener('click', closeEditor);

  const form = document.createElement('form');
  form.onsubmit = (e) => {
    e.preventDefault();
    saveCurrentProfile();
  };

  form.innerHTML = `
    <div class="form-group">
      <label class="form-label">Profile Name</label>
      <input type="text" class="form-input" id="profileName" value="${currentEditingProfile.name}" placeholder="My Profile" required>
    </div>

    <div class="form-group">
      <label class="form-label">Description</label>
      <input type="text" class="form-input" id="profileDescription" value="${currentEditingProfile.description || ''}" placeholder="What this profile is for...">
    </div>

    <div class="form-group">
      <label class="form-label">Icon</label>
      <div class="icon-picker" id="iconPicker"></div>
    </div>

    <div class="form-group">
      <label class="form-label">Blur Settings</label>
      <div id="switchesContainer"></div>
    </div>

    <div style="display: flex; gap: 12px; margin-top: 24px;">
      <button type="submit" class="btn btn-primary">Save Profile</button>
      <button type="button" class="btn btn-secondary" id="formCancelBtn">Cancel</button>
    </div>
  `;

  panel.appendChild(form);

  document.getElementById('formCancelBtn').addEventListener('click', closeEditor);

  renderIconPicker();
  renderSwitches(document.getElementById('switchesContainer'), currentEditingProfile.switches, false);

  panel.scrollIntoView({ behavior: 'smooth' });
}

function renderIconPicker() {
  const picker = document.getElementById('iconPicker');
  picker.innerHTML = '';

  ICON_OPTIONS.forEach(icon => {
    const option = document.createElement('div');
    option.className = 'icon-option';
    if (icon === currentEditingProfile.icon) {
      option.classList.add('selected');
    }
    option.textContent = icon;
    option.addEventListener('click', () => {
      document.querySelectorAll('.icon-option').forEach(el => el.classList.remove('selected'));
      option.classList.add('selected');
      currentEditingProfile.icon = icon;
    });
    picker.appendChild(option);
  });
}

function renderSwitches(container, switches, readonly) {
  container.innerHTML = '';

  Object.entries(BLUR_PROFILES).forEach(([categoryId, category]) => {
    const categoryDiv = document.createElement('div');
    categoryDiv.className = 'category';

    const header = document.createElement('div');
    header.className = 'category-header';

    const title = document.createElement('div');
    title.className = 'category-title';
    title.innerHTML = `
      <span class="category-icon">${category.icon}</span>
      <span>${category.label}</span>
    `;

    const meta = document.createElement('div');
    meta.className = 'category-meta';

    const enabledInCategory = Object.keys(category.profiles).filter(
      profileId => switches[profileId]
    ).length;

    meta.innerHTML = `
      <span class="category-count">${enabledInCategory}/${Object.keys(category.profiles).length}</span>
      <span class="category-arrow">▶</span>
    `;

    header.appendChild(title);
    header.appendChild(meta);

    const content = document.createElement('div');
    content.className = 'category-content';

    Object.entries(category.profiles).forEach(([profileId, profile]) => {
      const settingDiv = document.createElement('div');
      settingDiv.className = 'setting';

      const label = document.createElement('label');
      label.textContent = profile.name;
      label.setAttribute('for', `switch-${profileId}`);

      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'toggle';

      const input = document.createElement('input');
      input.type = 'checkbox';
      input.id = `switch-${profileId}`;
      input.checked = switches[profileId] || false;
      input.disabled = readonly;

      if (!readonly) {
        input.addEventListener('change', () => {
          switches[profileId] = input.checked;
          const count = Object.keys(category.profiles).filter(
            pid => switches[pid]
          ).length;
          meta.querySelector('.category-count').textContent =
            `${count}/${Object.keys(category.profiles).length}`;
        });
      }

      const slider = document.createElement('span');
      slider.className = 'slider';

      toggleLabel.appendChild(input);
      toggleLabel.appendChild(slider);

      settingDiv.appendChild(label);
      settingDiv.appendChild(toggleLabel);
      content.appendChild(settingDiv);
    });

    header.addEventListener('click', () => {
      const isExpanded = content.classList.contains('expanded');
      const arrow = header.querySelector('.category-arrow');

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

async function saveCurrentProfile() {
  currentEditingProfile.name = document.getElementById('profileName').value;
  currentEditingProfile.description = document.getElementById('profileDescription').value;

  try {
    await ProfileManager.saveProfile(currentEditingProfile.id, currentEditingProfile);
    await loadProfiles();
    closeEditor();
  } catch (error) {
    alert('Error saving profile: ' + error.message);
  }
}

function closeEditor() {
  const panel = document.getElementById('editorPanel');
  panel.className = 'editor-panel';
  currentEditingProfile = null;
}

async function duplicateCurrentProfile(profileId) {
  const profile = profiles[profileId];
  const newName = prompt('Enter name for the duplicated profile:', `${profile.name} (Copy)`);
  if (newName) {
    const duplicated = await ProfileManager.duplicateProfile(profileId, newName);
    await loadProfiles();
    showProfileEditor(duplicated);
  }
}

function showDeleteModal(profileId) {
  const modal = document.getElementById('deleteModal');
  modal.classList.add('active');

  const confirmBtn = document.getElementById('confirmDelete');
  const cancelBtn = document.getElementById('cancelDelete');

  const confirmHandler = async () => {
    await ProfileManager.deleteProfile(profileId);
    await loadProfiles();
    modal.classList.remove('active');
    confirmBtn.removeEventListener('click', confirmHandler);
    cancelBtn.removeEventListener('click', cancelHandler);
  };

  const cancelHandler = () => {
    modal.classList.remove('active');
    confirmBtn.removeEventListener('click', confirmHandler);
    cancelBtn.removeEventListener('click', cancelHandler);
  };

  confirmBtn.addEventListener('click', confirmHandler);
  cancelBtn.addEventListener('click', cancelHandler);
}

function setupTabs() {
  const tabs = document.querySelectorAll('.tab');
  const panels = document.querySelectorAll('.tab-panel');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const tabName = tab.dataset.tab;

      tabs.forEach(t => t.classList.remove('active'));
      panels.forEach(p => p.classList.remove('active'));

      tab.classList.add('active');
      document.getElementById(`${tabName}Tab`).classList.add('active');
    });
  });
}

async function exportData() {
  const data = {
    profiles: await chrome.storage.sync.get([ProfileManager.STORAGE_KEY_PROFILES]),
    siteProfiles: await chrome.storage.sync.get([ProfileManager.STORAGE_KEY_SITE_PROFILES]),
    defaultProfile: await chrome.storage.sync.get([ProfileManager.STORAGE_KEY_DEFAULT_PROFILE]),
    version: '2.0',
    exportDate: new Date().toISOString()
  };

  const dataStr = JSON.stringify(data, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(dataBlob);

  const link = document.createElement('a');
  link.href = url;
  link.download = `blur-settings-${Date.now()}.json`;
  link.click();

  URL.revokeObjectURL(url);
}

async function importData() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json';

  input.onchange = async (e) => {
    const file = e.target.files[0];
    const text = await file.text();
    const data = JSON.parse(text);

    if (data.version && data.profiles) {
      await chrome.storage.sync.set(data.profiles);
      await chrome.storage.sync.set(data.siteProfiles);
      await chrome.storage.sync.set(data.defaultProfile);

      alert('Settings imported successfully!');
      await loadProfiles();
    } else {
      alert('Invalid settings file');
    }
  };

  input.click();
}

async function resetSettings() {
  if (confirm('Are you sure you want to reset all settings? This will delete all custom profiles.')) {
    await chrome.storage.sync.clear();
    await chrome.storage.sync.set({
      [ProfileManager.STORAGE_KEY_DEFAULT_PROFILE]: 'default',
      [ProfileManager.STORAGE_KEY_PROFILES]: {},
      [ProfileManager.STORAGE_KEY_SITE_PROFILES]: {},
      [ProfileManager.STORAGE_KEY_MIGRATION_DONE]: true
    });

    alert('Settings reset successfully!');
    await loadProfiles();
  }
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

document.addEventListener('DOMContentLoaded', async () => {
  await ProfileManager.migrateOldSettings();
  await loadProfiles();
  setupTabs();
  loadShortcut();

  document.getElementById('newProfileBtn').addEventListener('click', () => showProfileEditor(null));
  document.getElementById('exportBtn').addEventListener('click', exportData);
  document.getElementById('importBtn').addEventListener('click', importData);
  document.getElementById('exportDataBtn').addEventListener('click', exportData);
  document.getElementById('importDataBtn').addEventListener('click', importData);
  document.getElementById('resetBtn').addEventListener('click', resetSettings);
  document.getElementById('customizeShortcut').addEventListener('click', openShortcutsPage);

  document.getElementById('deleteModal').addEventListener('click', (e) => {
    if (e.target.id === 'deleteModal') {
      e.target.classList.remove('active');
    }
  });
});