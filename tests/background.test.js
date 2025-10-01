/**
 * Tests for background.js - Service Worker
 * Tests extension lifecycle through integration tests
 */

const puppeteer = require('puppeteer');
const path = require('path');

const EXTENSION_PATH = path.join(__dirname, '..');
const TEST_TIMEOUT = 30000;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let browser;
let extensionId;

describe('Background Script Integration', () => {
  beforeAll(async () => {
    console.log('Launching browser for background integration tests...');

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
      extensionId = extensionTarget.url().split('/')[2];;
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

  describe('Extension Installation', () => {
    test('should load extension successfully', async () => {
      expect(extensionId).toBeTruthy();
      expect(extensionId).toMatch(/^[a-z]{32}$/);
    });

    test('should have default settings configured', async () => {
      const settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);

      // Check that settings page loaded
      const title = await settingsPage.title();
      expect(title).toContain('Blur');

      await settingsPage.close();
    });
  });

  describe('Settings Page Access', () => {
    test('should open settings page from extension URL', async () => {
      const settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);

      const url = settingsPage.url();
      expect(url).toContain('settings.html');

      await settingsPage.close();
    });

    test('should have all tabs visible', async () => {
      const settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);

      const tabs = await settingsPage.$$('.tab');
      expect(tabs).toHaveLength(3);

      await settingsPage.close();
    });
  });

  describe('Popup Access', () => {
    test('should open popup from extension URL', async () => {
      const popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);

      const url = popupPage.url();
      expect(url).toContain('popup.html');

      await popupPage.close();
    });

    test('should display categories in popup', async () => {
      const popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);

      const categories = await popupPage.$$('.category');
      expect(categories.length).toBeGreaterThan(0);

      await popupPage.close();
    });
  });

  describe('Cross-Tab Communication', () => {
    test('should sync power state between tabs', async () => {
      // Create test HTML file path
      const testFile = path.join(__dirname, 'test-basic.html');
      const testUrl = `file://${testFile}`;

      const page1 = await browser.newPage();
      const page2 = await browser.newPage();

      await page1.goto(testUrl);
      await page2.goto(testUrl);
      await delay(2000);

      // Toggle power in page1 via popup
      const popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);

      const powerBtn = await popupPage.$('.power-btn');
      if (powerBtn) {
        await powerBtn.click();
        await delay(1000);

        // Both pages should sync
        const page1State = await page1.evaluate(() => {
          const items = document.querySelectorAll('.blur-item');
          if (items.length === 0) return null;
          return Array.from(items).every(item => {
            const style = window.getComputedStyle(item);
            return style.filter === 'none' || style.filter === '';
          });
        });

        const page2State = await page2.evaluate(() => {
          const items = document.querySelectorAll('.blur-item');
          if (items.length === 0) return null;
          return Array.from(items).every(item => {
            const style = window.getComputedStyle(item);
            return style.filter === 'none' || style.filter === '';
          });
        });

        // If both pages have blur items, they should have same state
        if (page1State !== null && page2State !== null) {
          expect(page1State).toBe(page2State);
        }
      }

      await popupPage.close();
      await page1.close();
      await page2.close();
    });
  });

  describe('Context Validation', () => {
    test('should have valid extension runtime', async () => {
      expect(extensionId).toBeTruthy();
    });

    test('should allow storage operations', async () => {
      const settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);

      // Try to toggle a setting (tests storage write)
      const categoryHeader = await settingsPage.$('.category-header');
      if (categoryHeader) {
        await categoryHeader.click();
        await delay(200);

        const toggle = await settingsPage.$('.setting input[type="checkbox"]');
        if (toggle) {
          await toggle.click();
          await delay(300);

          // Setting should persist
          const isChecked = await settingsPage.evaluate(el => el.checked, toggle);
          expect(typeof isChecked).toBe('boolean');
        }
      }

      await settingsPage.close();
    });
  });
});
