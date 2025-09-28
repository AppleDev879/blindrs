const ProfileManager = {
  STORAGE_KEY_PROFILES: 'blurProfiles',
  STORAGE_KEY_SITE_PROFILES: 'siteProfiles',
  STORAGE_KEY_DEFAULT_PROFILE: 'defaultProfile',
  STORAGE_KEY_MIGRATION_DONE: 'profileMigrationDone',

  async getAllProfiles() {
    const data = await chrome.storage.sync.get([this.STORAGE_KEY_PROFILES]);
    const customProfiles = data[this.STORAGE_KEY_PROFILES] || {};

    const allProfiles = {};
    getAllPresetProfiles().forEach(preset => {
      allProfiles[preset.id] = preset;
    });

    Object.entries(customProfiles).forEach(([id, profile]) => {
      allProfiles[id] = profile;
    });

    return allProfiles;
  },

  async getProfile(id) {
    const presetProfile = getPresetProfile(id);
    if (presetProfile) {
      return presetProfile;
    }

    const data = await chrome.storage.sync.get([this.STORAGE_KEY_PROFILES]);
    const customProfiles = data[this.STORAGE_KEY_PROFILES] || {};
    return customProfiles[id] || null;
  },

  async saveProfile(id, profile) {
    if (getPresetProfile(id)) {
      throw new Error('Cannot modify built-in profiles');
    }

    const data = await chrome.storage.sync.get([this.STORAGE_KEY_PROFILES]);
    const customProfiles = data[this.STORAGE_KEY_PROFILES] || {};

    customProfiles[id] = {
      ...profile,
      id,
      builtin: false,
      customPatterns: profile.customPatterns || [],
      lastModified: Date.now()
    };

    await chrome.storage.sync.set({
      [this.STORAGE_KEY_PROFILES]: customProfiles
    });

    return customProfiles[id];
  },

  async deleteProfile(id) {
    if (getPresetProfile(id)) {
      throw new Error('Cannot delete built-in profiles');
    }

    const data = await chrome.storage.sync.get([
      this.STORAGE_KEY_PROFILES,
      this.STORAGE_KEY_SITE_PROFILES,
      this.STORAGE_KEY_DEFAULT_PROFILE
    ]);

    const customProfiles = data[this.STORAGE_KEY_PROFILES] || {};
    const siteProfiles = data[this.STORAGE_KEY_SITE_PROFILES] || {};
    const defaultProfile = data[this.STORAGE_KEY_DEFAULT_PROFILE] || 'default';

    delete customProfiles[id];

    Object.keys(siteProfiles).forEach(domain => {
      if (siteProfiles[domain] === id) {
        siteProfiles[domain] = defaultProfile;
      }
    });

    const updates = {
      [this.STORAGE_KEY_PROFILES]: customProfiles,
      [this.STORAGE_KEY_SITE_PROFILES]: siteProfiles
    };

    if (defaultProfile === id) {
      updates[this.STORAGE_KEY_DEFAULT_PROFILE] = 'default';
    }

    await chrome.storage.sync.set(updates);
  },

  async getActiveProfileForSite(domain) {
    const data = await chrome.storage.sync.get([
      this.STORAGE_KEY_SITE_PROFILES,
      this.STORAGE_KEY_DEFAULT_PROFILE
    ]);

    const siteProfiles = data[this.STORAGE_KEY_SITE_PROFILES] || {};
    const defaultProfile = data[this.STORAGE_KEY_DEFAULT_PROFILE] || 'default';

    return siteProfiles[domain] || defaultProfile;
  },

  async setActiveProfileForSite(domain, profileId) {
    const data = await chrome.storage.sync.get([this.STORAGE_KEY_SITE_PROFILES]);
    const siteProfiles = data[this.STORAGE_KEY_SITE_PROFILES] || {};

    siteProfiles[domain] = profileId;

    await chrome.storage.sync.set({
      [this.STORAGE_KEY_SITE_PROFILES]: siteProfiles
    });
  },

  async clearSiteProfile(domain) {
    const data = await chrome.storage.sync.get([this.STORAGE_KEY_SITE_PROFILES]);
    const siteProfiles = data[this.STORAGE_KEY_SITE_PROFILES] || {};

    delete siteProfiles[domain];

    await chrome.storage.sync.set({
      [this.STORAGE_KEY_SITE_PROFILES]: siteProfiles
    });
  },

  async getDefaultProfile() {
    const data = await chrome.storage.sync.get([this.STORAGE_KEY_DEFAULT_PROFILE]);
    return data[this.STORAGE_KEY_DEFAULT_PROFILE] || 'default';
  },

  async setDefaultProfile(profileId) {
    await chrome.storage.sync.set({
      [this.STORAGE_KEY_DEFAULT_PROFILE]: profileId
    });
  },

  detectProfileFromSwitches(switches) {
    const presetProfiles = getAllPresetProfiles();

    for (const preset of presetProfiles) {
      if (this.switchesMatchProfile(switches, preset.switches)) {
        return preset.id;
      }
    }

    return 'custom';
  },

  switchesMatchProfile(switches, profileSwitches) {
    const allProfileIds = Object.keys(profileSwitches);

    for (const profileId of allProfileIds) {
      const switchValue = switches[profileId] !== undefined ? switches[profileId] : false;
      const profileValue = profileSwitches[profileId];

      if (switchValue !== profileValue) {
        return false;
      }
    }

    return true;
  },

  async migrateOldSettings() {
    const migrationDone = await chrome.storage.sync.get([this.STORAGE_KEY_MIGRATION_DONE]);

    if (migrationDone[this.STORAGE_KEY_MIGRATION_DONE]) {
      return { migrated: false, message: 'Migration already completed' };
    }

    const allProfileIds = getAllProfileIds();
    const oldSettings = await chrome.storage.sync.get(allProfileIds);

    if (Object.keys(oldSettings).length === 0) {
      await chrome.storage.sync.set({
        [this.STORAGE_KEY_DEFAULT_PROFILE]: 'default',
        [this.STORAGE_KEY_PROFILES]: {},
        [this.STORAGE_KEY_SITE_PROFILES]: {},
        [this.STORAGE_KEY_MIGRATION_DONE]: true
      });

      return { migrated: true, message: 'No old settings found, initialized with defaults' };
    }

    const switches = {};
    allProfileIds.forEach(profileId => {
      switches[profileId] = oldSettings[profileId] !== undefined ? oldSettings[profileId] : getDefaultSettings()[profileId];
    });

    const detectedProfile = this.detectProfileFromSwitches(switches);

    if (detectedProfile !== 'custom') {
      await chrome.storage.sync.set({
        [this.STORAGE_KEY_DEFAULT_PROFILE]: detectedProfile,
        [this.STORAGE_KEY_PROFILES]: {},
        [this.STORAGE_KEY_SITE_PROFILES]: {},
        [this.STORAGE_KEY_MIGRATION_DONE]: true
      });

      allProfileIds.forEach(profileId => {
        chrome.storage.sync.remove(profileId);
      });

      return {
        migrated: true,
        message: `Migrated to built-in profile: ${detectedProfile}`,
        profile: detectedProfile
      };
    } else {
      const customProfile = {
        id: 'migrated-custom',
        name: 'My Settings',
        icon: '⭐',
        description: 'Migrated from previous version',
        builtin: false,
        switches,
        lastModified: Date.now()
      };

      await chrome.storage.sync.set({
        [this.STORAGE_KEY_DEFAULT_PROFILE]: 'migrated-custom',
        [this.STORAGE_KEY_PROFILES]: { 'migrated-custom': customProfile },
        [this.STORAGE_KEY_SITE_PROFILES]: {},
        [this.STORAGE_KEY_MIGRATION_DONE]: true
      });

      allProfileIds.forEach(profileId => {
        chrome.storage.sync.remove(profileId);
      });

      return {
        migrated: true,
        message: 'Migrated to custom profile',
        profile: 'migrated-custom'
      };
    }
  },

  async getSwitchesForProfile(profileId) {
    const profile = await this.getProfile(profileId);
    return profile ? profile.switches : null;
  },

  async getSwitchesForActiveSite(domain) {
    const profileId = await this.getActiveProfileForSite(domain);
    return await this.getSwitchesForProfile(profileId);
  },

  generateCustomProfileId() {
    return `custom-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  },

  async duplicateProfile(sourceId, newName) {
    const sourceProfile = await this.getProfile(sourceId);
    if (!sourceProfile) {
      throw new Error('Source profile not found');
    }

    const newId = this.generateCustomProfileId();
    const newProfile = {
      ...sourceProfile,
      id: newId,
      name: newName || `${sourceProfile.name} (Copy)`,
      builtin: false,
      lastModified: Date.now()
    };

    return await this.saveProfile(newId, newProfile);
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ProfileManager;
}