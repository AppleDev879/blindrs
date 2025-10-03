/**
 * Tests for custom regex pattern functionality
 * Verifies that users can create, enable/disable, and delete custom patterns
 * Tests that custom patterns correctly blur matching content
 */

const puppeteer = require('puppeteer');
const path = require('path');

const EXTENSION_PATH = path.join(__dirname, '..');
const TEST_TIMEOUT = 60000;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let browser;
let page;
let popupPage;
let extensionId;

describe('Custom Pattern Tests', () => {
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

    // Create initial page
    page = await browser.newPage();
    const testPagePath = `file://${path.join(__dirname, 'test-custom-patterns.html')}`;
    await page.goto(testPagePath, { waitUntil: 'domcontentloaded' });
    await delay(2000);
  }, TEST_TIMEOUT);

  afterAll(async () => {
    if (popupPage) await popupPage.close().catch(() => {});
    if (page) await page.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  });

  test('should add a custom pattern through popup UI', async () => {
    console.log('Testing custom pattern addition...');

    // Open popup
    const popupPath = `chrome-extension://${extensionId}/popup.html`;
    popupPage = await browser.newPage();
    await popupPage.goto(popupPath, { waitUntil: 'domcontentloaded' });
    await delay(1000);

    // Clear any existing custom patterns
    await popupPage.evaluate(() => {
      return new Promise((resolve) => {
        chrome.storage.sync.set({ customPatterns: [] }, resolve);
      });
    });
    await delay(500);

    // Expand custom patterns section
    await popupPage.evaluate(() => {
      const header = document.querySelector('.custom-patterns-header');
      header.click();
    });
    await delay(300);

    // Add a custom pattern for project IDs
    await popupPage.evaluate(() => {
      document.getElementById('customPatternName').value = 'Project IDs';
      document.getElementById('customPatternRegex').value = '\\bPROJ-\\d+';
      document.getElementById('addCustomBtn').click();
    });

    await delay(500);

    // Verify pattern was added to storage
    const patterns = await popupPage.evaluate(() => {
      return new Promise((resolve) => {
        chrome.storage.sync.get(['customPatterns'], (data) => {
          resolve(data.customPatterns);
        });
      });
    });

    console.log('Stored patterns:', patterns);

    expect(patterns).toBeDefined();
    expect(patterns.length).toBe(1);
    expect(patterns[0].name).toBe('Project IDs');
    expect(patterns[0].pattern).toBe('\\bPROJ-\\d+');
    expect(patterns[0].enabled).toBe(true);

    // Verify pattern appears in UI
    const patternList = await popupPage.evaluate(() => {
      const items = document.querySelectorAll('.custom-pattern-item');
      return Array.from(items).map(item => ({
        name: item.querySelector('.custom-pattern-name').textContent,
        pattern: item.querySelector('.custom-pattern-regex').textContent,
        enabled: item.querySelector('input[type="checkbox"]').checked
      }));
    });

    expect(patternList.length).toBe(1);
    expect(patternList[0].name).toBe('Project IDs');
    expect(patternList[0].pattern).toBe('\\bPROJ-\\d+');
    expect(patternList[0].enabled).toBe(true);
  }, TEST_TIMEOUT);

  test('should blur content matching custom pattern', async () => {
    console.log('Testing custom pattern blurring...');

    // Reload the test page to pick up the new pattern
    await page.reload({ waitUntil: 'domcontentloaded' });
    await delay(2000);

    // Check that project IDs are blurred
    const results = await page.evaluate(() => {
      const elements = ['proj1', 'proj2', 'proj3'];
      const blurResults = {};

      elements.forEach(id => {
        const element = document.getElementById(id);
        const blurSpans = element.querySelectorAll('.blur-item');
        blurResults[id] = {
          text: element.textContent,
          blurCount: blurSpans.length,
          blurredTexts: Array.from(blurSpans).map(span => span.dataset.originalText)
        };
      });

      return blurResults;
    });

    console.log('Blur results:', JSON.stringify(results, null, 2));

    // proj1 should have 2 blurred items (PROJ-123 and PROJ-456)
    expect(results.proj1.blurCount).toBe(2);
    expect(results.proj1.blurredTexts).toContain('PROJ-123');
    expect(results.proj1.blurredTexts).toContain('PROJ-456');

    // proj2 should have 2 blurred items
    expect(results.proj2.blurCount).toBe(2);
    expect(results.proj2.blurredTexts).toContain('PROJ-789');
    expect(results.proj2.blurredTexts).toContain('PROJ-1000');

    // proj3 should have 1 blurred item
    expect(results.proj3.blurCount).toBe(1);
    expect(results.proj3.blurredTexts).toContain('PROJ-999');
  }, TEST_TIMEOUT);

  test('should add multiple custom patterns', async () => {
    console.log('Testing multiple custom patterns...');

    // Add ticket number pattern
    await popupPage.bringToFront();
    await popupPage.evaluate(() => {
      document.getElementById('customPatternName').value = 'Ticket Numbers';
      document.getElementById('customPatternRegex').value = '#\\d{4,6}';
      document.getElementById('addCustomBtn').click();
    });

    await delay(500);

    // Add employee ID pattern
    await popupPage.evaluate(() => {
      document.getElementById('customPatternName').value = 'Employee IDs';
      document.getElementById('customPatternRegex').value = 'EMP-[A-Z]\\d+';
      document.getElementById('addCustomBtn').click();
    });

    await delay(500);

    // Verify all patterns are stored
    const patterns = await popupPage.evaluate(() => {
      return new Promise((resolve) => {
        chrome.storage.sync.get(['customPatterns'], (data) => {
          resolve(data.customPatterns);
        });
      });
    });

    console.log('All patterns:', patterns);

    expect(patterns.length).toBe(3);
    expect(patterns.find(p => p.name === 'Project IDs')).toBeDefined();
    expect(patterns.find(p => p.name === 'Ticket Numbers')).toBeDefined();
    expect(patterns.find(p => p.name === 'Employee IDs')).toBeDefined();
  }, TEST_TIMEOUT);

  test('should blur content matching all custom patterns', async () => {
    console.log('Testing multiple pattern blurring...');

    // Reload page to apply all patterns
    await page.bringToFront();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await delay(2000);

    // Check mixed content with multiple pattern types
    const mixedResults = await page.evaluate(() => {
      const element = document.getElementById('mixed1');
      const blurSpans = element.querySelectorAll('.blur-item');
      return {
        text: element.textContent,
        blurCount: blurSpans.length,
        blurredTexts: Array.from(blurSpans).map(span => span.dataset.originalText)
      };
    });

    console.log('Mixed content results:', mixedResults);

    // Should have 3 blurs: PROJ-111, #2222, EMP-C3333
    expect(mixedResults.blurCount).toBe(3);
    expect(mixedResults.blurredTexts).toContain('PROJ-111');
    expect(mixedResults.blurredTexts).toContain('#2222');
    expect(mixedResults.blurredTexts).toContain('EMP-C3333');
  }, TEST_TIMEOUT);

  test('should disable custom pattern when toggled off', async () => {
    console.log('Testing pattern disable...');

    // Disable "Ticket Numbers" pattern
    await popupPage.bringToFront();
    await popupPage.evaluate(() => {
      const items = document.querySelectorAll('.custom-pattern-item');
      const ticketItem = Array.from(items).find(item =>
        item.querySelector('.custom-pattern-name').textContent === 'Ticket Numbers'
      );
      const checkbox = ticketItem.querySelector('input[type="checkbox"]');
      checkbox.click();
    });

    await delay(500);

    // Reload page and verify ticket numbers are NOT blurred
    await page.bringToFront();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await delay(2000);

    const results = await page.evaluate(() => {
      const ticket1 = document.getElementById('ticket1');
      const mixed1 = document.getElementById('mixed1');

      return {
        ticket1: {
          blurCount: ticket1.querySelectorAll('.blur-item').length,
          blurredTexts: Array.from(ticket1.querySelectorAll('.blur-item')).map(s => s.dataset.originalText)
        },
        mixed1: {
          blurCount: mixed1.querySelectorAll('.blur-item').length,
          blurredTexts: Array.from(mixed1.querySelectorAll('.blur-item')).map(s => s.dataset.originalText)
        }
      };
    });

    console.log('After disabling tickets:', results);

    // ticket1 should have 0 blurs (both are ticket numbers)
    expect(results.ticket1.blurCount).toBe(0);

    // mixed1 should have 2 blurs (PROJ-111 and EMP-C3333, but NOT #2222)
    expect(results.mixed1.blurCount).toBe(2);
    expect(results.mixed1.blurredTexts).not.toContain('#2222');
  }, TEST_TIMEOUT);

  test('should re-enable custom pattern when toggled on', async () => {
    console.log('Testing pattern re-enable...');

    // Re-enable "Ticket Numbers" pattern
    await popupPage.bringToFront();
    await popupPage.evaluate(() => {
      const items = document.querySelectorAll('.custom-pattern-item');
      const ticketItem = Array.from(items).find(item =>
        item.querySelector('.custom-pattern-name').textContent === 'Ticket Numbers'
      );
      const checkbox = ticketItem.querySelector('input[type="checkbox"]');
      checkbox.click();
    });

    await delay(500);

    // Reload page and verify ticket numbers ARE blurred again
    await page.bringToFront();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await delay(2000);

    const ticket1 = await page.evaluate(() => {
      const element = document.getElementById('ticket1');
      return {
        blurCount: element.querySelectorAll('.blur-item').length,
        blurredTexts: Array.from(element.querySelectorAll('.blur-item')).map(s => s.dataset.originalText)
      };
    });

    console.log('After re-enabling tickets:', ticket1);

    // Should have 2 blurs again (#1234 and #5678)
    expect(ticket1.blurCount).toBe(2);
    expect(ticket1.blurredTexts).toContain('#1234');
    expect(ticket1.blurredTexts).toContain('#5678');
  }, TEST_TIMEOUT);

  test('should delete custom pattern', async () => {
    console.log('Testing pattern deletion...');

    // Delete "Employee IDs" pattern
    await popupPage.bringToFront();
    await popupPage.evaluate(() => {
      const items = document.querySelectorAll('.custom-pattern-item');
      const empItem = Array.from(items).find(item =>
        item.querySelector('.custom-pattern-name').textContent === 'Employee IDs'
      );
      const deleteBtn = empItem.querySelector('.delete-btn');
      deleteBtn.click();
    });

    await delay(500);

    // Verify pattern is removed from storage
    const patterns = await popupPage.evaluate(() => {
      return new Promise((resolve) => {
        chrome.storage.sync.get(['customPatterns'], (data) => {
          resolve(data.customPatterns);
        });
      });
    });

    console.log('Patterns after deletion:', patterns);

    expect(patterns.length).toBe(2);
    expect(patterns.find(p => p.name === 'Employee IDs')).toBeUndefined();

    // Reload page and verify employee IDs are NOT blurred
    await page.bringToFront();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await delay(2000);

    const emp1 = await page.evaluate(() => {
      const element = document.getElementById('emp1');
      return {
        blurCount: element.querySelectorAll('.blur-item').length,
        blurredTexts: Array.from(element.querySelectorAll('.blur-item')).map(s => s.dataset.originalText)
      };
    });

    console.log('Employee section after deletion:', emp1);

    // Should have 0 blurs (employee IDs are gone)
    expect(emp1.blurCount).toBe(0);
  }, TEST_TIMEOUT);

  test('should reject dangerous regex patterns', async () => {
    console.log('Testing dangerous pattern rejection...');

    await popupPage.bringToFront();

    // Test nested quantifiers
    const nestedResult = await popupPage.evaluate(() => {
      document.getElementById('customPatternName').value = 'Bad Pattern 1';
      document.getElementById('customPatternRegex').value = '(a+)+';
      document.getElementById('addCustomBtn').click();

      const validation = document.getElementById('validationMessage');
      return {
        message: validation.textContent,
        isError: validation.classList.contains('error')
      };
    });

    console.log('Nested quantifiers result:', nestedResult);
    expect(nestedResult.isError).toBe(true);
    expect(nestedResult.message).toContain('dangerous');

    await delay(500);

    // Test lookaheads
    const lookaheadResult = await popupPage.evaluate(() => {
      document.getElementById('customPatternName').value = 'Bad Pattern 2';
      document.getElementById('customPatternRegex').value = 'test(?=abc)';
      document.getElementById('addCustomBtn').click();

      const validation = document.getElementById('validationMessage');
      return {
        message: validation.textContent,
        isError: validation.classList.contains('error')
      };
    });

    console.log('Lookahead result:', lookaheadResult);
    expect(lookaheadResult.isError).toBe(true);

    await delay(500);

    // Test large quantifiers
    const largeQuantResult = await popupPage.evaluate(() => {
      document.getElementById('customPatternName').value = 'Bad Pattern 3';
      document.getElementById('customPatternRegex').value = 'a{10000}';
      document.getElementById('addCustomBtn').click();

      const validation = document.getElementById('validationMessage');
      return {
        message: validation.textContent,
        isError: validation.classList.contains('error')
      };
    });

    console.log('Large quantifier result:', largeQuantResult);
    expect(largeQuantResult.isError).toBe(true);

    // Verify no dangerous patterns were added
    const patterns = await popupPage.evaluate(() => {
      return new Promise((resolve) => {
        chrome.storage.sync.get(['customPatterns'], (data) => {
          resolve(data.customPatterns);
        });
      });
    });

    // Should still have only 2 patterns from previous tests
    expect(patterns.length).toBe(2);
  }, TEST_TIMEOUT);

  test('should reject invalid regex syntax', async () => {
    console.log('Testing invalid regex rejection...');

    await popupPage.bringToFront();

    const invalidResult = await popupPage.evaluate(() => {
      document.getElementById('customPatternName').value = 'Invalid Pattern';
      document.getElementById('customPatternRegex').value = '[unclosed';
      document.getElementById('addCustomBtn').click();

      const validation = document.getElementById('validationMessage');
      return {
        message: validation.textContent,
        isError: validation.classList.contains('error')
      };
    });

    console.log('Invalid syntax result:', invalidResult);
    expect(invalidResult.isError).toBe(true);
    expect(invalidResult.message).toContain('Invalid');
  }, TEST_TIMEOUT);

  test('should validate required fields', async () => {
    console.log('Testing field validation...');

    await popupPage.bringToFront();

    // Test empty name
    const emptyNameResult = await popupPage.evaluate(() => {
      document.getElementById('customPatternName').value = '';
      document.getElementById('customPatternRegex').value = '\\d+';
      document.getElementById('addCustomBtn').click();

      const validation = document.getElementById('validationMessage');
      return {
        message: validation.textContent,
        isError: validation.classList.contains('error')
      };
    });

    expect(emptyNameResult.isError).toBe(true);
    expect(emptyNameResult.message).toContain('name');

    await delay(500);

    // Test empty pattern
    const emptyPatternResult = await popupPage.evaluate(() => {
      document.getElementById('customPatternName').value = 'Test';
      document.getElementById('customPatternRegex').value = '';
      document.getElementById('addCustomBtn').click();

      const validation = document.getElementById('validationMessage');
      return {
        message: validation.textContent,
        isError: validation.classList.contains('error')
      };
    });

    expect(emptyPatternResult.isError).toBe(true);
    expect(emptyPatternResult.message).toContain('pattern');
  }, TEST_TIMEOUT);

  test('should work with dynamically added content', async () => {
    console.log('Testing dynamic content...');

    await page.bringToFront();

    // Add dynamic content
    await page.evaluate(() => {
      const container = document.getElementById('dynamic-container');
      const div = document.createElement('div');
      div.id = 'dynamic1';
      div.textContent = 'Dynamic: PROJ-9999 and #7777';
      container.appendChild(div);
    });

    await delay(1000);

    // Check that dynamic content is blurred
    const dynamicResults = await page.evaluate(() => {
      const element = document.getElementById('dynamic1');
      const blurSpans = element.querySelectorAll('.blur-item');
      return {
        blurCount: blurSpans.length,
        blurredTexts: Array.from(blurSpans).map(s => s.dataset.originalText)
      };
    });

    console.log('Dynamic content results:', dynamicResults);

    // Should have at least 2 blurs (PROJ-9999 and #7777)
    // May have more if there's pattern overlap
    expect(dynamicResults.blurCount).toBeGreaterThanOrEqual(2);
    expect(dynamicResults.blurredTexts).toContain('PROJ-9999');
    expect(dynamicResults.blurredTexts).toContain('#7777');
  }, TEST_TIMEOUT);

  test('should persist patterns across page navigation', async () => {
    console.log('Testing persistence across navigation...');

    // Navigate to different page
    const testPagePath = `file://${path.join(__dirname, 'test-basic.html')}`;
    await page.goto(testPagePath, { waitUntil: 'domcontentloaded' });
    await delay(2000);

    // Navigate back
    const customPagePath = `file://${path.join(__dirname, 'test-custom-patterns.html')}`;
    await page.goto(customPagePath, { waitUntil: 'domcontentloaded' });
    await delay(2000);

    // Verify patterns still work
    const proj1 = await page.evaluate(() => {
      const element = document.getElementById('proj1');
      return element.querySelectorAll('.blur-item').length;
    });

    expect(proj1).toBe(2); // PROJ-123 and PROJ-456

    // Verify patterns still in storage
    const patterns = await popupPage.evaluate(() => {
      return new Promise((resolve) => {
        chrome.storage.sync.get(['customPatterns'], (data) => {
          resolve(data.customPatterns);
        });
      });
    });

    expect(patterns.length).toBe(2);
  }, TEST_TIMEOUT);
});
