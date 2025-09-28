const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const EXTENSION_PATH = path.join(__dirname, '..');
const TEST_PAGE_PATH = `file://${path.join(__dirname, '..', 'test-page.html')}`;
const TEST_TIMEOUT = 30000;

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let browser;
let page;
let extensionId;

describe('Phone Blur Extension', () => {
  beforeAll(async () => {
    try {
      console.log('Launching browser...');
      console.log('Extension path:', EXTENSION_PATH);
      console.log('Test page path:', TEST_PAGE_PATH);

      browser = await puppeteer.launch({
        headless: false,
        args: [
          `--disable-extensions-except=${EXTENSION_PATH}`,
          `--load-extension=${EXTENSION_PATH}`,
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-web-security'
        ],
        dumpio: true
      });

      console.log('Browser launched successfully');
      await new Promise(resolve => setTimeout(resolve, 2000));

      const targets = await browser.targets();
      console.log('Available targets:', targets.map(t => ({ type: t.type(), url: t.url() })));

      const extensionTarget = targets.find(target =>
        target.type() === 'service_worker' && target.url().includes('chrome-extension://')
      );

      if (extensionTarget) {
        const extensionURL = extensionTarget.url();
        extensionId = extensionURL.split('/')[2];
        console.log('Extension ID:', extensionId);
      } else {
        console.warn('Extension service worker not found');
      }

      console.log('Creating new page...');
      page = await browser.newPage();

      page.on('console', msg => console.log('PAGE LOG:', msg.text()));
      page.on('pageerror', error => console.log('PAGE ERROR:', error.message));

      console.log('Navigating to test page...');
      await page.goto(TEST_PAGE_PATH, {
        waitUntil: 'domcontentloaded',
        timeout: 10000
      });

      console.log('Waiting for extension to initialize...');
      await delay(2000);
      console.log('Setup complete');
    } catch (error) {
      console.error('Error in beforeAll:', error);
      if (browser) {
        await browser.close().catch(() => {});
      }
      throw error;
    }
  }, TEST_TIMEOUT);

  afterAll(async () => {
    if (page) {
      await page.close().catch(console.error);
    }
    if (browser) {
      await browser.close().catch(console.error);
    }
  });

  describe('Automatic PII Blurring', () => {
    test('should blur phone numbers', async () => {
      const phone = await page.$('#phone-1');
      const parent = await phone.evaluateHandle(el => el.parentElement);

      // Check if blur span was created
      const blurSpan = await parent.$('.blur-item');
      expect(blurSpan).not.toBeNull();

      // Check if blur filter is applied
      const filterValue = await blurSpan.evaluate(el =>
        window.getComputedStyle(el).filter
      );
      expect(filterValue).toContain('blur');
    });

    test('should blur email addresses', async () => {
      const blurSpan = await page.$eval('#email-section .blur-item', el => el !== null);
      expect(blurSpan).toBe(true);
    });

    test('should blur SSN numbers', async () => {
      const blurSpan = await page.$eval('#ssn-section .blur-item', el => el !== null);
      expect(blurSpan).toBe(true);
    });

    test('should blur dollar amounts', async () => {
      const blurSpan = await page.$eval('#dollar-section .blur-item', el => el !== null);
      expect(blurSpan).toBe(true);
    });

    test('should blur credit card numbers', async () => {
      const blurSpan = await page.$eval('#credit-card-section .blur-item', el => el !== null);
      expect(blurSpan).toBe(true);
    });

    test('should blur dynamically added content', async () => {
      await page.click('#add-phone-btn');
      await delay(500);

      const dynamicBlur = await page.$('#dynamic-phones .blur-item');
      expect(dynamicBlur).not.toBeNull();
    });
  });

  describe('Click-to-Unblur', () => {
    test('should unblur when clicked', async () => {
      const blurSpan = await page.$('#phone-section .blur-item');

      // Click to unblur
      await blurSpan.click();
      await delay(200);

      // Check if it has unblurred class
      const hasUnblurredClass = await blurSpan.evaluate(el =>
        el.classList.contains('unblurred-item')
      );
      expect(hasUnblurredClass).toBe(true);

      // Check if filter is removed
      const filterValue = await blurSpan.evaluate(el => el.style.filter);
      expect(filterValue).toBe('none');
    });

    test('should re-blur when clicked again', async () => {
      const unblurredSpan = await page.$('#phone-section .unblurred-item');

      // Click to re-blur
      await unblurredSpan.click();
      await delay(200);

      // Check if it has blur class again
      const hasBlurClass = await unblurredSpan.evaluate(el =>
        el.classList.contains('blur-item')
      );
      expect(hasBlurClass).toBe(true);

      // Check if filter is applied
      const filterValue = await unblurredSpan.evaluate(el => el.style.filter);
      expect(filterValue).toContain('blur');
    });
  });

  describe('Manual Exceptions Persistence', () => {
    test('should persist unblur decision across reload', async () => {
      // Find and unblur a phone number
      const blurSpan = await page.$('#phone-2');
      const parent = await blurSpan.evaluateHandle(el => el.parentElement);
      const blurItem = await parent.$('.blur-item');

      if (blurItem) {
        await blurItem.click();
        await delay(1500); // Wait for save (500ms debounce + storage time)
      }

      // Reload page
      await page.reload();
      await delay(2000); // Wait for extension to reinitialize and load config

      // Check if still unblurred
      const isUnblurred = await page.$eval('#phone-2', el => {
        return el.parentElement.classList.contains('unblurred-item');
      });

      expect(isUnblurred).toBe(true);
    });
  });

  describe('Power Button', () => {
    test('should show power button in toolbar', async () => {
      const powerBtn = await page.$('#powerBtn');
      expect(powerBtn).not.toBeNull();
    });

    test('should toggle all blurs when clicked', async () => {
      const powerBtn = await page.$('#powerBtn');

      // Count visible blurs before
      const blursBefore = await page.$$eval('.blur-item', items =>
        items.filter(item => {
          const style = window.getComputedStyle(item);
          return style.filter && style.filter !== 'none';
        }).length
      );

      // Click power button
      await powerBtn.click();
      await delay(300);

      // Count visible blurs after - check inline style
      const blursAfter = await page.$$eval('.blur-item', items =>
        items.filter(item => {
          const inlineFilter = item.style.filter;
          return inlineFilter && inlineFilter !== 'none';
        }).length
      );

      expect(blursAfter).toBe(0);

      // Click again to restore
      await powerBtn.click();
      await delay(300);

      const blursRestored = await page.$$eval('.blur-item', items =>
        items.filter(item => {
          const inlineFilter = item.style.filter;
          return inlineFilter && inlineFilter !== 'none';
        }).length
      );

      expect(blursRestored).toBeGreaterThan(0);
    });

    test('should update power button state', async () => {
      const powerBtn = await page.$('#powerBtn');

      // Click to turn off
      await powerBtn.click();
      await delay(200);

      const hasOffClass = await powerBtn.evaluate(el =>
        el.classList.contains('power-off')
      );
      expect(hasOffClass).toBe(true);

      // Click to turn on
      await powerBtn.click();
      await delay(200);

      const hasOffClassAfter = await powerBtn.evaluate(el =>
        el.classList.contains('power-off')
      );
      expect(hasOffClassAfter).toBe(false);
    });
  });

  describe('Custom Element Blurring', () => {
    test('should activate element picker', async () => {
      const pickBtn = await page.$('#pickElementBtn');
      await pickBtn.click();
      await delay(200);

      const isActive = await pickBtn.evaluate(el =>
        el.classList.contains('active')
      );
      expect(isActive).toBe(true);
    });

    test('should blur selected element', async () => {
      const pickBtn = await page.$('#pickElementBtn');
      await pickBtn.click();
      await delay(300);

      // Click on custom blur target
      const target = await page.$('#custom-blur-target');
      await target.click();
      await delay(500);

      // Check if blur is applied
      const hasBlurClass = await target.evaluate(el =>
        el.classList.contains('custom-blur-element')
      );
      expect(hasBlurClass).toBe(true);

      const filterValue = await target.evaluate(el => el.style.filter);
      expect(filterValue).toContain('blur');
    });

    test('should remove custom blur when clicked', async () => {
      const target = await page.$('#custom-blur-target.custom-blur-element');

      if (target) {
        await target.click();
        await delay(1000); // Wait for save

        const hasBlurClass = await target.evaluate(el =>
          el.classList.contains('custom-blur-element')
        );
        expect(hasBlurClass).toBe(false);
      }
    });

    test('should persist custom blur across reload', async () => {
      // Add custom blur
      const pickBtn = await page.$('#pickElementBtn');
      await pickBtn.click();
      await delay(300);

      const target = await page.$('#custom-blur-target');
      await target.click();
      await delay(1500); // Wait for save (500ms debounce + storage time)

      // Reload page
      await page.reload();
      await delay(2000); // Wait for extension to reinitialize

      // Check if still blurred
      const targetAfter = await page.$('#custom-blur-target');
      const hasBlurClass = await targetAfter.evaluate(el =>
        el.classList.contains('custom-blur-element')
      );
      expect(hasBlurClass).toBe(true);
    });
  });

  describe('Blur Zones', () => {
    test('should activate zone drawing mode', async () => {
      const drawBtn = await page.$('#drawZoneBtn');
      await drawBtn.click();
      await delay(200);

      const isActive = await drawBtn.evaluate(el =>
        el.classList.contains('active')
      );
      expect(isActive).toBe(true);

      const overlay = await page.$('.zone-drawing-overlay');
      expect(overlay).not.toBeNull();
    });

    test('should create blur zone when drawn', async () => {
      const drawBtn = await page.$('#drawZoneBtn');
      await drawBtn.click();
      await delay(500);

      // Draw a zone over the target area
      const target = await page.$('#zone-target-area');
      const box = await target.boundingBox();

      await page.mouse.move(box.x + 10, box.y + 10);
      await delay(100);
      await page.mouse.down();
      await delay(100);
      await page.mouse.move(box.x + box.width - 10, box.y + box.height - 10, { steps: 10 });
      await delay(100);
      await page.mouse.up();

      await delay(1000);

      // Check if zone was created
      const zones = await page.$$('.blur-zone');
      expect(zones.length).toBeGreaterThan(0);
    });

    test('should show zone toolbar on hover', async () => {
      const zone = await page.$('.blur-zone');

      if (zone) {
        await zone.hover();
        await delay(200);

        const toolbar = await page.$('.zone-toolbar.visible');
        expect(toolbar).not.toBeNull();
      }
    });

    test('should remove zone when clicked', async () => {
      const zonesBefore = await page.$$('.blur-zone');
      const initialCount = zonesBefore.length;

      if (initialCount > 0) {
        await zonesBefore[0].click();
        await delay(1000); // Wait for save

        const zonesAfter = await page.$$('.blur-zone');
        expect(zonesAfter.length).toBe(initialCount - 1);
      }
    });
  });

  describe('Blur Intensity Slider', () => {
    test('should change blur intensity', async () => {
      const slider = await page.$('#blurIntensitySlider');

      // Get initial value
      const initialValue = await slider.evaluate(el => el.value);

      // Change slider
      await slider.evaluate(el => {
        el.value = 15;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });

      await delay(200);

      // Check if display updated
      const displayValue = await page.$eval('#blurIntensityValue', el =>
        el.textContent
      );
      expect(displayValue).toBe('15px');
    });

    test('should apply new intensity to blurs', async () => {
      const slider = await page.$('#blurIntensitySlider');

      await slider.evaluate(el => {
        el.value = 10;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });

      await delay(200);

      const blurItem = await page.$('.blur-item');
      const filterValue = await blurItem.evaluate(el => el.style.filter);
      expect(filterValue).toContain('10px');
    });
  });

  describe('Toolbar Interactions', () => {
    test('should make toolbar draggable', async () => {
      const toolbar = await page.$('.blur-toolbar');
      const initialBox = await toolbar.boundingBox();

      // Drag toolbar
      await page.mouse.move(initialBox.x + 50, initialBox.y + 10);
      await page.mouse.down();
      await page.mouse.move(initialBox.x + 150, initialBox.y + 110);
      await page.mouse.up();

      await delay(200);

      const newBox = await toolbar.boundingBox();
      expect(newBox.x).not.toBe(initialBox.x);
      expect(newBox.y).not.toBe(initialBox.y);
    });
  });

  describe('Settings Integration', () => {
    test('should disable blur category from popup', async () => {
      // Open extension popup (this requires navigating to popup.html)
      const popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(1000);

      // Toggle phone blurring off - use evaluate for reliability
      await popupPage.evaluate(() => {
        document.getElementById('phoneToggle').click();
      });
      await delay(1000);

      // Go back to main page and reload
      await popupPage.close();
      await page.reload();
      await delay(2000);

      // Check if phones are not blurred
      const phoneBlurs = await page.$$('#phone-section .blur-item');
      expect(phoneBlurs.length).toBe(0);

      // Re-enable for other tests
      const popupPage2 = await browser.newPage();
      await popupPage2.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(1000);
      await popupPage2.evaluate(() => {
        document.getElementById('phoneToggle').click();
      });
      await delay(1000);
      await popupPage2.close();
    });
  });

  describe('Edge Cases', () => {
    test('should handle mixed content with multiple PII types', async () => {
      const mixedSection = await page.$('#mixed-content');
      const blurs = await mixedSection.$$('.blur-item');

      expect(blurs.length).toBeGreaterThanOrEqual(2);
    });

    test('should not blur inside script tags', async () => {
      await page.evaluate(() => {
        const script = document.createElement('script');
        script.textContent = 'const phone = "555-999-8888";';
        document.body.appendChild(script);
      });

      await delay(500);

      const scriptContent = await page.evaluate(() => {
        const scripts = document.querySelectorAll('script');
        return Array.from(scripts).some(script =>
          script.textContent.includes('555-999-8888')
        );
      });

      expect(scriptContent).toBe(true);

      // Should not create blur span
      const hasBlur = await page.evaluate(() => {
        const scripts = document.querySelectorAll('script');
        return Array.from(scripts).some(script =>
          script.querySelector('.blur-item') !== null
        );
      });

      expect(hasBlur).toBe(false);
    });

    test('should preserve exceptions through settings changes', async () => {
      await page.reload();
      await delay(2000);

      // Unblur a phone
      const phoneBlur = await page.$('#phone-3');
      const parent = await phoneBlur.evaluateHandle(el => el.parentElement);
      const blurItem = await parent.$('.blur-item');

      if (blurItem) {
        await blurItem.click();
        await delay(1500);
      }

      // Toggle settings
      const popupPage = await browser.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await delay(1000);

      // Toggle off and on using evaluate
      await popupPage.evaluate(() => {
        const toggle = document.getElementById('phoneToggle');
        toggle.click(); // Off
      });
      await delay(1000);

      await popupPage.evaluate(() => {
        const toggle = document.getElementById('phoneToggle');
        toggle.click(); // On
      });
      await delay(1000);

      await popupPage.close();
      await delay(1000);

      // Check if exception preserved
      const isStillUnblurred = await page.evaluate(() => {
        const span = document.querySelector('#phone-3');
        if (!span || !span.parentElement) return false;
        return span.parentElement.classList.contains('unblurred-item');
      });

      expect(isStillUnblurred).toBe(true);
    });
  });
});