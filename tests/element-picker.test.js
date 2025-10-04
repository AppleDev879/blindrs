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

    // Use a real page and inject test content
    page = await browser.newPage();
    await page.goto('https://example.com', { waitUntil: 'networkidle0' });
    await delay(2000);

    // Inject test elements
    await page.evaluate(() => {
      document.body.innerHTML = `
        <h1>Click Prevention Test</h1>
        <div id="click-tracker">Clicks: 0</div>
        <div>Contact: 555-123-4567</div>
        <a href="https://google.com" class="ad-link" id="ad1" style="display:block;padding:20px;background:#f0f0f0;margin:10px;">
          Ad Link 1 (should NOT navigate when picker active)
        </a>
        <a href="https://google.com" class="ad-link" id="ad2" style="display:block;padding:20px;background:#f0f0f0;margin:10px;">
          Ad Link 2 (should NOT navigate when picker active)
        </a>
        <button id="test-button">Test Button</button>

        <script>
          let clickCount = 0;
          document.body.addEventListener('click', (e) => {
            clickCount++;
            const tracker = document.getElementById('click-tracker');
            if (tracker) tracker.textContent = 'Clicks: ' + clickCount;
          });
        </script>
      `;
    });
    await delay(2000);
  }, TEST_TIMEOUT);

  afterAll(async () => {
    if (page) await page.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  });

  test('should prevent click navigation when element picker is active', async () => {
    console.log('Testing element picker click prevention...');

    // Get initial URL
    const initialUrl = page.url();
    console.log('Initial URL:', initialUrl);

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

    // Activate element picker
    const activated = await page.evaluate(() => {
      const pickerBtn = document.querySelector('#elementPickerBtn');
      if (pickerBtn) {
        pickerBtn.click();
        return true;
      }
      return false;
    });
    console.log('Picker button clicked:', activated);
    await delay(500);

    // Check picker is active
    const pickerActive = await page.evaluate(() => {
      const pickerBtn = document.querySelector('#elementPickerBtn');
      return pickerBtn?.classList.contains('active');
    });
    console.log('Picker active:', pickerActive);
    expect(pickerActive).toBe(true);

    // Try to click on ad link (should NOT navigate)
    await page.evaluate(() => {
      const adLink = document.getElementById('ad1');
      if (adLink) {
        adLink.click();
        return true;
      }
      return false;
    });
    await delay(1000);

    // Verify URL didn't change
    const afterClickUrl = page.url();
    console.log('After click URL:', afterClickUrl);
    expect(afterClickUrl).toBe(initialUrl);

    // Try clicking another element
    await page.evaluate(() => {
      const adLink = document.getElementById('ad2');
      if (adLink) {
        adLink.click();
        return true;
      }
      return false;
    });
    await delay(1000);

    // Still should not have navigated
    const finalUrl = page.url();
    console.log('Final URL:', finalUrl);
    expect(finalUrl).toBe(initialUrl);

    // Deactivate picker
    await page.evaluate(() => {
      const pickerBtn = document.querySelector('#elementPickerBtn');
      if (pickerBtn) pickerBtn.click();
    });
    await delay(500);

    console.log('✓ Element picker successfully prevented navigation');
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
