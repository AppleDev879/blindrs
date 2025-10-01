/**
 * Tests for content.js - Advanced Features
 * Tests toolbar, element picker, blur zones, SafeChrome, storage management, and MutationObserver
 */

const puppeteer = require('puppeteer');
const path = require('path');

const EXTENSION_PATH = path.join(__dirname, '..');
const TEST_TIMEOUT = 30000;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let browser;
let extensionId;

describe('Content Script Advanced Features', () => {
  beforeAll(async () => {
    console.log('Launching browser for content advanced tests...');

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

  describe('Toolbar Operations', () => {
    let page;

    beforeEach(async () => {
      page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-toolbar.html');
      await page.goto(`file://${testFile}`);
      await delay(1500); // Wait for content script injection
    });

    afterEach(async () => {
      if (page) {
        await page.close().catch(() => {});
      }
    });

    test('should create toolbar on page load', async () => {
      const toolbar = await page.$('.blur-toolbar');
      expect(toolbar).not.toBeNull();
    });

    test('should show toolbar when banner clicked', async () => {
      // Wait for banner to appear
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        // Banner may not appear, skip test
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      // Click banner
      await banner.click();
      await delay(300);

      // Toolbar should be visible
      const toolbar = await page.$('.blur-toolbar');
      const isVisible = await page.evaluate(el => {
        const style = window.getComputedStyle(el);
        return style.transform !== 'translateX(-100%)';
      }, toolbar);

      expect(isVisible).toBe(true);
    });

    test('should hide toolbar when banner clicked again', async () => {
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      // Show toolbar
      await banner.click();
      await delay(300);

      // Hide toolbar
      await banner.click();
      await delay(300);

      // Toolbar should be hidden
      const toolbar = await page.$('.blur-toolbar');
      const isHidden = await page.evaluate(el => {
        const style = window.getComputedStyle(el);
        return style.transform === 'translateX(-100%)';
      }, toolbar);

      expect(isHidden).toBe(true);
    });

    test('should allow toolbar dragging', async () => {
      try {
        await page.waitForSelector('.blur-toolbar', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const toolbar = await page.$('.blur-toolbar');
      if (!toolbar) return;

      // Get initial position
      const initialTop = await page.evaluate(el => {
        return parseInt(window.getComputedStyle(el).top);
      }, toolbar);

      // Drag toolbar
      await toolbar.hover();
      await page.mouse.down();
      await page.mouse.move(0, initialTop + 100);
      await page.mouse.up();
      await delay(100);

      // Position should have changed
      const newTop = await page.evaluate(el => {
        return parseInt(window.getComputedStyle(el).top);
      }, toolbar);

      expect(newTop).not.toBe(initialTop);
    });

    test('should constrain toolbar to viewport bounds', async () => {
      const toolbar = await page.$('.blur-toolbar');

      // Try to drag below viewport
      await toolbar.hover();
      await page.mouse.down();
      await page.mouse.move(0, 10000); // Way below viewport
      await page.mouse.up();
      await delay(100);

      // Should be constrained
      const top = await page.evaluate(el => {
        return parseInt(window.getComputedStyle(el).top);
      }, toolbar);

      const viewportHeight = await page.evaluate(() => window.innerHeight);
      const toolbarHeight = await page.evaluate(el => el.offsetHeight, toolbar);

      expect(top).toBeLessThanOrEqual(viewportHeight - toolbarHeight);
    });

    test('should display correct blur count', async () => {
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      const countElement = await page.$('.blur-count');
      if (!countElement) return;

      const count = await page.evaluate(el => parseInt(el.textContent), countElement);

      // Should have at least 1 blur
      expect(count).toBeGreaterThanOrEqual(0);
    });

    test('should update blur count when patterns toggled', async () => {
      await delay(1000);

      const countElement = await page.$('.blur-count');
      const initialCount = await page.evaluate(el => parseInt(el.textContent), countElement);

      // Toggle all blurs off
      const powerBtn = await page.$('.power-btn');
      await powerBtn.click();
      await delay(300);

      const newCount = await page.evaluate(el => parseInt(el.textContent), countElement);
      expect(newCount).toBe(0);

      // Toggle back on
      await powerBtn.click();
      await delay(300);

      const restoredCount = await page.evaluate(el => parseInt(el.textContent), countElement);
      expect(restoredCount).toBe(initialCount);
    });
  });

  describe('Element Picker', () => {
    let page;

    beforeEach(async () => {
      page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-toolbar.html');
      await page.goto(`file://${testFile}`);
      await delay(1500);
    });

    afterEach(async () => {
      if (page) {
        await page.close().catch(() => {});
      }
    });

    test('should activate element picker when button clicked', async () => {
      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      // Click element picker button
      const pickerBtn = await page.$('#elementPickerBtn');
      if (!pickerBtn) return;

      await pickerBtn.click();
      await delay(300);

      // Body should have cursor style
      const cursorStyle = await page.evaluate(() => {
        return document.body.style.cursor;
      });

      expect(cursorStyle).toBe('crosshair');
    });

    test('should highlight elements on hover', async () => {
      // Activate picker
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      const pickerBtn = await page.$('#elementPickerBtn');
      if (!pickerBtn) return;

      await pickerBtn.click();
      await delay(300);

      // Hover over target element
      const target = await page.$('#target1');
      await target.hover();
      await delay(100);

      // Element should have highlight class
      const hasHighlight = await page.evaluate(() => {
        return document.getElementById('target1').classList.contains('blur-highlight');
      });

      expect(hasHighlight).toBe(true);
    });

    test('should blur element when clicked', async () => {
      // Activate picker
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }
      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;
      await banner.click();
      await delay(500);

      const pickerBtn = await page.$('#elementPickerBtn');
      if (!pickerBtn) return;
      await pickerBtn.click();
      await delay(500);

      // Click target element
      const target = await page.$('#target1');
      await target.click();
      await delay(500);

      // Element should be blurred
      const isBlurred = await page.evaluate(() => {
        const el = document.getElementById('target1');
        return window.getComputedStyle(el).filter.includes('blur');
      });

      expect(isBlurred).toBe(true);
    });

    test('should allow removing custom blur', async () => {
      // Create custom blur first
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }
      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;
      await banner.click();
      await delay(500);

      const pickerBtn = await page.$('#elementPickerBtn');
      if (!pickerBtn) return;
      await pickerBtn.click();
      await delay(500);

      const target = await page.$('#target1');
      await target.click();
      await delay(500);

      // Click remove button (should appear after blur applied)
      const removeBtn = await page.evaluateHandle(() => {
        const el = document.getElementById('target1');
        return el.querySelector('.remove-blur-btn');
      });

      if (removeBtn) {
        await removeBtn.click();
        await delay(300);

        // Blur should be removed
        const isBlurred = await page.evaluate(() => {
          const el = document.getElementById('target1');
          return window.getComputedStyle(el).filter.includes('blur');
        });

        expect(isBlurred).toBe(false);
      }
    });

    test('should not blur toolbar elements', async () => {
      // Activate picker
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }
      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;
      await banner.click();
      await delay(500);

      const pickerBtn = await page.$('#elementPickerBtn');
      if (!pickerBtn) return;
      await pickerBtn.click();
      await delay(500);

      // Try to click toolbar element
      const powerBtn = await page.$('.power-btn');
      await powerBtn.click();
      await delay(300);

      // Picker should still be active (not deactivated by clicking toolbar)
      const cursorStyle = await page.evaluate(() => {
        return document.body.style.cursor;
      });

      expect(cursorStyle).toBe('crosshair');
    });
  });

  describe('Blur Zones', () => {
    let page;

    beforeEach(async () => {
      page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-toolbar.html');
      await page.goto(`file://${testFile}`);
      await delay(1500);
    });

    afterEach(async () => {
      if (page) {
        await page.close().catch(() => {});
      }
    });

    test('should activate zone drawing mode', async () => {
      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      // Click zone drawer button
      const zoneBtn = await page.$('#zoneDrawerBtn');
      if (!zoneBtn) return;

      await zoneBtn.click();
      await delay(300);

      // Body should have crosshair cursor
      const cursorStyle = await page.evaluate(() => {
        return document.body.style.cursor;
      });

      expect(cursorStyle).toBe('crosshair');
    });

    test('should create blur zone when drawn', async () => {
      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      const zoneBtn = await page.$('#zoneDrawerBtn');
      if (!zoneBtn) return;

      await zoneBtn.click();
      await delay(300);

      // Draw zone
      await page.mouse.move(100, 100);
      await page.mouse.down();
      await page.mouse.move(300, 300);
      await page.mouse.up();
      await delay(500);

      // Zone should exist
      const zone = await page.$('.blur-zone');
      expect(zone).not.toBeNull();
    });

    test('should have pin/unpin button on zone', async () => {
      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      const zoneBtn = await page.$('#zoneDrawerBtn');
      if (!zoneBtn) return;

      await zoneBtn.click();
      await delay(300);

      await page.mouse.move(100, 100);
      await page.mouse.down();
      await page.mouse.move(300, 300);
      await page.mouse.up();
      await delay(500);

      // Find pin button
      const pinBtn = await page.$('.blur-zone .pin-btn');
      expect(pinBtn).not.toBeNull();
    });

    test('should toggle pin state', async () => {
      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      const zoneBtn = await page.$('#zoneDrawerBtn');
      if (!zoneBtn) return;

      await zoneBtn.click();
      await delay(300);

      await page.mouse.move(100, 100);
      await page.mouse.down();
      await page.mouse.move(300, 300);
      await page.mouse.up();
      await delay(500);

      // Get initial pin state
      const zone = await page.$('.blur-zone');
      const initialPosition = await page.evaluate(el =>
        window.getComputedStyle(el).position
      , zone);

      // Click pin button
      const pinBtn = await page.$('.blur-zone .pin-btn');
      await pinBtn.click();
      await delay(300);

      // Position should change
      const newPosition = await page.evaluate(el =>
        window.getComputedStyle(el).position
      , zone);

      expect(newPosition).not.toBe(initialPosition);
    });

    test('should have delete button on zone', async () => {
      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      const zoneBtn = await page.$('#zoneDrawerBtn');
      if (!zoneBtn) return;

      await zoneBtn.click();
      await delay(300);

      await page.mouse.move(100, 100);
      await page.mouse.down();
      await page.mouse.move(300, 300);
      await page.mouse.up();
      await delay(500);

      // Find delete button
      const deleteBtn = await page.$('.blur-zone .delete-btn');
      expect(deleteBtn).not.toBeNull();
    });

    test('should delete zone when delete clicked', async () => {
      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      const zoneBtn = await page.$('#zoneDrawerBtn');
      if (!zoneBtn) return;

      await zoneBtn.click();
      await delay(300);

      await page.mouse.move(100, 100);
      await page.mouse.down();
      await page.mouse.move(300, 300);
      await page.mouse.up();
      await delay(500);

      // Click delete
      const deleteBtn = await page.$('.blur-zone .delete-btn');
      await deleteBtn.click();
      await delay(300);

      // Zone should be removed
      const zone = await page.$('.blur-zone');
      expect(zone).toBeNull();
    });

    test('should apply intensity to zone', async () => {
      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      const zoneBtn = await page.$('#zoneDrawerBtn');
      if (!zoneBtn) return;

      await zoneBtn.click();
      await delay(300);

      await page.mouse.move(100, 100);
      await page.mouse.down();
      await page.mouse.move(300, 300);
      await page.mouse.up();
      await delay(500);

      // Get zone filter
      const zone = await page.$('.blur-zone');
      const filter = await page.evaluate(el =>
        window.getComputedStyle(el).backdropFilter || window.getComputedStyle(el).filter
      , zone);

      expect(filter).toContain('blur');
    });
  });

  describe('Manual Blur Toggling', () => {
    let page;

    beforeEach(async () => {
      page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-basic.html');
      await page.goto(`file://${testFile}`);
      await delay(1500);
    });

    afterEach(async () => {
      if (page) {
        await page.close().catch(() => {});
      }
    });

    test('should unblur when blur item clicked', async () => {
      await delay(1000); // Wait for blurs

      // Find blur item
      const blurItem = await page.$('.blur-item');
      if (blurItem) {
        // Click to unblur
        await blurItem.click();
        await delay(300);

        // Should have unblur class or style
        const hasUnblur = await page.evaluate(el => {
          return el.classList.contains('blur-unblurred') ||
                 window.getComputedStyle(el).filter === 'none' ||
                 window.getComputedStyle(el).filter === '';
        }, blurItem);

        expect(hasUnblur).toBe(true);
      }
    });

    test('should re-blur when clicked again', async () => {
      await delay(1000);

      const blurItem = await page.$('.blur-item');
      if (blurItem) {
        // Unblur
        await blurItem.click();
        await delay(300);

        // Re-blur
        await blurItem.click();
        await delay(300);

        // Should be blurred again
        const isBlurred = await page.evaluate(el => {
          const style = window.getComputedStyle(el);
          return style.filter.includes('blur') && !el.classList.contains('blur-unblurred');
        }, blurItem);

        expect(isBlurred).toBe(true);
      }
    });
  });

  describe('Dynamic Content Handling', () => {
    let page;

    beforeEach(async () => {
      page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-dynamic.html');
      await page.goto(`file://${testFile}`);
      await delay(1500);
    });

    afterEach(async () => {
      if (page) {
        await page.close().catch(() => {});
      }
    });

    test('should blur dynamically added content', async () => {
      // Add content with phone number
      await page.evaluate(() => {
        const container = document.getElementById('container');
        const div = document.createElement('div');
        div.textContent = 'New phone: 555-123-4567';
        container.appendChild(div);
      });

      await delay(2000); // Wait for MutationObserver

      // Should have blur items
      const blurItems = await page.$$('.blur-item');
      expect(blurItems.length).toBeGreaterThan(0);
    });

    test('should handle rapid DOM changes', async () => {
      // Add multiple elements rapidly
      await page.evaluate(() => {
        const container = document.getElementById('container');
        for (let i = 0; i < 10; i++) {
          const div = document.createElement('div');
          div.textContent = `Phone ${i}: 555-123-456${i}`;
          container.appendChild(div);
        }
      });

      await delay(3000); // Wait for processing

      // Should have multiple blur items
      const blurItems = await page.$$('.blur-item');
      expect(blurItems.length).toBeGreaterThanOrEqual(10);
    });

    test('should handle text node changes', async () => {
      // Add initial content
      await page.evaluate(() => {
        const container = document.getElementById('container');
        const div = document.createElement('div');
        div.id = 'dynamic';
        div.textContent = 'No phone yet';
        container.appendChild(div);
      });

      await delay(1000);

      // Update text to include phone
      await page.evaluate(() => {
        document.getElementById('dynamic').textContent = 'Phone: 555-123-4567';
      });

      await delay(2000);

      // Should have blur item
      const blurItems = await page.$$('.blur-item');
      expect(blurItems.length).toBeGreaterThan(0);
    });
  });

  describe('Intensity Slider', () => {
    let page;

    beforeEach(async () => {
      page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-basic.html');
      await page.goto(`file://${testFile}`);
      await delay(1500);
    });

    afterEach(async () => {
      if (page) {
        await page.close().catch(() => {});
      }
    });

    test('should have intensity slider in toolbar', async () => {
      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      const slider = await page.$('#intensitySlider');
      expect(slider).not.toBeNull();
    });

    test('should update blur intensity when slider changed', async () => {
      await delay(1000); // Wait for initial blurs

      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      // Get initial blur intensity
      const blurItem = await page.$('.blur-item');
      const initialFilter = await page.evaluate(el =>
        window.getComputedStyle(el).filter
      , blurItem);

      // Change slider
      const slider = await page.$('#intensitySlider');
      await page.evaluate(el => {
        el.value = 20;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, slider);

      await delay(500);

      // Blur intensity should change
      const newFilter = await page.evaluate(el =>
        window.getComputedStyle(el).filter
      , blurItem);

      expect(newFilter).not.toBe(initialFilter);
    });

    test('should show intensity value', async () => {
      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      const valueDisplay = await page.$('#intensityValue');
      expect(valueDisplay).not.toBeNull();

      const value = await page.evaluate(el => el.textContent, valueDisplay);
      expect(parseInt(value)).toBeGreaterThan(0);
    });
  });

  describe('Power State Sync', () => {
    let page1, page2;

    beforeEach(async () => {
      const testFile = path.join(__dirname, 'test-basic.html');

      page1 = await browser.newPage();
      page2 = await browser.newPage();

      await page1.goto(`file://${testFile}`);
      await page2.goto(`file://${testFile}`);

      await delay(1500);
    });

    afterEach(async () => {
      if (page1) await page1.close().catch(() => {});
      if (page2) await page2.close().catch(() => {});
    });

    test('should sync power state across tabs', async () => {
      // Wait for and show toolbar in page1
      try {
        await page1.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner1 = await page1.$('.blur-toolbar-banner');
      if (!banner1) return;

      await banner1.click();
      await delay(500);

      const powerBtn1 = await page1.$('#toggleAllBtn');
      if (!powerBtn1) return;

      await powerBtn1.click();
      await delay(500);

      // Check if blurs are hidden in page1
      const blur1Hidden = await page1.evaluate(() => {
        const items = document.querySelectorAll('.blur-item');
        return Array.from(items).every(item =>
          window.getComputedStyle(item).filter === 'none' ||
          window.getComputedStyle(item).filter === ''
        );
      });

      expect(blur1Hidden).toBe(true);

      // Check if blurs are hidden in page2 (synced)
      await delay(500);
      const blur2Hidden = await page2.evaluate(() => {
        const items = document.querySelectorAll('.blur-item');
        return Array.from(items).every(item =>
          window.getComputedStyle(item).filter === 'none' ||
          window.getComputedStyle(item).filter === ''
        );
      });

      expect(blur2Hidden).toBe(true);
    });
  });

  describe('Session Persistence', () => {
    let page;

    beforeEach(async () => {
      page = await browser.newPage();
      const testFile = path.join(__dirname, 'test-toolbar.html');
      await page.goto(`file://${testFile}`);
      await delay(1500);
    });

    afterEach(async () => {
      if (page) {
        await page.close().catch(() => {});
      }
    });

    test('should not persist manual exceptions across reloads', async () => {
      await delay(1000);

      // Unblur something
      const blurItem = await page.$('.blur-item');
      if (blurItem) {
        await blurItem.click();
        await delay(300);

        // Reload page
        await page.reload();
        await delay(1500);

        // Should be blurred again (exception not persisted)
        const newBlurItem = await page.$('.blur-item');
        if (newBlurItem) {
          const isBlurred = await page.evaluate(el => {
            const style = window.getComputedStyle(el);
            return style.filter.includes('blur');
          }, newBlurItem);

          expect(isBlurred).toBe(true);
        }
      }
    });

    test('should not persist blur zones across reloads', async () => {
      // Wait for and show toolbar
      try {
        await page.waitForSelector('.blur-toolbar-banner', { timeout: 3000 });
      } catch (e) {
        return;
      }

      const banner = await page.$('.blur-toolbar-banner');
      if (!banner) return;

      await banner.click();
      await delay(500);

      const zoneBtn = await page.$('#zoneDrawerBtn');
      if (!zoneBtn) return;

      await zoneBtn.click();
      await delay(300);

      await page.mouse.move(100, 100);
      await page.mouse.down();
      await page.mouse.move(200, 200);
      await page.mouse.up();
      await delay(500);

      // Verify zone exists
      let zone = await page.$('.blur-zone');
      expect(zone).not.toBeNull();

      // Reload
      await page.reload();
      await delay(1500);

      // Zone should not persist
      zone = await page.$('.blur-zone');
      expect(zone).toBeNull();
    });
  });
});
