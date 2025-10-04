/**
 * Zone drawing functionality tests
 * Tests zone creation, text selection prevention, and session-only persistence
 */

const puppeteer = require('puppeteer');
const path = require('path');

const EXTENSION_PATH = path.join(__dirname, '..');
const TEST_TIMEOUT = 30000;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let browser;
let page;
let extensionId;

describe('Zone Drawing', () => {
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

    page = await browser.newPage();
    await page.goto('https://example.com', { waitUntil: 'networkidle0' });
    await delay(2000);
  }, TEST_TIMEOUT);

  afterAll(async () => {
    if (page) await page.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  });

  test('should not select text while drawing zone', async () => {
    console.log('Testing text selection prevention...');

    // Add some text to the page
    await page.evaluate(() => {
      document.body.innerHTML += '<div id="test-text" style="padding: 20px;">This is test text that should not be selected</div>';
    });
    await delay(500);

    // Show toolbar
    const toolbarShown = await page.evaluate(() => {
      const banner = document.querySelector('.blur-banner');
      if (banner) {
        banner.click();
        return true;
      }
      return false;
    });

    if (!toolbarShown) {
      console.log('Skipping test - no toolbar');
      return;
    }
    await delay(500);

    // Activate zone drawing
    await page.evaluate(() => {
      const btn = document.querySelector('#zoneDrawBtn');
      if (btn) btn.click();
    });
    await delay(500);

    // Try to draw a zone over the text (this would normally select text)
    await page.mouse.move(100, 100);
    await page.mouse.down();
    await page.mouse.move(300, 200);
    await page.mouse.up();
    await delay(500);

    // Check that no text was selected
    const selectedText = await page.evaluate(() => {
      return window.getSelection().toString();
    });

    console.log('Selected text:', selectedText);
    expect(selectedText).toBe('');

    console.log('✓ No text selected during zone drawing');
  }, TEST_TIMEOUT);

  test('should create zone on mouse release', async () => {
    console.log('Testing zone creation on mouse release...');

    const initialZones = await page.evaluate(() => {
      return document.querySelectorAll('.blur-zone').length;
    });
    console.log('Initial zones:', initialZones);

    // Activate zone drawing
    await page.evaluate(() => {
      const btn = document.querySelector('#zoneDrawBtn');
      if (btn) btn.click();
    });
    await delay(500);

    // Draw a zone
    await page.mouse.move(150, 150);
    await page.mouse.down();
    await page.mouse.move(350, 250);
    await page.mouse.up();
    await delay(500);

    // Check zone was created
    const afterZones = await page.evaluate(() => {
      return document.querySelectorAll('.blur-zone').length;
    });
    console.log('After zones:', afterZones);

    expect(afterZones).toBe(initialZones + 1);
    console.log('✓ Zone created on mouse release');
  }, TEST_TIMEOUT);

  test('should not persist zones after page reload', async () => {
    console.log('Testing zone persistence...');

    // Create a zone
    await page.evaluate(() => {
      const btn = document.querySelector('#zoneDrawBtn');
      if (btn) btn.click();
    });
    await delay(500);

    await page.mouse.move(200, 200);
    await page.mouse.down();
    await page.mouse.move(400, 300);
    await page.mouse.up();
    await delay(500);

    const zonesBeforeReload = await page.evaluate(() => {
      return document.querySelectorAll('.blur-zone').length;
    });
    console.log('Zones before reload:', zonesBeforeReload);
    expect(zonesBeforeReload).toBeGreaterThan(0);

    // Reload page
    await page.reload({ waitUntil: 'networkidle0' });
    await delay(2000);

    // Check zones are gone
    const zonesAfterReload = await page.evaluate(() => {
      return document.querySelectorAll('.blur-zone').length;
    });
    console.log('Zones after reload:', zonesAfterReload);

    expect(zonesAfterReload).toBe(0);
    console.log('✓ Zones do not persist after reload');
  }, TEST_TIMEOUT);

  test('zone toolbar should be visible on top of all elements', async () => {
    console.log('Testing zone toolbar z-index...');

    // Add an element with high z-index
    await page.evaluate(() => {
      const highZElement = document.createElement('div');
      highZElement.id = 'high-z-element';
      highZElement.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; z-index: 999999; pointer-events: none; background: rgba(0,0,0,0.1);';
      document.body.appendChild(highZElement);
    });
    await delay(500);

    // Create a zone
    await page.evaluate(() => {
      const btn = document.querySelector('#zoneDrawBtn');
      if (btn) btn.click();
    });
    await delay(500);

    await page.mouse.move(250, 250);
    await page.mouse.down();
    await page.mouse.move(450, 350);
    await page.mouse.up();
    await delay(500);

    // Check zone toolbar z-index
    const toolbarZIndex = await page.evaluate(() => {
      const toolbar = document.querySelector('.zone-toolbar');
      if (toolbar) {
        return window.getComputedStyle(toolbar).zIndex;
      }
      return null;
    });

    console.log('Zone toolbar z-index:', toolbarZIndex);
    expect(Number(toolbarZIndex)).toBeGreaterThan(999999);

    console.log('✓ Zone toolbar has high z-index');
  }, TEST_TIMEOUT);
});
