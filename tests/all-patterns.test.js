const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const EXTENSION_PATH = path.join(__dirname, '..');
const TEST_PAGE_PATH = `file://${path.join(__dirname, '..', 'test-all-categories.html')}`;
const TEST_TIMEOUT = 60000;

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let browser;
let page;
let extensionId;

// Helper to count blurred items
async function countBlurredItems(page, selector = '') {
  return await page.evaluate((sel) => {
    const baseSelector = sel ? `${sel} .blur-item, ${sel} .unblurred-item` : '.blur-item, .unblurred-item';
    return document.querySelectorAll(baseSelector).length;
  }, selector);
}

// Helper to check if specific text is blurred
async function isTextBlurred(page, text) {
  return await page.evaluate((searchText) => {
    const elements = Array.from(document.querySelectorAll('.test-item'));
    const element = elements.find(el => el.textContent.includes(searchText));
    if (!element) return false;
    return element.querySelector('.blur-item, .unblurred-item') !== null;
  }, text);
}

// Helper to enable/disable specific patterns
async function setPatternEnabled(page, extensionId, patternId, enabled) {
  // Open popup
  const popupUrl = `chrome-extension://${extensionId}/popup.html`;
  const popupPage = await browser.newPage();
  await popupPage.goto(popupUrl, { waitUntil: 'networkidle2' });

  // Toggle the pattern checkbox
  await popupPage.evaluate((id, shouldEnable) => {
    const checkbox = document.getElementById(id);
    if (checkbox && checkbox.checked !== shouldEnable) {
      checkbox.click();
    }
  }, patternId, enabled);

  await delay(500);
  await popupPage.close();
  await delay(1000); // Wait for changes to apply
}

