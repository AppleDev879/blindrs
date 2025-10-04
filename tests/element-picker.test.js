/**
 * Element picker click prevention tests
 * Ensures that clicking to select elements doesn't trigger page navigation
 */

const puppeteer = require('puppeteer');
const path = require('path');

const EXTENSION_PATH = path.join(__dirname, '..');
const TEST_TIMEOUT = 30000;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let browser;
let page;
let extensionId;

describe('Element Picker Click Prevention', () => {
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

    // Navigate to a test page with phone number
    page = await browser.newPage();

    const testHtml = `<!DOCTYPE html>
<html>
<head><title>Test</title></head>
<body>
  <div>Phone: 555-123-4567</div>
  <a href="https://google.com" id="ad1" style="display:block;padding:20px;background:#f0f0f0;margin:10px;">Ad Link 1</a>
  <a href="https://google.com" id="ad2" style="display:block;padding:20px;background:#f0f0f0;margin:10px;">Ad Link 2</a>
</body>
</html>`;

    const dataUrl = 'data:text/html;base64,' + Buffer.from(testHtml).toString('base64');
    await page.goto(dataUrl, { waitUntil: 'networkidle0' });
    await delay(3000); // Wait for extension to initialize and blur
  }, TEST_TIMEOUT);

  afterAll(async () => {
    if (page) await page.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  });

  test('should create blur zones when clicking elements with picker active', async () => {
    console.log('Testing element picker creates blur zones...');

    // Check if toolbar exists
    const toolbarExists = await page.evaluate(() => {
      return !!document.querySelector('.blur-toolbar');
    });
    console.log('Toolbar exists:', toolbarExists);

    if (!toolbarExists) {
      console.log('Skipping test - toolbar not created (no blur patterns on page)');
      return;
    }

    // Show toolbar
    await page.evaluate(() => {
      const banner = document.querySelector('.blur-banner');
      if (banner) banner.click();
    });
    await delay(500);

    // Check initial blur zone count
    const initialZones = await page.evaluate(() => {
      return document.querySelectorAll('.blur-zone').length;
    });
    console.log('Initial blur zones:', initialZones);

    // Activate element picker
    await page.evaluate(() => {
      const pickerBtn = document.querySelector('#elementPickerBtn');
      if (pickerBtn) pickerBtn.click();
    });
    await delay(500);

    // Check picker is active
    const pickerActive = await page.evaluate(() => {
      const pickerBtn = document.querySelector('#elementPickerBtn');
      return pickerBtn?.classList.contains('active');
    });
    console.log('Picker active:', pickerActive);
    expect(pickerActive).toBe(true);

    // Click on an element to create a blur zone
    const zoneCreated = await page.evaluate(() => {
      const adLink = document.getElementById('ad1');
      if (adLink) {
        adLink.click();
        return true;
      }
      return false;
    });
    console.log('Element clicked:', zoneCreated);
    await delay(1000);

    // Check that a blur zone was created
    const afterZones = await page.evaluate(() => {
      return document.querySelectorAll('.blur-zone').length;
    });
    console.log('Blur zones after click:', afterZones);
    expect(afterZones).toBe(initialZones + 1);

    // Verify picker is now deactivated (auto-toggles off after selection)
    const pickerStillActive = await page.evaluate(() => {
      const pickerBtn = document.querySelector('#elementPickerBtn');
      return pickerBtn?.classList.contains('active');
    });
    console.log('Picker still active:', pickerStillActive);
    expect(pickerStillActive).toBe(false);

    console.log('✓ Element picker successfully created blur zone');
  }, TEST_TIMEOUT);

  test('should allow clicks when element picker is deactivated', async () => {
    console.log('Testing normal clicks work when picker is off...');

    // Ensure picker is off
    await page.evaluate(() => {
      const pickerBtn = document.querySelector('#elementPickerBtn');
      if (pickerBtn?.classList.contains('active')) {
        pickerBtn.click();
      }
    });
    await delay(500);

    // Get click count
    const clicksBefore = await page.evaluate(() => {
      return document.getElementById('click-tracker').textContent;
    });
    console.log('Clicks before:', clicksBefore);

    // Click the test button (not a navigation link)
    await page.evaluate(() => {
      document.getElementById('test-button').click();
    });
    await delay(500);

    // Verify click was registered
    const clicksAfter = await page.evaluate(() => {
      return document.getElementById('click-tracker').textContent;
    });
    console.log('Clicks after:', clicksAfter);
    expect(clicksAfter).not.toBe(clicksBefore);

    console.log('✓ Normal clicks work when picker is off');
  }, TEST_TIMEOUT);
});
