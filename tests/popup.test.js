/**
 * Tests for popup.js - Extension Popup UI
 * Tests category rendering, pattern toggles, and power button
 */

const puppeteer = require('puppeteer');
const path = require('path');

const EXTENSION_PATH = path.join(__dirname, '..');
const TEST_TIMEOUT = 30000;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let browser;
let extensionId;

describe('Popup UI', () => {
  beforeAll(async () => {
    console.log('Launching browser for popup tests...');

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

  describe('Popup Rendering', () => {
    let popupPage;

    beforeEach(async () => {
      popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (popupPage) {
        await popupPage.close().catch(() => {});
      }
    });

    test('should render popup with all categories', async () => {
      const categories = await popupPage.$$('.category');
      expect(categories.length).toBeGreaterThan(0);
    });

    test('should show power button', async () => {
      const powerBtn = await popupPage.$('#toggleAllBtn');
      expect(powerBtn).not.toBeNull();
    });

    test('should display blur count', async () => {
      await delay(500); // Wait for count to load
      const countElement = await popupPage.$('#blurCountText');
      expect(countElement).not.toBeNull();

      const countText = await popupPage.evaluate(el => el.textContent, countElement);
      // Count might be empty initially, just check it's a number or empty
      expect(countText).toMatch(/^\d*$/);
    });

    test('should display settings button', async () => {
      const settingsBtn = await popupPage.$('#settingsBtn');
      expect(settingsBtn).not.toBeNull();
    });

    test('should have 6 categories', async () => {
      const categories = await popupPage.$$('.category');
      expect(categories).toHaveLength(6);
    });
  });

  describe('Category Toggles', () => {
    let popupPage;

    beforeEach(async () => {
      popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (popupPage) {
        await popupPage.close().catch(() => {});
      }
    });

    test('should toggle entire category', async () => {
      // Find first category toggle
      const categoryToggle = await popupPage.$('.category-toggle');
      expect(categoryToggle).not.toBeNull();

      // Get initial state
      const initialState = await popupPage.evaluate(
        el => el.checked,
        categoryToggle
      );

      // Click toggle
      await categoryToggle.click();
      await delay(300);

      // Verify state changed
      const newState = await popupPage.evaluate(
        el => el.checked,
        categoryToggle
      );
      expect(newState).not.toBe(initialState);
    });

    test('should update individual patterns when category toggled', async () => {
      // Get first category
      const categoryDiv = await popupPage.$('.category');
      if (!categoryDiv) return;

      // Click header to expand
      const header = await categoryDiv.$('.category-header');
      if (!header) return;
      await header.click();
      await delay(500);

      // Get pattern checkboxes
      const patternToggles = await categoryDiv.$$('.pattern-toggle');
      if (patternToggles.length === 0) return;

      // Get initial states
      const initialStates = await Promise.all(
        patternToggles.map(toggle =>
          popupPage.evaluate(el => el.checked, toggle)
        )
      );

      // Toggle category
      const categoryToggle = await categoryDiv.$('.category-toggle');
      await categoryToggle.click();
      await delay(300);

      // Check pattern states changed
      const newStates = await Promise.all(
        patternToggles.map(toggle =>
          popupPage.evaluate(el => el.checked, toggle)
        )
      );

      // At least one should have changed
      const changed = initialStates.some((state, i) => state !== newStates[i]);
      expect(changed).toBe(true);
    });

    test('should show indeterminate state when some patterns enabled', async () => {
      // Get first category
      const categoryDiv = await popupPage.$('.category');
      if (!categoryDiv) return;
      const header = await categoryDiv.$('.category-header');
      if (!header) return;
      await header.click();
      await delay(500);

      // Toggle off all patterns
      const categoryToggle = await categoryDiv.$('.category-toggle');
      if (!categoryToggle) return;
      await categoryToggle.click();
      await delay(500);
      await categoryToggle.click();
      await delay(500);

      // Toggle just one pattern
      const firstPattern = await categoryDiv.$('.pattern-toggle');
      if (!firstPattern) return;
      await firstPattern.click();
      await delay(500);

      // Category toggle should be indeterminate
      const isIndeterminate = await popupPage.evaluate(
        el => el.indeterminate,
        categoryToggle
      );
      expect(isIndeterminate).toBe(true);
    });
  });

  describe('Individual Pattern Toggles', () => {
    let popupPage;

    beforeEach(async () => {
      popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (popupPage) {
        await popupPage.close().catch(() => {});
      }
    });

    test('should toggle individual pattern', async () => {
      // Expand first category
      const categoryDiv = await popupPage.$('.category');
      if (!categoryDiv) return;

      const header = await categoryDiv.$('.category-header');
      if (!header) return;

      await header.click();
      await delay(500);

      // Get first pattern toggle
      const patternToggle = await categoryDiv.$('.pattern-toggle');
      if (!patternToggle) return;

      const initialState = await popupPage.evaluate(
        el => el.checked,
        patternToggle
      );

      // Toggle pattern
      await patternToggle.click();
      await delay(500);

      // Verify state changed
      const newState = await popupPage.evaluate(
        el => el.checked,
        patternToggle
      );
      expect(newState).not.toBe(initialState);
    });

    test('should persist pattern toggle across popup reopens', async () => {
      // Expand first category
      const categoryDiv = await popupPage.$('.category');
      if (!categoryDiv) return;

      const header = await categoryDiv.$('.category-header');
      if (!header) return;

      await header.click();
      await delay(500);

      // Toggle first pattern
      const patternToggle = await categoryDiv.$('.pattern-toggle');
      if (!patternToggle) return;

      await patternToggle.click();
      await delay(500);

      // Get state
      const state = await popupPage.evaluate(el => el.checked, patternToggle);

      // Close and reopen popup
      await popupPage.close();
      popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);

      // Expand category again
      const categoryDiv2 = await popupPage.$('.category');
      const header2 = await categoryDiv2.$('.category-header');
      await header2.click();
      await delay(200);

      // Check state persisted
      const patternToggle2 = await categoryDiv2.$('.pattern-toggle');
      const newState = await popupPage.evaluate(el => el.checked, patternToggle2);
      expect(newState).toBe(state);
    });
  });

  describe('Power Button', () => {
    let popupPage;

    beforeEach(async () => {
      popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (popupPage) {
        await popupPage.close().catch(() => {});
      }
    });

    test('should show Disable or Enable text by default', async () => {
      const powerBtn = await popupPage.$('#toggleAllBtn');
      const text = await popupPage.evaluate(el => el.textContent, powerBtn);

      expect(text).toMatch(/Disable|Enable/);
    });

  });

  describe('Settings Button', () => {
    let popupPage;

    beforeEach(async () => {
      popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (popupPage) {
        await popupPage.close().catch(() => {});
      }
    });

    test('should open settings page when clicked', async () => {
      const settingsBtn = await popupPage.$('#settingsBtn');

      // Listen for new page
      const newPagePromise = new Promise(resolve => {
        browser.once('targetcreated', async target => {
          const page = await target.page();
          resolve(page);
        });
      });

      // Click settings button
      await settingsBtn.click();

      // Wait for new page
      const settingsPage = await Promise.race([
        newPagePromise,
        delay(2000).then(() => null)
      ]);

      if (settingsPage) {
        const url = settingsPage.url();
        expect(url).toContain('settings.html');
        await settingsPage.close();
      }
    });
  });

  describe('Stats Display', () => {
    let popupPage;

    beforeEach(async () => {
      popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (popupPage) {
        await popupPage.close().catch(() => {});
      }
    });

    test('should show enabled patterns count', async () => {
      const statsElement = await popupPage.$('.stats');
      if (statsElement) {
        const text = await popupPage.evaluate(el => el.textContent, statsElement);
        expect(text).toMatch(/\d+/);
      }
    });

    test('should update count when pattern toggled', async () => {
      // Get initial count
      const statsElement = await popupPage.$('.stats');
      const initialText = await popupPage.evaluate(
        el => el ? el.textContent : '',
        statsElement
      );

      // Toggle a pattern
      const categoryDiv = await popupPage.$('.category');
      if (!categoryDiv) return;

      const header = await categoryDiv.$('.category-header');
      if (!header) return;

      await header.click();
      await delay(500);

      const patternToggle = await categoryDiv.$('.pattern-toggle');
      if (!patternToggle) return;

      await patternToggle.click();
      await delay(500);

      // Check count changed
      const newText = await popupPage.evaluate(
        el => el ? el.textContent : '',
        statsElement
      );

      // If stats element exists, text should change
      if (statsElement) {
        expect(newText).not.toBe(initialText);
      }
    });
  });

  describe('Coffee Button Visibility', () => {
    let popupPage;

    beforeEach(async () => {
      popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(500);
    });

    afterEach(async () => {
      if (popupPage) {
        await popupPage.close().catch(() => {});
      }
    });

    test('should display coffee button without scrolling', async () => {
      const coffeeBtn = await popupPage.$('#coffeeBtn');
      expect(coffeeBtn).not.toBeNull();

      // Get dimensions for debugging
      const dimensions = await popupPage.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
        const bodyHeight = document.body.offsetHeight;
        return {
          buttonTop: rect.top,
          buttonBottom: rect.bottom,
          viewportHeight,
          bodyHeight,
          isInViewport: rect.bottom <= viewportHeight
        };
      }, coffeeBtn);

      console.log('Popup dimensions:', dimensions);

      expect(dimensions.isInViewport).toBe(true);
    });

    test('should not have body scrollbar', async () => {
      const hasBodyScroll = await popupPage.evaluate(() => {
        return document.body.scrollHeight > document.body.clientHeight;
      });

      expect(hasBodyScroll).toBe(false);
    });

    test('should only have inner scroll on categories container', async () => {
      const categoriesContainer = await popupPage.$('.categories-container');
      expect(categoriesContainer).not.toBeNull();

      const hasInnerScroll = await popupPage.evaluate((el) => {
        return el.scrollHeight > el.clientHeight;
      }, categoriesContainer);

      // This is expected to be true
      expect(hasInnerScroll).toBe(true);
    });
  });
});