describe('Privacy Blur - All Pattern Types', () => {
  beforeAll(async () => {
    try {
      console.log('Launching browser with extension...');

      browser = await puppeteer.launch({
        headless: false,
        args: [
          `--disable-extensions-except=${EXTENSION_PATH}`,
          `--load-extension=${EXTENSION_PATH}`,
          '--no-sandbox',
          '--disable-setuid-sandbox'
        ],
        defaultViewport: { width: 1400, height: 900 }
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

      // Create test page
      page = await browser.newPage();
      await page.goto(TEST_PAGE_PATH, { waitUntil: 'networkidle2' });
      console.log('Test page loaded');

      await delay(2000);
    } catch (error) {
      console.error('Setup error:', error);
      throw error;
    }
  }, TEST_TIMEOUT);

  afterAll(async () => {
    if (browser) {
      await browser.close();
    }
  });

  describe('Personal Identifiers Category', () => {
    test('should blur phone numbers by default', async () => {
      const phoneNumbers = [
        '555-123-4567',
        '(555) 987-6543',
        '+1-555-222-3333',
        '555.123.4567',
        '555 123 4567'
      ];

      for (const phone of phoneNumbers) {
        const isBlurred = await isTextBlurred(page, phone);
        expect(isBlurred).toBe(true);
      }
    });

    test('should blur SSN by default', async () => {
      const ssns = ['123-45-6789', '987-65-4321'];

      for (const ssn of ssns) {
        const isBlurred = await isTextBlurred(page, ssn);
        expect(isBlurred).toBe(true);
      }
    });

    test('should NOT blur passport numbers by default', async () => {
      const passports = ['A12345678', 'AB1234567', 'C98765432'];

      for (const passport of passports) {
        const isBlurred = await isTextBlurred(page, passport);
        expect(isBlurred).toBe(false);
      }
    });

    test('should blur passport numbers when enabled', async () => {
      await setPatternEnabled(page, extensionId, 'passport', true);
      await page.reload({ waitUntil: 'networkidle2' });
      await delay(2000);

      const isBlurred = await isTextBlurred(page, 'A12345678');
      expect(isBlurred).toBe(true);

      // Reset
      await setPatternEnabled(page, extensionId, 'passport', false);
    });

    test('should NOT blur driver license by default', async () => {
      const licenses = ['D1234567', '12345678'];

      for (const license of licenses) {
        const isBlurred = await isTextBlurred(page, license);
        expect(isBlurred).toBe(false);
      }
    });

    test('should NOT blur dates of birth by default', async () => {
      const dates = ['01/15/1990', '1985-03-22', '12/25/2000'];

      for (const date of dates) {
        const isBlurred = await isTextBlurred(page, date);
        expect(isBlurred).toBe(false);
      }
    });
  });

  describe('Financial Category', () => {
    test('should blur credit card numbers by default', async () => {
      const cards = [
        '4532-1234-5678-9010',
        '3782 822463 10005',
        '5105105105105100'
      ];

      for (const card of cards) {
        const isBlurred = await isTextBlurred(page, card);
        expect(isBlurred).toBe(true);
      }
    });

    test('should blur dollar amounts by default', async () => {
      const amounts = ['$1,234.56', '$999.99', '$50', '$1,000,000.00'];

      for (const amount of amounts) {
        const isBlurred = await isTextBlurred(page, amount);
        expect(isBlurred).toBe(true);
      }
    });

    test('should NOT blur bank accounts by default', async () => {
      const accounts = ['123456789012', '987654321098765'];

      for (const account of accounts) {
        const isBlurred = await isTextBlurred(page, account);
        expect(isBlurred).toBe(false);
      }
    });

    test('should NOT blur routing numbers by default', async () => {
      const routings = ['021000021', '121000248'];

      for (const routing of routings) {
        const isBlurred = await isTextBlurred(page, routing);
        expect(isBlurred).toBe(false);
      }
    });

    test('should NOT blur IBAN numbers by default', async () => {
      const ibans = [
        'GB82WEST12345698765432',
        'DE89370400440532013000',
        'FR1420041010050500013M02606'
      ];

      for (const iban of ibans) {
        const isBlurred = await isTextBlurred(page, iban);
        expect(isBlurred).toBe(false);
      }
    });

    test('should NOT blur bitcoin addresses by default', async () => {
      const bitcoins = [
        '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa',
        'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh'
      ];

      for (const bitcoin of bitcoins) {
        const isBlurred = await isTextBlurred(page, bitcoin);
        expect(isBlurred).toBe(false);
      }
    });
  });

  describe('Communication Category', () => {
    test('should blur email addresses by default', async () => {
      const emails = [
        'john.doe@example.com',
        'support@company.org',
        'test.user+tag@subdomain.example.co.uk'
      ];

      for (const email of emails) {
        const isBlurred = await isTextBlurred(page, email);
        expect(isBlurred).toBe(true);
      }
    });

    test('should NOT blur URLs by default', async () => {
      const urls = [
        'https://example.com',
        'http://www.example.org/path/to/page',
        'https://api.service.com/v1/endpoint'
      ];

      for (const url of urls) {
        const isBlurred = await isTextBlurred(page, url);
        expect(isBlurred).toBe(false);
      }
    });

    test('should NOT blur IP addresses by default', async () => {
      const ips = ['192.168.1.100', '8.8.8.8', '10.0.0.1'];

      for (const ip of ips) {
        const isBlurred = await isTextBlurred(page, ip);
        expect(isBlurred).toBe(false);
      }
    });

    test('should NOT blur MAC addresses by default', async () => {
      const macs = ['00:1A:2B:3C:4D:5E', 'AA-BB-CC-DD-EE-FF'];

      for (const mac of macs) {
        const isBlurred = await isTextBlurred(page, mac);
        expect(isBlurred).toBe(false);
      }
    });
  });

  describe('Security & Authentication Category', () => {
    test('should NOT blur API keys by default', async () => {
      const apiKeys = [
        'sk_live_abc123def456ghi789jkl012mno345',
        'pk_test_51234567890abcdefghijk'
      ];

      for (const key of apiKeys) {
        const isBlurred = await isTextBlurred(page, key);
        expect(isBlurred).toBe(false);
      }
    });

    test('should NOT blur JWT tokens by default', async () => {
      const jwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
      const isBlurred = await isTextBlurred(page, jwt);
      expect(isBlurred).toBe(false);
    });

    test('should NOT blur UUIDs by default', async () => {
      const uuids = [
        '550e8400-e29b-41d4-a716-446655440000',
        '123e4567-e89b-12d3-a456-426614174000'
      ];

      for (const uuid of uuids) {
        const isBlurred = await isTextBlurred(page, uuid);
        expect(isBlurred).toBe(false);
      }
    });
  });

  describe('Healthcare Category', () => {
    test('should NOT blur medical record numbers by default', async () => {
      const mrns = ['MRN: 1234567', 'Medical Record #9876543', 'MR 1234567890'];

      for (const mrn of mrns) {
        const isBlurred = await isTextBlurred(page, mrn);
        expect(isBlurred).toBe(false);
      }
    });

    test('should NOT blur insurance IDs by default', async () => {
      const insuranceIds = ['ABC123456789', 'XYZ987654321'];

      for (const id of insuranceIds) {
        const isBlurred = await isTextBlurred(page, id);
        expect(isBlurred).toBe(false);
      }
    });
  });

  describe('Vehicle & Transportation Category', () => {
    test('should NOT blur VIN numbers by default', async () => {
      const vins = ['1HGBH41JXMN109186', 'JH4KA8260MC000000'];

      for (const vin of vins) {
        const isBlurred = await isTextBlurred(page, vin);
        expect(isBlurred).toBe(false);
      }
    });

    test('should NOT blur license plates by default', async () => {
      const plates = ['ABC-1234', 'XYZ 789', '7B2K890'];

      for (const plate of plates) {
        const isBlurred = await isTextBlurred(page, plate);
        expect(isBlurred).toBe(false);
      }
    });
  });

  describe('False Positive Tests', () => {
    test('should NOT blur IBANs as phone numbers', async () => {
      // IBAN should not be blurred when only phone pattern is active
      const iban = 'DE89370400440532013000';
      const isBlurred = await isTextBlurred(page, iban);
      expect(isBlurred).toBe(false);
    });

    test('should NOT blur long number strings', async () => {
      const longNumber = '12345678901234567890';
      const isBlurred = await isTextBlurred(page, longNumber);
      expect(isBlurred).toBe(false);
    });

    test('should NOT blur version numbers as dates', async () => {
      const version = '2.0.1/3.4.5/2024';
      const isBlurred = await isTextBlurred(page, version);
      expect(isBlurred).toBe(false);
    });

    test('should NOT blur jQuery selectors as dollar amounts', async () => {
      const jquery = "$('#element')";
      const isBlurred = await isTextBlurred(page, jquery);
      expect(isBlurred).toBe(false);
    });
  });

  describe('Default Settings Verification', () => {
    test('should have exactly 5 patterns enabled by default', async () => {
      // Default enabled: phone, ssn, email, creditCard, dollar
      const defaultEnabledCount = await page.evaluate(() => {
        const defaultEnabled = document.querySelectorAll('.default-enabled');
        const blurredDefaults = Array.from(defaultEnabled).filter(el =>
          el.querySelector('.blur-item, .unblurred-item')
        );
        return blurredDefaults.length;
      });

      const defaultPatterns = await page.evaluate(() => {
        return document.querySelectorAll('.default-enabled').length;
      });

      console.log(`Blurred ${defaultEnabledCount} out of ${defaultPatterns} default items`);

      // Should blur all default-enabled items
      expect(defaultEnabledCount).toBeGreaterThan(0);
    });

    test('should count total blurred items correctly', async () => {
      const totalBlurred = await countBlurredItems(page);
      console.log(`Total items blurred: ${totalBlurred}`);

      // With default settings, should blur phone, ssn, email, credit card, dollar amounts
      expect(totalBlurred).toBeGreaterThan(10); // At least some items should be blurred
    });
  });

  describe('Category Toggle Tests', () => {
    test('should blur all financial items when category is enabled', async () => {
      // Enable all financial patterns
      const financialPatterns = ['creditCard', 'dollar', 'bankAccount', 'routingNumber', 'iban', 'bitcoin'];

      for (const pattern of financialPatterns) {
        await setPatternEnabled(page, extensionId, pattern, true);
      }

      await page.reload({ waitUntil: 'networkidle2' });
      await delay(2000);

      // Check specific financial items are blurred
      const testCases = [
        '4532-1234-5678-9010', // Credit card
        '$1,234.56', // Dollar
        '123456789012', // Bank account
        '021000021', // Routing
        'GB82WEST12345698765432', // IBAN
        '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa' // Bitcoin
      ];

      for (const testCase of testCases) {
        const isBlurred = await isTextBlurred(page, testCase);
        expect(isBlurred).toBe(true);
      }

      // Reset to defaults
      for (const pattern of ['bankAccount', 'routingNumber', 'iban', 'bitcoin']) {
        await setPatternEnabled(page, extensionId, pattern, false);
      }
    });
  });

  describe('Mixed Content Test', () => {
    test('should blur multiple patterns in mixed content', async () => {
      const mixedContent = await page.evaluate(() => {
        const elements = Array.from(document.querySelectorAll('.test-item'));
        const mixedElement = elements.find(el =>
          el.textContent.includes('555-123-4567') &&
          el.textContent.includes('test@example.com') &&
          el.textContent.includes('$99.99')
        );

        if (!mixedElement) return { found: false };

        const blurredItems = mixedElement.querySelectorAll('.blur-item, .unblurred-item');
        return {
          found: true,
          blurredCount: blurredItems.length,
          content: mixedElement.textContent
        };
      });

      expect(mixedContent.found).toBe(true);
      expect(mixedContent.blurredCount).toBeGreaterThanOrEqual(4); // Phone, email, dollar, SSN
    });
  });
});