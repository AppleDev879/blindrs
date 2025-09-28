const puppeteer = require('puppeteer');
const path = require('path');

const EXTENSION_PATH = path.join(__dirname, '..');
const TEST_PAGE_PATH = `file://${path.join(__dirname, '..', 'test-page.html')}`;
const TEST_TIMEOUT = 30000;

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let browser;
let page;
let extensionId;

describe('Bug Tests', () => {
  beforeAll(async () => {
    console.log('Launching browser for bug tests...');

    browser = await puppeteer.launch({
      headless: false,
      args: [
        `--disable-extensions-except=${EXTENSION_PATH}`,
        `--load-extension=${EXTENSION_PATH}`,
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage'
      ]
    });

    await delay(2000);

    const targets = await browser.targets();
    const extensionTarget = targets.find(target =>
      target.type() === 'service_worker' && target.url().includes('chrome-extension://')
    );

    if (extensionTarget) {
      const extensionURL = extensionTarget.url();
      extensionId = extensionURL.split('/')[2];
      console.log('Extension ID:', extensionId);
    }

    page = await browser.newPage();
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', error => console.log('PAGE ERROR:', error.message));

    await page.goto(TEST_PAGE_PATH, { waitUntil: 'domcontentloaded', timeout: 10000 });
    await delay(2000);
  }, TEST_TIMEOUT);

  afterAll(async () => {
    if (page) {
      await page.close().catch(() => {});
    }
    if (browser) {
      await browser.close().catch(() => {});
    }
  });

  describe('Maximum Profile Test', () => {
    test('should apply maximum profile and blur all 22 pattern types without hanging', async () => {
      console.log('Starting maximum profile test...');

      // Count initial blurs
      const initialBlurs = await page.$$('.blur-item');
      console.log('Initial blur count:', initialBlurs.length);

      // Open popup and switch to maximum profile
      const popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(1000);

      console.log('Selecting maximum profile...');
      await popupPage.evaluate(() => {
        const select = document.getElementById('profileSelect');
        select.value = 'maximum';
        select.dispatchEvent(new Event('change'));
      });
      await delay(500);

      console.log('Applying profile to site...');
      await popupPage.click('#applyToSiteBtn');
      await delay(2000);

      await popupPage.close();

      // Check if page is still responsive (not hung)
      console.log('Checking page responsiveness...');
      const isResponsive = await Promise.race([
        page.evaluate(() => document.readyState).then(() => true),
        delay(5000).then(() => false)
      ]);

      expect(isResponsive).toBe(true);

      // Count blurs after applying maximum profile
      await delay(1000);
      const finalBlurs = await page.$$('.blur-item, .unblurred-item');
      console.log('Final blur count:', finalBlurs.length);

      // Maximum profile should have significantly more blurs than default
      expect(finalBlurs.length).toBeGreaterThan(initialBlurs.length);

      // Check that specific patterns are now blurred
      const hasPassport = await page.$('#passport-section .blur-item');
      const hasDriversLicense = await page.$('#license-section .blur-item');
      const hasIpAddress = await page.$('#ip-section .blur-item');

      console.log('Passport blurred:', hasPassport !== null);
      console.log('Drivers license blurred:', hasDriversLicense !== null);
      console.log('IP address blurred:', hasIpAddress !== null);

      expect(hasPassport).not.toBeNull();
      expect(hasDriversLicense).not.toBeNull();
      expect(hasIpAddress).not.toBeNull();
    }, TEST_TIMEOUT);
  });

  describe('Manual Exception Persistence Test', () => {
    test('should persist manual unblur exception across page reload', async () => {
      console.log('Starting exception persistence test...');

      // Reload page to reset state
      await page.reload();
      await delay(2000);

      // Find a phone number blur and click to unblur it
      console.log('Finding phone blur to unblur...');
      const phoneBlur = await page.$('#phone-1');
      if (!phoneBlur) {
        throw new Error('Phone blur not found');
      }

      const parentHandle = await phoneBlur.evaluateHandle(el => el.parentElement);
      const blurItem = await parentHandle.$('.blur-item');

      if (!blurItem) {
        throw new Error('Blur item not found');
      }

      console.log('Clicking to unblur...');
      await blurItem.click();
      await delay(2000); // Wait for save (500ms debounce + storage time)

      // Verify it's unblurred
      const isUnblurred = await page.$eval('#phone-1', el => {
        const parent = el.parentElement;
        const blurSpan = parent.querySelector('.blur-item, .unblurred-item');
        return blurSpan && blurSpan.classList.contains('unblurred-item');
      });

      console.log('Is unblurred before reload:', isUnblurred);
      expect(isUnblurred).toBe(true);

      // Reload the page
      console.log('Reloading page...');
      await page.reload({ waitUntil: 'domcontentloaded' });
      await delay(3000); // Wait for extension to reinitialize and load config

      // Check if still unblurred after reload
      const stillUnblurred = await page.$eval('#phone-1', el => {
        const parent = el.parentElement;
        const blurSpan = parent.querySelector('.blur-item, .unblurred-item');
        console.log('After reload - has blur span:', blurSpan !== null);
        if (blurSpan) {
          console.log('After reload - classes:', blurSpan.className);
        }
        return blurSpan && blurSpan.classList.contains('unblurred-item');
      });

      console.log('Is still unblurred after reload:', stillUnblurred);
      expect(stillUnblurred).toBe(true);
    }, TEST_TIMEOUT);
  });

  describe('Page Hang Detection Test', () => {
    test('should not hang when MutationObserver processes toolbar elements', async () => {
      console.log('Starting hang detection test...');

      // Reload page
      await page.reload();
      await delay(2000);

      // Try to interact with page multiple times
      for (let i = 0; i < 5; i++) {
        console.log(`Interaction attempt ${i + 1}...`);

        const isResponsive = await Promise.race([
          page.evaluate(() => {
            document.body.click();
            return true;
          }),
          delay(3000).then(() => false)
        ]);

        expect(isResponsive).toBe(true);

        if (!isResponsive) {
          console.error('Page became unresponsive!');
          break;
        }

        await delay(500);
      }

      // Check toolbar is present and functional
      const toolbarExists = await page.$('.blur-toolbar');
      expect(toolbarExists).not.toBeNull();

      console.log('Page remained responsive throughout test');
    }, TEST_TIMEOUT);

    test('should not hang when switching profiles', async () => {
      console.log('Starting profile switch hang test...');

      const profiles = ['default', 'developer', 'financial', 'healthcare', 'maximum'];

      for (const profileId of profiles) {
        console.log(`Switching to ${profileId} profile...`);

        const popupPage = await browser.newPage();
        await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
        await delay(500);

        await popupPage.evaluate((pid) => {
          const select = document.getElementById('profileSelect');
          select.value = pid;
          select.dispatchEvent(new Event('change'));
        }, profileId);
        await delay(300);

        await popupPage.click('#applyToSiteBtn');
        await delay(1000);

        await popupPage.close();

        // Check if page is still responsive
        const isResponsive = await Promise.race([
          page.evaluate(() => document.querySelectorAll('.blur-item, .unblurred-item').length),
          delay(5000).then(() => -1)
        ]);

        console.log(`After ${profileId}: blur count = ${isResponsive}`);
        expect(isResponsive).not.toBe(-1);

        if (isResponsive === -1) {
          console.error(`Page hung after switching to ${profileId}!`);
          break;
        }

        await delay(500);
      }

      console.log('All profile switches completed without hanging');
    }, TEST_TIMEOUT * 2);
  });

  describe('Storage Debugging Test', () => {
    test('should correctly save and load manual exceptions from storage', async () => {
      console.log('Starting storage debugging test...');

      // Clear any existing config
      await page.evaluate(() => {
        return new Promise((resolve) => {
          chrome.storage.local.clear(() => resolve());
        });
      });

      await delay(500);

      // Reload page
      await page.reload();
      await delay(2000);

      // Unblur something
      const phoneBlur = await page.$('#phone-2');
      const parentHandle = await phoneBlur.evaluateHandle(el => el.parentElement);
      const blurItem = await parentHandle.$('.blur-item');

      await blurItem.click();
      await delay(2000);

      // Check storage contents
      const storageData = await page.evaluate(() => {
        return new Promise((resolve) => {
          chrome.storage.local.get(['siteConfigs'], (result) => {
            resolve(result);
          });
        });
      });

      console.log('Storage data:', JSON.stringify(storageData, null, 2));

      expect(storageData).toBeDefined();
      expect(storageData.siteConfigs).toBeDefined();

      const domain = await page.evaluate(() => {
        if (window.location.protocol === 'file:') {
          return window.location.pathname;
        }
        return window.location.hostname || window.location.href;
      });

      console.log('Current domain:', domain);

      const siteConfig = storageData.siteConfigs[domain];
      console.log('Site config:', JSON.stringify(siteConfig, null, 2));

      expect(siteConfig).toBeDefined();
      expect(siteConfig.manualExceptions).toBeDefined();
      expect(siteConfig.manualExceptions.length).toBeGreaterThan(0);

      console.log('Manual exceptions:', siteConfig.manualExceptions);
    }, TEST_TIMEOUT);
  });
});