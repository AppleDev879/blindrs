/**
 * Tests for dynamic content loading at random intervals
 * Verifies that MutationObserver correctly blurs content regardless of load timing
 */

const puppeteer = require('puppeteer');
const path = require('path');

const EXTENSION_PATH = path.join(__dirname, '..');
const TEST_TIMEOUT = 60000;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let browser;
let page;
let extensionId;

describe('Dynamic Content Timing Tests', () => {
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

    // Listen to console logs from the page
    page.on('console', msg => {
      const text = msg.text();
      if (text.includes('[BLUR')) {
        console.log('PAGE:', text);
      }
    });

    // Navigate to test HTML file so content script gets injected
    const testPagePath = `file://${path.join(__dirname, 'test-dynamic-timing.html')}`;
    await page.goto(testPagePath, { waitUntil: 'domcontentloaded' });
    await delay(2000); // Wait for extension to initialize
  }, TEST_TIMEOUT);

  afterAll(async () => {
    if (page) await page.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  });

  test('should blur all dynamically loaded content at random intervals', async () => {
    console.log('Starting dynamic content injection...');

    // Trigger dynamic content addition
    const addTimes = await page.evaluate(() => window.addDynamicContent());
    console.log('Content added at intervals (ms):', addTimes);

    // Wait for all content to load plus time for MutationObserver to process
    // Max delay is ~500ms + 50ms throttle + buffer for processing
    await delay(2000);

    // Check each item for blur
    const results = await page.evaluate(() => {
      const items = [
        'phone1', 'phone2', 'dollar1', 'dollar2', 'ssn1',
        'email1', 'cc1', 'dollar3', 'dollar4', 'dollar5'
      ];

      const blurResults = {};
      items.forEach(id => {
        const element = document.getElementById(id);
        if (element) {
          const blurSpan = element.querySelector('.blur-item');
          blurResults[id] = {
            exists: !!element,
            hasBlur: !!blurSpan,
            text: element.textContent,
            html: element.innerHTML
          };
        } else {
          blurResults[id] = { exists: false };
        }
      });

      return blurResults;
    });

    console.log('Blur results:', JSON.stringify(results, null, 2));

    // Check total blur count on page
    const totalBlurs = await page.$$('.blur-item');
    console.log(`Total .blur-item elements on page: ${totalBlurs.length}`);

    // Verify all items were created
    Object.keys(results).forEach(id => {
      expect(results[id].exists).toBe(true);
    });

    // Count how many have blur spans
    const blurredItems = Object.entries(results).filter(([id, data]) => data.hasBlur);
    const unblurredItems = Object.entries(results).filter(([id, data]) => !data.hasBlur);

    console.log(`Blurred: ${blurredItems.length}/10`);
    console.log(`Unblurred: ${unblurredItems.length}/10`);

    if (unblurredItems.length > 0) {
      console.log('Unblurred items:', unblurredItems.map(([id]) => id));
    }

    // All items should be blurred (phone, dollar, ssn, email, cc are all default enabled)
    expect(blurredItems.length).toBe(10);

    // Verify specific blur for dollar amounts (the main issue from fidelity.com)
    ['dollar1', 'dollar2', 'dollar3', 'dollar4', 'dollar5'].forEach(id => {
      expect(results[id].hasBlur).toBe(true);
    });
  }, TEST_TIMEOUT);

  test('should blur content that loads in rapid succession', async () => {
    console.log('Testing rapid succession loading...');

    // Add more content with very short intervals (0-50ms)
    await page.evaluate(() => {
      const container = document.getElementById('container');
      container.innerHTML = ''; // Clear previous content
    });

    await delay(100);

    const rapidLoadTimes = await page.evaluate(() => {
      const container = document.getElementById('container');
      const rapidItems = [
        { id: 'rapid1', text: 'Amount: $1,111.11' },
        { id: 'rapid2', text: 'Fee: $22.22' },
        { id: 'rapid3', text: 'Total: $3,333.33' },
        { id: 'rapid4', text: 'Balance: $444.44' },
        { id: 'rapid5', text: 'Credit: $5,555.55' }
      ];

      return new Promise((resolve) => {
        let added = 0;
        const times = [];

        rapidItems.forEach((item, index) => {
          // Very short random delays (0-50ms) to simulate rapid DOM updates
          const delay = Math.floor(Math.random() * 50);
          times.push(delay);

          setTimeout(() => {
            const div = document.createElement('div');
            div.className = 'item';
            div.id = item.id;
            div.textContent = item.text;
            container.appendChild(div);

            added++;
            if (added === rapidItems.length) {
              resolve(times);
            }
          }, delay);
        });
      });
    });

    console.log('Rapid load times (ms):', rapidLoadTimes);

    // Wait for observer to process (50ms throttle + buffer)
    await delay(1000);

    // Check blurring
    const rapidResults = await page.evaluate(() => {
      const items = ['rapid1', 'rapid2', 'rapid3', 'rapid4', 'rapid5'];
      const results = {};

      items.forEach(id => {
        const element = document.getElementById(id);
        const blurSpan = element?.querySelector('.blur-item');
        results[id] = {
          exists: !!element,
          hasBlur: !!blurSpan,
          text: element?.textContent
        };
      });

      return results;
    });

    console.log('Rapid blur results:', JSON.stringify(rapidResults, null, 2));

    const rapidBlurred = Object.values(rapidResults).filter(r => r.hasBlur).length;
    console.log(`Rapid test - Blurred: ${rapidBlurred}/5`);

    // All rapid items should be blurred
    expect(rapidBlurred).toBe(5);
  }, TEST_TIMEOUT);

  test('should blur content added in waves', async () => {
    console.log('Testing wave-based loading...');

    // Clear container
    await page.evaluate(() => {
      document.getElementById('container').innerHTML = '';
    });

    await delay(100);

    // Add content in 3 distinct waves
    await page.evaluate(() => {
      const container = document.getElementById('container');

      // Wave 1: Immediate
      const wave1 = ['$100.00', '$200.00', '$300.00'];
      wave1.forEach((text, i) => {
        const div = document.createElement('div');
        div.className = 'item';
        div.id = `wave1-${i}`;
        div.textContent = `Wave 1: ${text}`;
        container.appendChild(div);
      });
    });

    await delay(100); // Wait 100ms

    await page.evaluate(() => {
      const container = document.getElementById('container');

      // Wave 2: After 100ms
      const wave2 = ['$400.00', '$500.00', '$600.00'];
      wave2.forEach((text, i) => {
        const div = document.createElement('div');
        div.className = 'item';
        div.id = `wave2-${i}`;
        div.textContent = `Wave 2: ${text}`;
        container.appendChild(div);
      });
    });

    await delay(200); // Wait another 200ms

    await page.evaluate(() => {
      const container = document.getElementById('container');

      // Wave 3: After another 200ms
      const wave3 = ['$700.00', '$800.00', '$900.00'];
      wave3.forEach((text, i) => {
        const div = document.createElement('div');
        div.className = 'item';
        div.id = `wave3-${i}`;
        div.textContent = `Wave 3: ${text}`;
        container.appendChild(div);
      });
    });

    await delay(300); // Wait for final processing

    // Check all waves
    const waveResults = await page.evaluate(() => {
      const results = { wave1: [], wave2: [], wave3: [] };

      [0, 1, 2].forEach(i => {
        ['wave1', 'wave2', 'wave3'].forEach(wave => {
          const element = document.getElementById(`${wave}-${i}`);
          const blurSpan = element?.querySelector('.blur-item');
          results[wave].push({
            id: `${wave}-${i}`,
            hasBlur: !!blurSpan,
            text: element?.textContent
          });
        });
      });

      return results;
    });

    console.log('Wave results:');
    ['wave1', 'wave2', 'wave3'].forEach(wave => {
      const blurred = waveResults[wave].filter(r => r.hasBlur).length;
      console.log(`  ${wave}: ${blurred}/3 blurred`);

      // All items in each wave should be blurred
      expect(blurred).toBe(3);
    });
  }, TEST_TIMEOUT);
});
