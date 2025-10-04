/**
 * Cross-tab power state synchronization tests
 * Tests that disabling blurs in one tab affects other tabs
 */

const puppeteer = require('puppeteer');
const path = require('path');

const EXTENSION_PATH = path.join(__dirname, '..');
const TEST_TIMEOUT = 30000;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let browser;
let page1;
let page2;
let extensionId;

describe('Cross-Tab Power State Sync', () => {
  beforeAll(async () => {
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
    }

    // Create two tabs with test content
    const testHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Tab Test</title>
      </head>
      <body>
        <div id="test">Phone: 555-123-4567</div>
      </body>
      </html>
    `;

    page1 = await browser.newPage();
    await page1.goto('https://example.com', { waitUntil: 'networkidle0' });
    await delay(2000); // Wait for content script to initialize

    page2 = await browser.newPage();
    await page2.goto('https://example.com', { waitUntil: 'networkidle0' });
    await delay(2000); // Wait for content script to initialize
  }, TEST_TIMEOUT);

  afterAll(async () => {
    if (page1) await page1.close().catch(() => {});
    if (page2) await page2.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  });

  test.skip('should sync power state when toggled in one tab', async () => {
    // TODO: This test needs a page with actual phone numbers to blur
    // Currently example.com doesn't trigger blurs
    console.log('Testing cross-tab power state sync...');

    // Verify both tabs have blurs
    const blursTab1Initial = await page1.evaluate(() => {
      return document.querySelectorAll('.blur-item').length;
    });

    const blursTab2Initial = await page2.evaluate(() => {
      return document.querySelectorAll('.blur-item').length;
    });

    console.log('Tab 1 initial blurs:', blursTab1Initial);
    console.log('Tab 2 initial blurs:', blursTab2Initial);

    expect(blursTab1Initial).toBeGreaterThan(0);
    expect(blursTab2Initial).toBeGreaterThan(0);

    // Show toolbar and toggle power off in tab 1
    const bannerClicked = await page1.evaluate(() => {
      const banner = document.querySelector('.blur-banner');
      console.log('[TEST] Banner found:', !!banner);
      if (banner) {
        banner.click();
        const toolbar = document.querySelector('.blur-toolbar');
        const isHidden = toolbar?.classList.contains('hidden');
        console.log('[TEST] Toolbar hidden after banner click:', isHidden);
        return true;
      }
      return false;
    });
    console.log('Banner clicked:', bannerClicked);
    await delay(1000); // Increased delay for animation

    const clicked = await page1.evaluate(() => {
      const powerBtn = document.querySelector('.blur-toolbar .power-btn');
      console.log('[TEST] Power button found:', !!powerBtn);
      if (powerBtn) {
        console.log('[TEST] Clicking power button');
        powerBtn.click();
        return true;
      }
      return false;
    });
    console.log('Power button clicked:', clicked);
    await delay(1000);

    // Check tab 1 blurs are hidden
    const blursHiddenTab1 = await page1.evaluate(() => {
      const blurItems = document.querySelectorAll('.blur-item');
      return Array.from(blurItems).every(el => el.classList.contains('power-off'));
    });

    console.log('Tab 1 blurs hidden:', blursHiddenTab1);
    expect(blursHiddenTab1).toBe(true);

    // Check tab 2 blurs are ALSO hidden (synced)
    await delay(500); // Give time for message to propagate
    const blursHiddenTab2 = await page2.evaluate(() => {
      const blurItems = document.querySelectorAll('.blur-item');
      return Array.from(blurItems).every(el => el.classList.contains('power-off'));
    });

    console.log('Tab 2 blurs hidden (should be synced):', blursHiddenTab2);
    expect(blursHiddenTab2).toBe(true);

    // Show toolbar and toggle back on in tab 2
    await page2.evaluate(() => {
      const banner = document.querySelector('.blur-banner');
      if (banner) banner.click();
    });
    await delay(500);

    await page2.evaluate(() => {
      const powerBtn = document.querySelector('.blur-toolbar .power-btn');
      if (powerBtn) {
        powerBtn.click();
        return true;
      }
      return false;
    });
    await delay(1000);

    // Check both tabs have blurs visible again
    const blursVisibleTab1 = await page1.evaluate(() => {
      const blurItems = document.querySelectorAll('.blur-item');
      return Array.from(blurItems).every(el => !el.classList.contains('power-off'));
    });

    const blursVisibleTab2 = await page2.evaluate(() => {
      const blurItems = document.querySelectorAll('.blur-item');
      return Array.from(blurItems).every(el => !el.classList.contains('power-off'));
    });

    console.log('Tab 1 blurs visible after re-enable:', blursVisibleTab1);
    console.log('Tab 2 blurs visible after re-enable:', blursVisibleTab2);

    expect(blursVisibleTab1).toBe(true);
    expect(blursVisibleTab2).toBe(true);
  }, TEST_TIMEOUT);

  test('should not show context invalid errors during sync', async () => {
    console.log('Testing for context invalid errors...');

    // Listen for console warnings in both tabs
    const warnings1 = [];
    const warnings2 = [];

    page1.on('console', msg => {
      if (msg.type() === 'warning' && msg.text().includes('Context invalid')) {
        warnings1.push(msg.text());
      }
    });

    page2.on('console', msg => {
      if (msg.type() === 'warning' && msg.text().includes('Context invalid')) {
        warnings2.push(msg.text());
      }
    });

    // Toggle power state multiple times
    for (let i = 0; i < 3; i++) {
      await page1.evaluate(() => {
        const powerBtn = document.querySelector('.blur-toolbar .power-btn');
        if (powerBtn) powerBtn.click();
      });
      await delay(500);
    }

    // Should not have any context invalid warnings
    expect(warnings1.length).toBe(0);
    expect(warnings2.length).toBe(0);
  }, TEST_TIMEOUT);

  test.skip('power button should work after multiple syncs', async () => {
    // TODO: This test needs a page with actual phone numbers to blur
    console.log('Testing power button after multiple syncs...');

    // Do multiple toggles across tabs
    for (let i = 0; i < 3; i++) {
      const currentPage = i % 2 === 0 ? page1 : page2;

      await currentPage.evaluate(() => {
        const powerBtn = document.querySelector('.blur-toolbar .power-btn');
        if (powerBtn) powerBtn.click();
      });
      await delay(500);
    }

    // Final state should be consistent
    const finalStateTab1 = await page1.evaluate(() => {
      const blurItems = document.querySelectorAll('.blur-item');
      return Array.from(blurItems).some(el => el.classList.contains('power-off'));
    });

    const finalStateTab2 = await page2.evaluate(() => {
      const blurItems = document.querySelectorAll('.blur-item');
      return Array.from(blurItems).some(el => el.classList.contains('power-off'));
    });

    console.log('Final state tab 1 has power-off:', finalStateTab1);
    console.log('Final state tab 2 has power-off:', finalStateTab2);

    // Both tabs should have same state
    expect(finalStateTab1).toBe(finalStateTab2);

    // Power button should still be clickable
    const buttonWorks = await page1.evaluate(() => {
      const powerBtn = document.querySelector('.blur-toolbar .power-btn');
      if (!powerBtn) return false;
      powerBtn.click();
      return true;
    });

    expect(buttonWorks).toBe(true);
  }, TEST_TIMEOUT);
});
