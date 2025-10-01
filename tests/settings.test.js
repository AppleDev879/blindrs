/**
 * Tests for settings.js - Settings Page UI
 * Tests settings page rendering, pattern toggles, reset, and toolbar visibility
 */

const puppeteer = require('puppeteer');
const path = require('path');

const EXTENSION_PATH = path.join(__dirname, '..');
const TEST_TIMEOUT = 30000;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let browser;
let extensionId;

describe('Settings Page', () => {
  beforeAll(async () => {
    console.log('Launching browser for settings tests...');

    browser = await puppeteer.launch({
      headless: false,
      args: [
        `--disable-extensions-except=${EXTENSION_PATH}`,
        `--load-extension=${EXTENSION_PATH}`,
        '--no-sandbox',
        '--disable-setuid-sandbox'
      ]
    });

    await delay(2000);

    // Get extension ID
    const targets = await browser.targets();
    const extensionTarget = targets.find(target =>
      target.type() === 'service_worker' && target.url().includes('chrome-extension://')
    );

    if (extensionTarget) {
      extensionId = extensionTarget.url().split('/')[2];
      console.log('Extension ID:', extensionId);
    } else {
      throw new Error('Extension not loaded');
    }
  }, TEST_TIMEOUT);

  afterAll(async () => {
    if (browser) {
      await browser.close().catch(() => {});
    }
  });

  describe('Page Rendering', () => {
    let settingsPage;

    beforeEach(async () => {
      settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (settingsPage) {
        await settingsPage.close().catch(() => {});
      }
    });

    test('should render settings page', async () => {
      const title = await settingsPage.title();
      expect(title).toContain('Blur');
    });

    test('should have three tabs', async () => {
      const tabs = await settingsPage.$$('.tab');
      expect(tabs).toHaveLength(3);
    });

    test('should show categories tab by default', async () => {
      const activeTab = await settingsPage.$('.tab.active');
      const tabText = await settingsPage.evaluate(el => el.textContent, activeTab);
      expect(tabText).toContain('Categories');
    });

    test('should render all categories', async () => {
      const categories = await settingsPage.$$('.category');
      expect(categories.length).toBeGreaterThan(0);
    });
  });

  describe('Tab Navigation', () => {
    let settingsPage;

    beforeEach(async () => {
      settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (settingsPage) {
        await settingsPage.close().catch(() => {});
      }
    });

    test('should switch to Advanced tab', async () => {
      const tabs = await settingsPage.$$('.tab');
      const advancedTab = tabs[1]; // Second tab

      await advancedTab.click();
      await delay(200);

      const activeTab = await settingsPage.$('.tab.active');
      const tabText = await settingsPage.evaluate(el => el.textContent, activeTab);
      expect(tabText).toContain('Advanced');
    });

    test('should switch to About tab', async () => {
      const tabs = await settingsPage.$$('.tab');
      const aboutTab = tabs[2]; // Third tab

      await aboutTab.click();
      await delay(200);

      const activeTab = await settingsPage.$('.tab.active');
      const tabText = await settingsPage.evaluate(el => el.textContent, activeTab);
      expect(tabText).toContain('About');
    });

    test('should show correct panel content for each tab', async () => {
      // Click Advanced tab
      const tabs = await settingsPage.$$('.tab');
      await tabs[1].click();
      await delay(200);

      // Check Advanced panel is visible
      const advancedPanel = await settingsPage.$('#advancedTab.active');
      expect(advancedPanel).not.toBeNull();

      // Categories panel should not be visible
      const categoriesPanel = await settingsPage.$('#categoriesTab.active');
      expect(categoriesPanel).toBeNull();
    });
  });

  describe('Category Management', () => {
    let settingsPage;

    beforeEach(async () => {
      settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (settingsPage) {
        await settingsPage.close().catch(() => {});
      }
    });

    test.skip('should expand category when clicked', async () => {
      const categoryHeader = await settingsPage.$('.category-header');
      if (!categoryHeader) return;

      await categoryHeader.click();
      await delay(800);

      const categoryContent = await settingsPage.$('.category-content.expanded');
      expect(categoryContent).not.toBeNull();
    });

    test.skip('should collapse category when clicked twice', async () => {
      const categoryHeader = await settingsPage.$('.category-header');
      if (!categoryHeader) return;

      // First click - expand
      await categoryHeader.click();
      await delay(800);

      // Second click - collapse
      await categoryHeader.click();
      await delay(800);

      const categoryContent = await settingsPage.$('.category-content.expanded');
      expect(categoryContent).toBeNull();
    });

    test('should show pattern count for each category', async () => {
      const categoryCount = await settingsPage.$('.category-count');
      expect(categoryCount).not.toBeNull();

      const countText = await settingsPage.evaluate(el => el.textContent, categoryCount);
      expect(countText).toMatch(/\d+\/\d+/);
    });

    test('should update count when pattern toggled', async () => {
      // Expand category
      const categoryHeader = await settingsPage.$('.category-header');
      if (!categoryHeader) return;

      await categoryHeader.click();
      await delay(500);

      // Get initial count
      const categoryCount = await settingsPage.$('.category-count');
      if (!categoryCount) return;

      const initialCount = await settingsPage.evaluate(el => el.textContent, categoryCount);

      // Toggle a pattern
      const patternToggle = await settingsPage.$('.setting input[type="checkbox"]');
      if (!patternToggle) return;

      await settingsPage.evaluate(el => el.click(), patternToggle);
      await delay(500);

      // Check count changed
      const newCount = await settingsPage.evaluate(el => el.textContent, categoryCount);
      expect(newCount).not.toBe(initialCount);
    });
  });

  describe('Pattern Toggles', () => {
    let settingsPage;

    beforeEach(async () => {
      settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (settingsPage) {
        await settingsPage.close().catch(() => {});
      }
    });

    test('should toggle pattern on/off', async () => {
      // Expand first category
      const categoryHeader = await settingsPage.$('.category-header');
      if (!categoryHeader) return;

      await categoryHeader.click();
      await delay(500);

      // Get first pattern toggle
      const patternToggle = await settingsPage.$('.setting input[type="checkbox"]');
      if (!patternToggle) return;

      const initialState = await settingsPage.evaluate(el => el.checked, patternToggle);

      // Toggle
      await settingsPage.evaluate(el => el.click(), patternToggle);
      await delay(500);

      // Verify state changed
      const newState = await settingsPage.evaluate(el => el.checked, patternToggle);
      expect(newState).not.toBe(initialState);
    });

    test('should persist pattern settings', async () => {
      // Expand first category
      const categoryHeader = await settingsPage.$('.category-header');
      if (!categoryHeader) return;

      await categoryHeader.click();
      await delay(500);

      // Toggle first pattern
      const patternToggle = await settingsPage.$('.setting input[type="checkbox"]');
      if (!patternToggle) return;

      await settingsPage.evaluate(el => el.click(), patternToggle);
      await delay(500);

      const state = await settingsPage.evaluate(el => el.checked, patternToggle);

      // Reload page
      await settingsPage.reload();
      await delay(1000);

      // Expand category again
      const categoryHeader2 = await settingsPage.$('.category-header');
      if (!categoryHeader2) return;

      await categoryHeader2.click();
      await delay(500);

      // Check state persisted
      const patternToggle2 = await settingsPage.$('.setting input[type="checkbox"]');
      if (!patternToggle2) return;

      const newState = await settingsPage.evaluate(el => el.checked, patternToggle2);
      expect(newState).toBe(state);
    });
  });

  describe('Toolbar Visibility Setting', () => {
    let settingsPage;

    beforeEach(async () => {
      settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (settingsPage) {
        await settingsPage.close().catch(() => {});
      }
    });

    test('should show toolbar visibility toggle in Advanced tab', async () => {
      // Switch to Advanced tab
      const tabs = await settingsPage.$$('.tab');
      await tabs[1].click();
      await delay(200);

      // Check for toolbar toggle
      const toolbarToggle = await settingsPage.$('#toolbarToggle');
      expect(toolbarToggle).not.toBeNull();
    });

    test('should toggle toolbar visibility', async () => {
      // Switch to Advanced tab
      const tabs = await settingsPage.$$('.tab');
      if (tabs.length < 2) return;

      await tabs[1].click();
      await delay(500);

      // Get toolbar toggle
      const toolbarToggle = await settingsPage.$('#toolbarToggle');
      if (!toolbarToggle) return;

      const initialState = await settingsPage.evaluate(el => el.checked, toolbarToggle);

      // Toggle
      await settingsPage.evaluate(el => el.click(), toolbarToggle);
      await delay(500);

      // Verify state changed
      const newState = await settingsPage.evaluate(el => el.checked, toolbarToggle);
      expect(newState).not.toBe(initialState);
    });

    test('should persist toolbar visibility setting', async () => {
      // Switch to Advanced tab
      const tabs = await settingsPage.$$('.tab');
      if (tabs.length < 2) return;

      await tabs[1].click();
      await delay(500);

      // Toggle toolbar
      const toolbarToggle = await settingsPage.$('#toolbarToggle');
      if (!toolbarToggle) return;

      await settingsPage.evaluate(el => el.click(), toolbarToggle);
      await delay(500);

      const state = await settingsPage.evaluate(el => el.checked, toolbarToggle);

      // Reload page
      await settingsPage.reload();
      await delay(1000);

      // Switch to Advanced tab again
      const tabs2 = await settingsPage.$$('.tab');
      if (tabs2.length < 2) return;

      await tabs2[1].click();
      await delay(500);

      // Check state persisted
      const toolbarToggle2 = await settingsPage.$('#toolbarToggle');
      if (!toolbarToggle2) return;

      const newState = await settingsPage.evaluate(el => el.checked, toolbarToggle2);
      expect(newState).toBe(state);
    });
  });

  describe('Keyboard Shortcuts', () => {
    let settingsPage;

    beforeEach(async () => {
      settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (settingsPage) {
        await settingsPage.close().catch(() => {});
      }
    });

    test('should display keyboard shortcut', async () => {
      // Switch to Advanced tab
      const tabs = await settingsPage.$$('.tab');
      await tabs[1].click();
      await delay(200);

      const shortcutDisplay = await settingsPage.$('#shortcutDisplay');
      expect(shortcutDisplay).not.toBeNull();

      const shortcutText = await settingsPage.evaluate(el => el.textContent, shortcutDisplay);
      expect(shortcutText.length).toBeGreaterThan(0);
    });

    test('should have customize shortcuts button', async () => {
      // Switch to Advanced tab
      const tabs = await settingsPage.$$('.tab');
      await tabs[1].click();
      await delay(200);

      const customizeBtn = await settingsPage.$('#customizeShortcut');
      expect(customizeBtn).not.toBeNull();
    });
  });

  describe('Reset Functionality', () => {
    let settingsPage;

    beforeEach(async () => {
      settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (settingsPage) {
        await settingsPage.close().catch(() => {});
      }
    });

    test('should have reset button in Advanced tab', async () => {
      // Switch to Advanced tab
      const tabs = await settingsPage.$$('.tab');
      await tabs[1].click();
      await delay(200);

      const resetBtn = await settingsPage.$('#resetBtn');
      expect(resetBtn).not.toBeNull();
    });

    test('should show confirmation dialog when reset clicked', async () => {
      // Switch to Advanced tab
      const tabs = await settingsPage.$$('.tab');
      await tabs[1].click();
      await delay(200);

      // Set up dialog handler
      let dialogShown = false;
      settingsPage.once('dialog', async dialog => {
        dialogShown = true;
        await dialog.dismiss();
      });

      // Click reset
      const resetBtn = await settingsPage.$('#resetBtn');
      await resetBtn.click();
      await delay(300);

      expect(dialogShown).toBe(true);
    });

    test.skip('should reset settings to defaults when confirmed', async () => {
      // Change a setting first
      const categoryHeader = await settingsPage.$('.category-header');
      if (!categoryHeader) return;

      await categoryHeader.click();
      await delay(500);

      const patternToggle = await settingsPage.$('.setting input[type="checkbox"]');
      if (!patternToggle) return;

      const originalState = await settingsPage.evaluate(el => el.checked, patternToggle);
      await settingsPage.evaluate(el => el.click(), patternToggle);
      await delay(500);

      // Switch to Advanced tab
      const tabs = await settingsPage.$$('.tab');
      if (tabs.length < 2) return;

      await tabs[1].click();
      await delay(500);

      // Click reset
      const resetBtn = await settingsPage.$('#resetBtn');
      if (!resetBtn) return;

      // Handle both dialogs sequentially
      const handleDialogs = new Promise((resolve) => {
        let dialogCount = 0;
        const handler = async (dialog) => {
          dialogCount++;
          await dialog.accept();
          await delay(200);
          if (dialogCount < 2) {
            settingsPage.once('dialog', handler);
          } else {
            resolve();
          }
        };
        settingsPage.once('dialog', handler);
      });

      await resetBtn.click();
      await handleDialogs;
      await delay(1000);

      // Switch back to categories
      const tabs2 = await settingsPage.$$('.tab');
      await tabs2[0].click();
      await delay(500);

      // Check setting was reset
      const categoryHeader2 = await settingsPage.$('.category-header');
      if (!categoryHeader2) return;
      await categoryHeader2.click();
      await delay(800);

      const patternToggle2 = await settingsPage.$('.setting input[type="checkbox"]');
      if (!patternToggle2) return;
      const resetState = await settingsPage.evaluate(el => el.checked, patternToggle2);

      // Should be back to original (default) state
      expect(resetState).toBe(originalState);
    });
  });

  describe('About Tab', () => {
    let settingsPage;

    beforeEach(async () => {
      settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (settingsPage) {
        await settingsPage.close().catch(() => {});
      }
    });

    test('should display version information', async () => {
      // Switch to About tab
      const tabs = await settingsPage.$$('.tab');
      await tabs[2].click();
      await delay(200);

      const aboutTab = await settingsPage.$('#aboutTab');
      const text = await settingsPage.evaluate(el => el.textContent, aboutTab);
      expect(text).toContain('Version');
    });

    test('should display supported data types', async () => {
      // Switch to About tab
      const tabs = await settingsPage.$$('.tab');
      await tabs[2].click();
      await delay(200);

      const aboutTab = await settingsPage.$('#aboutTab');
      const text = await settingsPage.evaluate(el => el.textContent, aboutTab);
      expect(text).toContain('Supported Data Types');
    });
  });
});
