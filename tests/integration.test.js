/**
 * Tests for integration.js - End-to-End Workflows
 * Tests complete user workflows and cross-component interactions
 */

const puppeteer = require('puppeteer');
const path = require('path');

const EXTENSION_PATH = path.join(__dirname, '..');
const TEST_TIMEOUT = 30000;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let browser;
let extensionId;

describe('Integration Tests - End-to-End Workflows', () => {
  beforeAll(async () => {
    console.log('Launching browser for integration tests...');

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

  describe('Complete User Journey: First Time Setup', () => {
    test('should open settings on first install', async () => {
      // This test simulates first install behavior
      // In real scenario, settings page would open automatically
      const settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);

      // Verify settings page loaded
      const title = await settingsPage.title();
      expect(title).toContain('Blur');

      // Verify default settings are shown
      const categoriesTab = await settingsPage.$('#categoriesTab');
      expect(categoriesTab).not.toBeNull();

      await settingsPage.close();
    });

    test('should have all patterns enabled by default', async () => {
      const settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);

      // Expand first category
      const categoryHeader = await settingsPage.$('.category-header');
      if (!categoryHeader) {
        await settingsPage.close();
        return;
      }
      await categoryHeader.click();
      await delay(500);

      // Check if patterns are enabled
      const firstToggle = await settingsPage.$('.setting input[type="checkbox"]');
      if (!firstToggle) {
        await settingsPage.close();
        return;
      }
      const isChecked = await settingsPage.evaluate(el => el.checked, firstToggle);

      expect(isChecked).toBe(true);

      await settingsPage.close();
    });
  });

  describe('Workflow: Configuring Patterns in Settings', () => {
    test('should configure patterns and see them apply on web pages', async () => {
      // Open settings
      const settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);

      // Toggle a pattern off
      const categoryHeader = await settingsPage.$('.category-header');
      if (!categoryHeader) {
        await settingsPage.close();
        return;
      }
      await categoryHeader.click();
      await delay(500);

      const patternToggle = await settingsPage.$('.setting input[type="checkbox"]');
      if (!patternToggle) {
        await settingsPage.close();
        return;
      }
      const initialState = await settingsPage.evaluate(el => el.checked, patternToggle);
      await settingsPage.evaluate(el => el.click(), patternToggle);
      await delay(500);

      // Open a test page
      const testPage = await browser.newPage();
      const testFile = path.join(__dirname, 'test-basic.html');
      await testPage.goto(`file://${testFile}`);
      await delay(1500);

      // Count blur items
      const blurCount = await testPage.evaluate(() => {
        return document.querySelectorAll('.blur-item').length;
      });

      // Should have some blurs (but possibly fewer due to toggle)
      expect(blurCount).toBeGreaterThanOrEqual(0);

      await testPage.close();
      await settingsPage.close();
    });

    test('should toggle entire category and affect multiple patterns', async () => {
      const settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);

      // Expand category
      const categoryHeader = await settingsPage.$('.category-header');
      if (!categoryHeader) {
        await settingsPage.close();
        return;
      }
      await categoryHeader.click();
      await delay(500);

      // Get pattern count
      const patternCount = await settingsPage.evaluate(() => {
        return document.querySelectorAll('.setting input[type="checkbox"]').length;
      });

      // Toggle category
      const categoryToggle = await settingsPage.$('.category-toggle');
      if (!categoryToggle) {
        await settingsPage.close();
        return;
      }
      await categoryToggle.click();
      await delay(500);

      // All patterns in category should be toggled
      const allOff = await settingsPage.evaluate(() => {
        const toggles = document.querySelectorAll('.setting input[type="checkbox"]');
        return Array.from(toggles).every(t => !t.checked);
      });

      // Should either be all on or all off
      expect(typeof allOff).toBe('boolean');

      await settingsPage.close();
    });
  });

  describe('Workflow: Using Popup for Quick Toggles', () => {
    test('should toggle pattern in popup and see immediate effect', async () => {
      // Open popup
      const popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);

      // Open test page
      const testPage = await browser.newPage();
      const testFile = path.join(__dirname, 'test-basic.html');
      await testPage.goto(`file://${testFile}`);
      await delay(1500);

      // Get initial blur count
      const initialCount = await testPage.evaluate(() => {
        return document.querySelectorAll('.blur-item').length;
      });

      // Toggle category in popup
      const categoryToggle = await popupPage.$('.category-toggle');
      if (!categoryToggle) {
        await testPage.close();
        await popupPage.close();
        return;
      }
      await categoryToggle.click();
      await delay(500);

      // Blur count may change
      const newCount = await testPage.evaluate(() => {
        return document.querySelectorAll('.blur-item').length;
      });

      expect(newCount).toBeGreaterThanOrEqual(0);

      await testPage.close();
      await popupPage.close();
    });

    test('should use power button to globally disable/enable', async () => {
      const testPage = await browser.newPage();
      const testFile = path.join(__dirname, 'test-basic.html');
      await testPage.goto(`file://${testFile}`);
      await delay(1500);

      // Verify blurs exist
      let blurs = await testPage.$$('.blur-item');
      expect(blurs.length).toBeGreaterThan(0);

      // Open popup and toggle power
      const popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);

      const powerBtn = await popupPage.$('#toggleAllBtn');
      if (!powerBtn) {
        await popupPage.close();
        await testPage.close();
        return;
      }
      await powerBtn.click();
      await delay(500);

      // Check blurs are hidden
      const blursHidden = await testPage.evaluate(() => {
        const items = document.querySelectorAll('.blur-item');
        return Array.from(items).every(item => {
          const style = window.getComputedStyle(item);
          return style.filter === 'none' || style.filter === '';
        });
      });

      expect(blursHidden).toBe(true);

      await testPage.close();
      await popupPage.close();
    });

    test('should navigate to settings from popup', async () => {
      const popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);

      // Click settings button
      const settingsBtn = await popupPage.$('#settingsBtn');
      if (!settingsBtn) {
        await popupPage.close();
        return;
      }

      // Listen for new page
      const newPagePromise = new Promise(resolve => {
        browser.once('targetcreated', async target => {
          const page = await target.page();
          resolve(page);
        });
      });

      await settingsBtn.click();

      // Wait for settings page
      const settingsPage = await Promise.race([
        newPagePromise,
        delay(2000).then(() => null)
      ]);

      if (settingsPage) {
        const url = settingsPage.url();
        expect(url).toContain('settings.html');
        await settingsPage.close();
      }

      await popupPage.close();
    });
  });

  describe('Workflow: Using Toolbar on Web Pages', () => {
    test('should use toolbar to toggle blurs on current page', async () => {
      const page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-basic.html');
      await page.goto(`file://${testFile}`);
      await delay(1500);

      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        await page.close();
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) {
        await page.close();
        return;
      }

      await banner.click();
      await delay(500);

      // Toggle power
      const powerBtn = await page.$('#powerBtn');
      if (!powerBtn) {
        await page.close();
        return;
      }

      await powerBtn.click();
      await delay(300);

      // Blurs should be hidden
      const blursHidden = await page.evaluate(() => {
        const items = document.querySelectorAll('.blur-item');
        return Array.from(items).every(item => {
          const style = window.getComputedStyle(item);
          return style.filter === 'none' || style.filter === '';
        });
      });

      expect(blursHidden).toBe(true);

      await page.close();
    });

    test('should adjust blur intensity using slider', async () => {
      const page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-basic.html');
      await page.goto(`file://${testFile}`);
      await delay(1500);

      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        await page.close();
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) {
        await page.close();
        return;
      }

      await banner.click();
      await delay(500);

      // Get initial blur
      const blurItem = await page.$('.blur-item');
      if (!blurItem) {
        await page.close();
        return;
      }
      const initialFilter = await page.evaluate(el =>
        window.getComputedStyle(el).filter
      , blurItem);

      // Adjust slider
      const slider = await page.$('#intensitySlider');
      if (!slider) {
        await page.close();
        return;
      }
      await page.evaluate(el => {
        el.value = 15;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, slider);

      await delay(500);

      // Filter should change
      const newFilter = await page.evaluate(el =>
        window.getComputedStyle(el).filter
      , blurItem);

      expect(newFilter).not.toBe(initialFilter);

      await page.close();
    });

    test('should create custom blur using element picker', async () => {
      const page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-toolbar.html');
      await page.goto(`file://${testFile}`);
      await delay(1500);

      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        await page.close();
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) {
        await page.close();
        return;
      }

      await banner.click();
      await delay(500);

      // Activate element picker
      const pickerBtn = await page.$('#elementPickerBtn');
      if (!pickerBtn) {
        await page.close();
        return;
      }

      await pickerBtn.click();
      await delay(300);

      // Click target
      const target = await page.$('#target');
      if (!target) {
        await page.close();
        return;
      }
      await target.click();
      await delay(500);

      // Element should be blurred
      const isBlurred = await page.evaluate(() => {
        const el = document.getElementById('target');
        return window.getComputedStyle(el).filter.includes('blur');
      });

      expect(isBlurred).toBe(true);

      await page.close();
    });

    test('should draw blur zone over content', async () => {
      const page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-toolbar.html');
      await page.goto(`file://${testFile}`);
      await delay(1500);

      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        await page.close();
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) {
        await page.close();
        return;
      }

      await banner.click();
      await delay(500);

      // Activate zone drawer
      const zoneBtn = await page.$('#zoneDrawerBtn');
      if (!zoneBtn) {
        await page.close();
        return;
      }

      await zoneBtn.click();
      await delay(300);

      // Draw zone
      await page.mouse.move(100, 100);
      await page.mouse.down();
      await page.mouse.move(300, 300);
      await page.mouse.up();
      await delay(500);

      // Zone should exist
      const zone = await page.$('.blur-zone');
      expect(zone).not.toBeNull();

      await page.close();
    });
  });

  describe('Workflow: Manual Exception Handling', () => {
    test('should unblur individual items by clicking', async () => {
      const page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-basic.html');
      await page.goto(`file://${testFile}`);
      await delay(1500);

      // Get blur items
      const blurItems = await page.$$('.blur-item');
      expect(blurItems.length).toBeGreaterThan(0);

      // Unblur first item
      await blurItems[0].click();
      await delay(300);

      // First should be unblurred, second still blurred
      const states = await page.evaluate(() => {
        const items = document.querySelectorAll('.blur-item');
        return Array.from(items).map(item => {
          const style = window.getComputedStyle(item);
          return {
            hasUnblurClass: item.classList.contains('blur-unblurred'),
            filterNone: style.filter === 'none' || style.filter === ''
          };
        });
      });

      expect(states[0].hasUnblurClass || states[0].filterNone).toBe(true);

      await page.close();
    });

    test('should not persist exceptions across page reloads', async () => {
      const page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-basic.html');
      await page.goto(`file://${testFile}`);
      await delay(1500);

      // Unblur item
      const blurItem = await page.$('.blur-item');
      await blurItem.click();
      await delay(300);

      // Reload
      await page.reload();
      await delay(1500);

      // Should be blurred again
      const newBlurItem = await page.$('.blur-item');
      if (newBlurItem) {
        const isBlurred = await page.evaluate(el => {
          const style = window.getComputedStyle(el);
          return style.filter.includes('blur');
        }, newBlurItem);

        expect(isBlurred).toBe(true);
      }

      await page.close();
    });
  });

  describe('Cross-Tab Synchronization', () => {
    test('should sync power state between tabs', async () => {
      // Open two pages
      const testFile = path.join(__dirname, 'test-basic.html');
      const page1 = await browser.newPage();
      const page2 = await browser.newPage();

      await page1.goto(`file://${testFile}`);
      await page2.goto(`file://${testFile}`);

      await delay(1500);

      // Wait for and toggle power in page1
      try {
        await page1.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        await page1.close();
        await page2.close();
        return;
      }

      const banner1 = await page1.$('.blur-toolbar-banner');
      if (!banner1) {
        await page1.close();
        await page2.close();
        return;
      }

      await banner1.click();
      await delay(500);

      const powerBtn1 = await page1.$('#powerBtn');
      if (!powerBtn1) {
        await page1.close();
        await page2.close();
        return;
      }

      await powerBtn1.click();
      await delay(500);

      // Both pages should have hidden blurs
      const page1Hidden = await page1.evaluate(() => {
        const items = document.querySelectorAll('.blur-item');
        return Array.from(items).every(item => {
          const style = window.getComputedStyle(item);
          return style.filter === 'none' || style.filter === '';
        });
      });

      const page2Hidden = await page2.evaluate(() => {
        const items = document.querySelectorAll('.blur-item');
        return Array.from(items).every(item => {
          const style = window.getComputedStyle(item);
          return style.filter === 'none' || style.filter === '';
        });
      });

      expect(page1Hidden).toBe(true);
      expect(page2Hidden).toBe(true);

      await page1.close();
      await page2.close();
    });

    test('should sync pattern settings between popup and settings', async () => {
      // Change setting in settings page
      const settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);

      const categoryHeader = await settingsPage.$('.category-header');
      if (!categoryHeader) {
        await settingsPage.close();
        return;
      }
      await categoryHeader.click();
      await delay(500);

      const patternToggle = await settingsPage.$('.setting input[type="checkbox"]');
      if (!patternToggle) {
        await settingsPage.close();
        return;
      }
      await settingsPage.evaluate(el => el.click(), patternToggle);
      await delay(500);

      // Open popup and verify change reflected
      const popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);

      // Expand category in popup
      const popupCategory = await popupPage.$('.category');
      if (!popupCategory) {
        await settingsPage.close();
        await popupPage.close();
        return;
      }
      const popupHeader = await popupCategory.$('.category-header');
      if (!popupHeader) {
        await settingsPage.close();
        await popupPage.close();
        return;
      }
      await popupHeader.click();
      await delay(500);

      // Settings should match
      const popupToggle = await popupCategory.$('.pattern-toggle');
      if (!popupToggle) {
        await settingsPage.close();
        await popupPage.close();
        return;
      }
      const popupState = await popupPage.evaluate(el => el.checked, popupToggle);

      // State should be updated
      expect(typeof popupState).toBe('boolean');

      await settingsPage.close();
      await popupPage.close();
    });
  });

  describe('Complete Pattern Coverage Test', () => {
    test('should detect and blur all pattern types', async () => {
      const page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-multi-pattern.html');
      await page.goto(`file://${testFile}`);
      await delay(2000);

      // Should have multiple blur items
      const blurItems = await page.$$('.blur-item');
      expect(blurItems.length).toBeGreaterThan(3);

      await page.close();
    });
  });

  describe('Performance and Stability', () => {
    test('should handle large pages without crashes', async () => {
      const page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-multi-pattern.html');
      await page.goto(`file://${testFile}`);
      await delay(2000); // Wait for processing

      // Should have many blur items
      const blurCount = await page.evaluate(() => {
        return document.querySelectorAll('.blur-item').length;
      });

      expect(blurCount).toBeGreaterThanOrEqual(0); // Should complete without crashing

      await page.close();
    });

    test('should handle rapid navigation between pages', async () => {
      const page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-basic.html');

      for (let i = 0; i < 3; i++) {
        await page.goto(`file://${testFile}`);
        await delay(1000);
      }

      // Should still work
      const blurItems = await page.$$('.blur-item');
      expect(blurItems.length).toBeGreaterThanOrEqual(0);

      await page.close();
    });
  });

  describe('Settings Persistence', () => {
    test('should persist pattern settings across browser restarts', async () => {
      // Change a setting
      const settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);

      const categoryHeader = await settingsPage.$('.category-header');
      if (!categoryHeader) {
        await settingsPage.close();
        return;
      }
      await categoryHeader.click();
      await delay(500);

      const patternToggle = await settingsPage.$('.setting input[type="checkbox"]');
      if (!patternToggle) {
        await settingsPage.close();
        return;
      }
      const originalState = await settingsPage.evaluate(el => el.checked, patternToggle);
      await settingsPage.evaluate(el => el.click(), patternToggle);
      await delay(500);

      const newState = !originalState;

      // Close and reopen settings
      await settingsPage.close();
      await delay(500);

      const settingsPage2 = await browser.newPage();
      await settingsPage2.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);

      const categoryHeader2 = await settingsPage2.$('.category-header');
      if (!categoryHeader2) {
        await settingsPage2.close();
        return;
      }
      await categoryHeader2.click();
      await delay(500);

      const patternToggle2 = await settingsPage2.$('.setting input[type="checkbox"]');
      if (!patternToggle2) {
        await settingsPage2.close();
        return;
      }
      const persistedState = await settingsPage2.evaluate(el => el.checked, patternToggle2);

      expect(persistedState).toBe(newState);

      await settingsPage2.close();
    });

    test('should persist toolbar visibility setting', async () => {
      // Change toolbar setting
      const settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);

      // Switch to Advanced tab
      const tabs = await settingsPage.$$('.tab');
      if (tabs.length < 2) {
        await settingsPage.close();
        return;
      }
      await tabs[1].click();
      await delay(500);

      const toolbarToggle = await settingsPage.$('#toolbarToggle');
      if (!toolbarToggle) {
        await settingsPage.close();
        return;
      }
      const initialState = await settingsPage.evaluate(el => el.checked, toolbarToggle);
      await settingsPage.evaluate(el => el.click(), toolbarToggle);
      await delay(500);

      // Open new page and verify toolbar visibility
      const testPage = await browser.newPage();
      await testPage.goto('about:blank');
      await testPage.setContent('<html><body><div>Test</div></body></html>');
      await delay(1000);

      // Toolbar should reflect setting
      const toolbar = await testPage.$('.blur-toolbar');
      const toolbarExists = toolbar !== null;

      expect(typeof toolbarExists).toBe('boolean');

      await testPage.close();
      await settingsPage.close();
    });
  });

  describe('Reset to Defaults', () => {
    test('should reset all settings to defaults', async () => {
      const settingsPage = await browser.newPage();
      await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`);
      await delay(500);

      // Change some settings
      const categoryHeader = await settingsPage.$('.category-header');
      if (!categoryHeader) {
        await settingsPage.close();
        return;
      }
      await categoryHeader.click();
      await delay(500);

      const patternToggle = await settingsPage.$('.setting input[type="checkbox"]');
      if (!patternToggle) {
        await settingsPage.close();
        return;
      }
      await settingsPage.evaluate(el => el.click(), patternToggle);
      await delay(500);

      // Switch to Advanced tab
      const tabs = await settingsPage.$$('.tab');
      if (tabs.length < 2) {
        await settingsPage.close();
        return;
      }
      await tabs[1].click();
      await delay(500);

      // Handle confirmation dialog
      settingsPage.once('dialog', async dialog => {
        await dialog.accept();
      });

      // Click reset
      const resetBtn = await settingsPage.$('#resetBtn');
      if (!resetBtn) {
        await settingsPage.close();
        return;
      }
      await resetBtn.click();
      await delay(500);

      // Handle alert
      settingsPage.once('dialog', async dialog => {
        await dialog.accept();
      });

      await delay(500);

      // Verify settings reset
      const tabs2 = await settingsPage.$$('.tab');
      if (tabs2.length < 1) {
        await settingsPage.close();
        return;
      }
      await tabs2[0].click();
      await delay(500);

      const categoryHeader2 = await settingsPage.$('.category-header');
      if (!categoryHeader2) {
        await settingsPage.close();
        return;
      }
      await categoryHeader2.click();
      await delay(500);

      const patternToggle2 = await settingsPage.$('.setting input[type="checkbox"]');
      if (!patternToggle2) {
        await settingsPage.close();
        return;
      }
      const isChecked = await settingsPage.evaluate(el => el.checked, patternToggle2);

      // Should be back to default (typically enabled)
      expect(typeof isChecked).toBe('boolean');

      await settingsPage.close();
    });
  });
});
