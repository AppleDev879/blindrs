(function() {
  'use strict';

  // BLUR_PROFILES is loaded from profiles.js which is injected before this script

  let settings = {};
  let manualExceptions = new Map();
  let customBlurs = new Map();
  let blurZones = [];
  let processedNodes = new WeakSet();
  let blursHidden = false;
  let blurIntensity = 8;
  let mutationObserver = null;
  let toolbarVisible = false; // Default to hidden
  let isProcessingBlurs = false; // Flag to prevent observer interference during blur operations

  // Debounced save function
  const saveConfigForCurrentSite = debounce(() => {
    saveConfigNow();
  }, 500);

  // Debounced reapply function to prevent rapid successive calls
  const debouncedReapplyBlurs = debounce(() => {
    reapplyBlurs();
  }, 300);

  function debounce(func, wait) {
    let timeout;
    return function(...args) {
      clearTimeout(timeout);
      timeout = setTimeout(() => func.apply(this, args), wait);
    };
  }

  function getDefaultSettings() {
    // Return default enabled patterns - basic privacy protection
    return {
      phone: true,
      email: true,
      ssn: true,
      creditCard: true,
      dollar: true,
      passport: false,
      driversLicense: false,
      dateOfBirth: false,
      bankAccount: false,
      routingNumber: false,
      iban: false,
      bitcoin: false,
      url: false,
      ipAddress: false,
      macAddress: false,
      apiKey: false,
      jwtToken: false,
      uuid: false,
      medicalRecord: false,
      insuranceId: false,
      vin: false,
      licensePlate: false
    };
  }

  function injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      .blur-item {
        cursor: pointer;
        transition: filter 0.2s;
        display: inline-block;
      }
      .unblurred-item {
        position: relative;
        display: inline-block;
        background: linear-gradient(135deg, rgba(255, 193, 7, 0.1) 0%, rgba(255, 193, 7, 0.05) 100%);
        border: 1px solid rgba(255, 193, 7, 0.3);
        border-radius: 3px;
        padding: 1px 3px;
        cursor: pointer;
        transition: all 0.2s ease;
      }
      .unblurred-item:hover {
        background: linear-gradient(135deg, rgba(255, 193, 7, 0.15) 0%, rgba(255, 193, 7, 0.08) 100%);
        border-color: rgba(255, 193, 7, 0.5);
        box-shadow: 0 1px 3px rgba(255, 193, 7, 0.2);
      }
      .blur-item.power-off,
      .unblurred-item.power-off {
        cursor: not-allowed !important;
        opacity: 0.6;
        pointer-events: none;
      }
      .blur-toolbar {
        position: fixed;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: white;
        border-radius: 8px;
        box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        padding: 10px;
        z-index: 10000;
        display: flex;
        align-items: center;
        gap: 10px;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }
      .blur-toolbar button {
        background: #f0f0f0;
        border: none;
        border-radius: 4px;
        padding: 8px 12px;
        cursor: pointer;
        font-size: 14px;
        transition: background 0.2s;
      }
      .blur-toolbar button:hover {
        background: #e0e0e0;
      }
      .blur-toolbar button.active {
        background: #007AFF;
        color: white;
      }
      .blur-toolbar .power-btn {
        font-size: 20px;
        padding: 6px 10px;
      }
      .blur-toolbar .power-btn.all-hidden {
        color: #999;
      }
      .blur-toolbar .blur-count {
        background: #007AFF;
        color: white;
        padding: 4px 8px;
        border-radius: 12px;
        font-size: 12px;
        margin-left: 5px;
      }
      .blur-element-picker {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        z-index: 9999;
        pointer-events: none;
      }
      .blur-element-picker.active {
        pointer-events: all;
      }
      .blur-highlight {
        outline: 2px solid #007AFF;
        outline-offset: 2px;
        background-color: rgba(0, 122, 255, 0.1);
      }
      .custom-blur-element {
        cursor: pointer;
        position: relative;
      }
      .blur-zone {
        position: absolute;
        background: rgba(200, 200, 200, 0.3);
        backdrop-filter: blur(var(--zone-blur-intensity, 10px));
        cursor: pointer;
        transition: backdrop-filter 0.2s, outline 0.2s;
        z-index: 9998;
        border-radius: 8px;
      }
      .blur-zone:hover {
        outline: 2px solid #007bff;
        outline-offset: -2px;
      }
      .zone-toolbar {
        position: absolute;
        bottom: 100%;
        left: 50%;
        transform: translateX(-50%);
        margin-bottom: 8px;
        background: white;
        border-radius: 6px;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
        padding: 6px;
        display: flex;
        gap: 6px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.2s;
        white-space: nowrap;
        z-index: 9999;
      }
      .blur-zone:hover .zone-toolbar {
        opacity: 1;
        pointer-events: auto;
      }
      .zone-toolbar-btn {
        background: #007bff;
        color: white;
        border: none;
        border-radius: 4px;
        padding: 6px 10px;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s;
      }
      .zone-toolbar-btn:hover {
        background: #0056b3;
      }
      .zone-toolbar-btn.danger {
        background: #dc3545;
      }
      .zone-toolbar-btn.danger:hover {
        background: #c82333;
      }
      .blur-zone-drawing {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        z-index: 9997;
        cursor: crosshair;
      }
      .blur-zone-preview {
        position: fixed;
        border: 2px dashed #007AFF;
        background: rgba(0, 122, 255, 0.1);
        pointer-events: none;
        z-index: 9998;
      }
      .blur-slider-container {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .blur-slider {
        width: 100px;
      }
      .toolbar-drag-handle {
        cursor: move;
        padding: 5px;
        color: #999;
      }
      .blur-toolbar.dragging {
        opacity: 0.7;
      }
      .blur-banner {
        position: fixed;
        left: 0;
        top: 50%;
        transform: translateY(-50%);
        background: white;
        border-radius: 0 8px 8px 0;
        box-shadow: 2px 0 8px rgba(0, 0, 0, 0.15);
        padding: 12px 8px;
        z-index: 999998;
        cursor: pointer;
        transition: transform 0.2s, box-shadow 0.2s;
        user-select: none;
        writing-mode: vertical-rl;
        text-orientation: mixed;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 13px;
        font-weight: 500;
        color: #333;
      }
      .blur-banner:hover {
        transform: translateY(-50%) translateX(2px);
        box-shadow: 3px 0 12px rgba(0, 0, 0, 0.2);
      }
      .blur-toolbar.hidden {
        display: none !important;
      }
      .blur-toolbar .close-btn {
        background: #dc3545;
        color: white;
        border: none;
        border-radius: 4px;
        padding: 6px 8px;
        cursor: pointer;
        font-size: 12px;
        font-weight: bold;
        transition: background 0.2s;
      }
      .blur-toolbar .close-btn:hover {
        background: #c82333;
      }
    `;
    document.head.appendChild(style);
  }

  function isValidTextNode(node) {
    if (!node || !node.parentElement) return false;

    const parent = node.parentElement;
    const tagName = parent.tagName?.toLowerCase();

    // Skip certain tags
    if (['script', 'style', 'noscript', 'iframe', 'object', 'embed', 'img', 'textarea'].includes(tagName)) {
      return false;
    }

    // Skip if already blurred or in toolbar
    if (parent.classList?.contains('blur-item') || parent.classList?.contains('unblurred-item')) return false;
    if (parent.closest('.blur-toolbar') || parent.closest('.blur-banner') || parent.closest('.blur-zone')) return false;

    return true;
  }

  function getAllMatches(text) {
    const allMatches = [];

    // Check patterns from BLUR_PROFILES
    Object.values(BLUR_PROFILES).forEach(category => {
      Object.entries(category.profiles).forEach(([patternId, pattern]) => {
        // Check if this pattern is enabled in settings
        if (settings[patternId] !== true) return;

        const regex = new RegExp(pattern.pattern.source, pattern.pattern.flags);
        let match;
        while ((match = regex.exec(text)) !== null) {
          allMatches.push({
            type: patternId,
            text: match[0],
            index: match.index
          });
        }
      });
    });

    // Custom patterns from settings
    if (settings.customPatterns && Array.isArray(settings.customPatterns)) {
      settings.customPatterns.forEach(customPattern => {
        if (!customPattern.enabled || !customPattern.pattern) return;

        try {
          const regex = new RegExp(customPattern.pattern, 'gi');
          let match;
          while ((match = regex.exec(text)) !== null) {
            allMatches.push({
              type: 'custom',
              text: match[0],
              index: match.index
            });
          }
        } catch (e) {
          console.warn('Invalid custom pattern:', customPattern.pattern);
        }
      });
    }

    // Sort matches by position and resolve overlaps
    allMatches.sort((a, b) => a.index - b.index);

    // Remove overlapping matches (keep longer/more specific matches)
    const resolvedMatches = [];
    for (let i = 0; i < allMatches.length; i++) {
      const current = allMatches[i];
      const currentEnd = current.index + current.text.length - 1;

      let hasOverlap = false;

      // Check if current match overlaps with any already resolved match
      for (const resolved of resolvedMatches) {
        const resolvedEnd = resolved.index + resolved.text.length - 1;

        // Check for overlap
        if (!(currentEnd < resolved.index || current.index > resolvedEnd)) {
          // There's an overlap - decide which to keep
          console.debug(`[BLUR] Overlap detected: ${current.type} "${current.text}" vs ${resolved.type} "${resolved.text}"`);

          // Keep the longer match, or if same length, keep the first one found
          if (current.text.length > resolved.text.length) {
            // Remove the shorter resolved match and add current
            const index = resolvedMatches.indexOf(resolved);
            resolvedMatches.splice(index, 1);
            console.debug(`[BLUR] Keeping longer match: ${current.type} "${current.text}"`);
          } else {
            // Keep the resolved match, skip current
            hasOverlap = true;
            console.debug(`[BLUR] Keeping existing match: ${resolved.type} "${resolved.text}"`);
            break;
          }
        }
      }

      if (!hasOverlap) {
        resolvedMatches.push(current);
      }
    }

    console.debug(`[BLUR] Pattern matching: ${allMatches.length} initial matches → ${resolvedMatches.length} after overlap resolution`);

    return resolvedMatches;
  }

  function blurSensitiveInfo(rootNode) {
    if (!rootNode) return;

    // Skip if we're currently processing blurs to prevent duplication
    if (isProcessingBlurs) return;

    const walker = document.createTreeWalker(
      rootNode,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (node) => {
          if (!isValidTextNode(node)) return NodeFilter.FILTER_REJECT;
          if (processedNodes.has(node)) return NodeFilter.FILTER_REJECT;

          // Additional duplication prevention: skip if parent already has blur items
          const parent = node.parentElement;
          if (parent && parent.querySelector('.blur-item, .unblurred-item')) {
            return NodeFilter.FILTER_REJECT;
          }

          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    const nodes = [];
    let node;
    while (node = walker.nextNode()) {
      nodes.push(node);
    }

    nodes.forEach(textNode => {
      const text = textNode.textContent;
      if (!text || text.trim().length === 0) return;

      // Double-check: don't process if parent already contains blur elements
      const parent = textNode.parentElement;
      if (parent && parent.querySelector('.blur-item, .unblurred-item')) {
        console.debug('[BLUR] Skipping text node - parent already contains blur elements');
        return;
      }

      const matches = getAllMatches(text);
      if (matches.length === 0) return;

      // Diagnostic logging for duplication detection
      const beforeCount = document.querySelectorAll('.blur-item, .unblurred-item').length;
      console.debug(`[BLUR] Processing text node with ${matches.length} matches. Current blur count: ${beforeCount}`);

      processedNodes.add(textNode);

      // Sort matches by index
      matches.sort((a, b) => a.index - b.index);

      // parent already declared above
      const fragment = document.createDocumentFragment();
      let lastIndex = 0;

      matches.forEach(match => {
        // Add text before match
        if (match.index > lastIndex) {
          fragment.appendChild(document.createTextNode(text.substring(lastIndex, match.index)));
        }

        // Check for manual exception
        const exceptionKey = getExceptionKey(match.text, match.type);
        const exceptionAction = getManualExceptionAction(match.text, match.type);

        const span = document.createElement('span');
        span.textContent = match.text;

        if (exceptionAction === 'unblur') {
          span.className = 'unblurred-item';
        } else {
          span.className = 'blur-item';
          span.style.filter = `blur(${blurIntensity}px)`;
          span.dataset.originalText = match.text;
          span.dataset.blurType = match.type;

          span.addEventListener('click', function(e) {
            e.stopPropagation();
            toggleBlur(this);
          });
        }

        fragment.appendChild(span);
        lastIndex = match.index + match.text.length;
      });

      // Add remaining text
      if (lastIndex < text.length) {
        fragment.appendChild(document.createTextNode(text.substring(lastIndex)));
      }

      parent.replaceChild(fragment, textNode);

      // Diagnostic logging after processing
      const afterCount = document.querySelectorAll('.blur-item, .unblurred-item').length;
      console.debug(`[BLUR] After processing: blur count changed from ${beforeCount} to ${afterCount} (+${afterCount - beforeCount})`);

      if (afterCount < beforeCount) {
        console.warn(`[BLUR] POTENTIAL ISSUE: Blur count decreased during processing - possible removal/duplication`);
      }
    });

    updatePowerButtonState();
  }

  function toggleBlur(element) {
    // Don't allow toggling when power is off
    if (blursHidden) {
      console.debug('[BLUR] Toggle disabled - power is off');
      return;
    }

    const beforeCount = document.querySelectorAll('.blur-item, .unblurred-item').length;
    console.debug(`[BLUR] Toggle blur clicked. Current blur count: ${beforeCount}`);

    if (element.classList.contains('blur-item')) {
      element.style.filter = 'none';
      element.classList.remove('blur-item');
      element.classList.add('unblurred-item');

      const text = element.dataset.originalText;
      const type = element.dataset.blurType;
      console.debug(`[BLUR] Unblurring ${type}: "${text}"`);
      addManualException(text, type, 'unblur');
    } else if (element.classList.contains('unblurred-item')) {
      element.style.filter = `blur(${blurIntensity}px)`;
      element.classList.remove('unblurred-item');
      element.classList.add('blur-item');

      const text = element.textContent;
      const type = element.dataset.blurType;
      console.debug(`[BLUR] Re-blurring ${type}: "${text}"`);
      addManualException(text, type, 'blur');
    }

    const afterCount = document.querySelectorAll('.blur-item, .unblurred-item').length;
    if (afterCount !== beforeCount) {
      console.warn(`[BLUR] DUPLICATION DETECTED: Blur count changed from ${beforeCount} to ${afterCount} during toggle operation!`);
    }

    checkIfAllBlursRemoved();
    saveConfigForCurrentSite();
  }

  function setupObserver() {
    if (mutationObserver) {
      mutationObserver.disconnect();
    }

    mutationObserver = new MutationObserver((mutations) => {
      // Skip processing if we're currently manipulating blur elements to prevent duplication
      if (isProcessingBlurs) {
        return;
      }

      mutations.forEach(mutation => {
        if (mutation.type === 'childList') {
          mutation.addedNodes.forEach(node => {
            if (node.nodeType === Node.ELEMENT_NODE) {
              // Skip toolbar and blur zones
              if (node.classList?.contains('blur-toolbar') ||
                  node.classList?.contains('blur-zone') ||
                  node.closest('.blur-toolbar')) {
                return;
              }
              blurSensitiveInfo(node);
            } else if (node.nodeType === Node.TEXT_NODE) {
              if (isValidTextNode(node) && !processedNodes.has(node)) {
                const parent = node.parentElement;
                if (parent) {
                  blurSensitiveInfo(parent);
                }
              }
            }
          });
        }
      });
    });

    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  function removeAllBlurs() {
    // Set processing flag to prevent observer interference
    isProcessingBlurs = true;

    try {
      const initialCount = document.querySelectorAll('.blur-item, .unblurred-item').length;
      console.log(`[BLUR] Removing ${initialCount} blur elements`);

      // Process all blur items in reverse order to avoid issues with nested elements
      const blurElements = Array.from(document.querySelectorAll('.blur-item, .unblurred-item'));
      const processedParents = new Set();

      blurElements.forEach(el => {
        const text = el.textContent;
        const parent = el.parentNode;

        if (parent && el.isConnected && !processedParents.has(parent)) {
          // Track parents to avoid double-processing
          processedParents.add(parent);

          // Get all blur children of this parent
          const siblingBlurs = Array.from(parent.querySelectorAll('.blur-item, .unblurred-item'));

          // Replace all blur elements in this parent with text nodes
          siblingBlurs.forEach(blurEl => {
            if (blurEl.isConnected) {
              const textNode = document.createTextNode(blurEl.textContent);
              try {
                parent.replaceChild(textNode, blurEl);
              } catch (e) {
                console.debug('Element already removed:', e);
              }
            }
          });

          // Normalize parent once after all replacements to merge adjacent text nodes
          try {
            parent.normalize();
          } catch (e) {
            console.debug('Failed to normalize parent:', e);
          }
        }
      });

      const finalCount = document.querySelectorAll('.blur-item, .unblurred-item').length;
      if (finalCount > 0) {
        console.warn(`[BLUR] ${finalCount} blur elements remain after removal - possible duplication source`);
      }

      processedNodes = new WeakSet();
    } finally {
      // Always clear the processing flag
      isProcessingBlurs = false;
    }
  }

  function reapplyBlurs() {
    // Set processing flag for atomic operation
    isProcessingBlurs = true;
    console.log('[BLUR] Starting reapply operation');

    try {
      // Disconnect observer to prevent infinite loop
      if (mutationObserver) {
        mutationObserver.disconnect();
      }

      // Remove all existing blur elements first
      removeAllBlurs();

      // Clear custom blurs and zones
      document.querySelectorAll('.custom-blur-element').forEach(el => {
        el.classList.remove('custom-blur-element');
        el.style.filter = '';
      });
      customBlurs.clear();

      document.querySelectorAll('.blur-zone').forEach(zone => zone.remove());
      blurZones = [];

      // Reset processed nodes tracking
      processedNodes = new WeakSet();

      // Load config and reapply blurs atomically
      loadConfigForCurrentSite(() => {
        try {
          console.log('[BLUR] Reapplying blurs to document');
          blurSensitiveInfo(document.body);
          console.log('[BLUR] Reapply operation completed');
        } finally {
          // Clear processing flag and re-enable observer
          isProcessingBlurs = false;

          if (mutationObserver) {
            mutationObserver.observe(document.body, {
              childList: true,
              subtree: true
            });
          }
        }
      });
    } catch (error) {
      console.error('[BLUR] Error during reapply operation:', error);
      // Ensure flag is cleared even on error
      isProcessingBlurs = false;

      // Re-enable observer
      if (mutationObserver) {
        mutationObserver.observe(document.body, {
          childList: true,
          subtree: true
        });
      }
    }
  }

  function toggleAllBlurs() {
    if (blursHidden) {
      document.querySelectorAll('.blur-item').forEach(el => {
        el.style.filter = `blur(${blurIntensity}px)`;
        el.classList.remove('power-off');
      });
      document.querySelectorAll('.unblurred-item').forEach(el => {
        el.classList.remove('power-off');
      });
      customBlurs.forEach((data) => {
        const element = data.element;
        if (element && element.isConnected) {
          element.style.filter = `blur(${data.intensity}px)`;
        }
      });
      blurZones.forEach(zone => {
        if (zone.element && zone.element.isConnected) {
          zone.element.style.display = '';
        }
      });
      blursHidden = false;
    } else {
      document.querySelectorAll('.blur-item').forEach(el => {
        el.style.filter = 'none';
        el.classList.add('power-off');
      });
      document.querySelectorAll('.unblurred-item').forEach(el => {
        el.classList.add('power-off');
      });
      customBlurs.forEach((data) => {
        const element = data.element;
        if (element && element.isConnected) {
          element.style.filter = 'none';
        }
      });
      blurZones.forEach(zone => {
        if (zone.element && zone.element.isConnected) {
          zone.element.style.display = 'none';
        }
      });
      blursHidden = true;
    }

    // Save power state to storage and sync across tabs
    savePowerState();
    updatePowerButtonState();
  }

  function savePowerState() {
    const globalPowerState = !blursHidden; // Convert to enabled/disabled boolean

    if (typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.sync.set({ globalPowerState }, () => {
        if (chrome.runtime.lastError) {
          console.warn('Error saving power state:', chrome.runtime.lastError);
        } else {
          console.log('[BLUR] Power state saved:', globalPowerState);

          // Broadcast to other tabs via background script
          chrome.runtime.sendMessage({
            action: 'syncPowerState',
            powerState: globalPowerState
          }).catch(() => {
            // Ignore errors if background script isn't available
          });
        }
      });
    }
  }

  function toggleToolbar() {
    const toolbar = document.querySelector('.blur-toolbar');
    if (toolbar) {
      toolbarVisible = !toolbarVisible;
      if (toolbarVisible) {
        toolbar.classList.remove('hidden');
      } else {
        toolbar.classList.add('hidden');
      }
      saveConfigForCurrentSite(); // Save toolbar state
      return toolbarVisible;
    }
    return false;
  }

  function showToolbar() {
    const toolbar = document.querySelector('.blur-toolbar');
    if (toolbar) {
      toolbarVisible = true;
      toolbar.classList.remove('hidden');
    }
  }

  function hideToolbar() {
    const toolbar = document.querySelector('.blur-toolbar');
    if (toolbar) {
      toolbarVisible = false;
      toolbar.classList.add('hidden');
    }
  }

  function createToolbar() {
    // Create banner
    const banner = document.createElement('div');
    banner.className = 'blur-banner';
    banner.textContent = 'Blur Toolbar';
    banner.title = 'Click to show/hide toolbar';
    document.body.appendChild(banner);

    // Create toolbar
    const toolbar = document.createElement('div');
    toolbar.className = 'blur-toolbar hidden'; // Hidden by default
    toolbar.innerHTML = `
      <span class="toolbar-drag-handle">⋮⋮</span>
      <button class="power-btn" title="Toggle All Blurs">⏻</button>
      <span class="blur-count">0</span>
      <button id="elementPickerBtn" title="Select Element to Blur">🎯</button>
      <button id="zoneDrawBtn" title="Draw Blur Zone">▭</button>
      <div class="blur-slider-container">
        <span>🔍</span>
        <input type="range" class="blur-slider" min="1" max="20" value="8">
        <span id="intensityValue">8px</span>
      </div>
      <button class="close-btn" title="Hide toolbar">✕</button>
    `;

    document.body.appendChild(toolbar);

    // Banner click handler to toggle toolbar
    banner.addEventListener('click', () => {
      toolbar.classList.toggle('hidden');
      toolbarVisible = !toolbar.classList.contains('hidden');
      saveConfigForCurrentSite(); // Save toolbar state
    });

    // Make toolbar draggable
    let isDragging = false;
    let dragOffset = { x: 0, y: 0 };

    const handle = toolbar.querySelector('.toolbar-drag-handle');
    handle.addEventListener('mousedown', (e) => {
      isDragging = true;
      toolbar.classList.add('dragging');

      // Get the toolbar's current position accounting for transform
      const rect = toolbar.getBoundingClientRect();
      dragOffset.x = e.clientX - rect.left;
      dragOffset.y = e.clientY - rect.top;
    });

    document.addEventListener('mousemove', (e) => {
      if (isDragging) {
        // Remove transform and set absolute positioning when dragging
        toolbar.style.transform = 'none';
        toolbar.style.left = `${e.clientX - dragOffset.x}px`;
        toolbar.style.top = `${e.clientY - dragOffset.y}px`;
        toolbar.style.bottom = 'auto';
      }
    });

    document.addEventListener('mouseup', () => {
      isDragging = false;
      toolbar.classList.remove('dragging');
    });

    // Power button
    toolbar.querySelector('.power-btn').addEventListener('click', () => {
      toggleAllBlurs();
    });

    // Element picker
    toolbar.querySelector('#elementPickerBtn').addEventListener('click', () => {
      toggleElementPicker();
    });

    // Zone drawing
    toolbar.querySelector('#zoneDrawBtn').addEventListener('click', () => {
      toggleZoneDrawing();
    });

    // Close button
    toolbar.querySelector('.close-btn').addEventListener('click', () => {
      toolbar.classList.add('hidden');
      toolbarVisible = false;
      saveConfigForCurrentSite(); // Save toolbar state
    });

    // Blur intensity slider
    const slider = toolbar.querySelector('.blur-slider');
    const intensityValue = toolbar.querySelector('#intensityValue');

    slider.addEventListener('input', (e) => {
      blurIntensity = e.target.value;
      intensityValue.textContent = `${blurIntensity}px`;

      document.querySelectorAll('.blur-item').forEach(el => {
        el.style.filter = `blur(${blurIntensity}px)`;
      });

      updateBlurZonesIntensity();
    });

    updatePowerButtonState();
  }

  function updatePowerButtonState() {
    const blurCount = document.querySelectorAll('.blur-item, .unblurred-item').length;
    const blurredCount = document.querySelectorAll('.blur-item').length;
    const countElement = document.querySelector('.blur-count');
    const powerBtn = document.querySelector('.power-btn');

    console.log('[BLUR] updatePowerButtonState called');
    console.log('[BLUR] - blursHidden:', blursHidden);
    console.log('[BLUR] - blurCount:', blurCount);
    console.log('[BLUR] - blurredCount:', blurredCount);
    console.log('[BLUR] - powerBtn found:', !!powerBtn);

    if (countElement) {
      countElement.textContent = blurCount;
    }

    // Apply power state to all blur items
    if (blursHidden) {
      console.log('[BLUR] - Applying power OFF state to all blurs');
      document.querySelectorAll('.blur-item').forEach(el => {
        el.style.filter = 'none';
        el.classList.add('power-off');
      });
      document.querySelectorAll('.unblurred-item').forEach(el => {
        el.classList.add('power-off');
      });
      customBlurs.forEach((data) => {
        const element = data.element;
        if (element && element.isConnected) {
          element.style.filter = 'none';
        }
      });
      blurZones.forEach(zone => {
        if (zone.element && zone.element.isConnected) {
          zone.element.style.display = 'none';
        }
      });
    } else {
      console.log('[BLUR] - Applying power ON state to all blurs');
      document.querySelectorAll('.blur-item').forEach(el => {
        el.style.filter = `blur(${blurIntensity}px)`;
        el.classList.remove('power-off');
      });
      document.querySelectorAll('.unblurred-item').forEach(el => {
        el.classList.remove('power-off');
      });
      customBlurs.forEach((data) => {
        const element = data.element;
        if (element && element.isConnected) {
          element.style.filter = `blur(${data.intensity}px)`;
        }
      });
      blurZones.forEach(zone => {
        if (zone.element && zone.element.isConnected) {
          zone.element.style.display = '';
        }
      });
    }

    // Update button visual state
    if (powerBtn) {
      const actualBlurredCount = document.querySelectorAll('.blur-item:not(.power-off)').length;
      if (actualBlurredCount === 0 && blurCount > 0) {
        powerBtn.classList.add('all-hidden');
      } else {
        powerBtn.classList.remove('all-hidden');
      }
    }
  }

  function toggleElementPicker() {
    const btn = document.querySelector('#elementPickerBtn');
    if (btn.classList.contains('active')) {
      btn.classList.remove('active');
      document.removeEventListener('mouseover', highlightElement);
      document.removeEventListener('mouseout', removeHighlight);
      document.removeEventListener('click', selectElement);
      document.querySelectorAll('.blur-highlight').forEach(el => {
        el.classList.remove('blur-highlight');
      });
    } else {
      btn.classList.add('active');
      document.addEventListener('mouseover', highlightElement);
      document.addEventListener('mouseout', removeHighlight);
      document.addEventListener('click', selectElement);
    }
  }

  function highlightElement(e) {
    if (!e.target.closest('.blur-toolbar')) {
      e.target.classList.add('blur-highlight');
    }
  }

  function removeHighlight(e) {
    e.target.classList.remove('blur-highlight');
  }

  function selectElement(e) {
    if (!e.target.closest('.blur-toolbar')) {
      e.preventDefault();
      e.stopPropagation();

      const element = e.target;
      element.classList.remove('blur-highlight');

      const elemId = generateElementId(element);

      if (customBlurs.has(elemId)) {
        // Remove blur
        element.classList.remove('custom-blur-element');
        element.style.filter = '';
        customBlurs.delete(elemId);
      } else {
        // Add blur
        element.classList.add('custom-blur-element');
        element.style.filter = `blur(${blurIntensity}px)`;

        const removeBlurHandler = function(e) {
          e.stopPropagation();
          e.preventDefault();
          const elemId = generateElementId(this);
          customBlurs.delete(elemId);
          this.classList.remove('custom-blur-element');
          this.style.filter = '';
          this.removeEventListener('click', removeBlurHandler);
          checkIfAllBlursRemoved();
          saveConfigForCurrentSite();
        };

        element.addEventListener('click', removeBlurHandler);
        customBlurs.set(elemId, { element, intensity: blurIntensity });
      }

      saveConfigForCurrentSite();
      toggleElementPicker();
    }
  }

  function generateElementId(element) {
    const tag = element.tagName;
    const classes = Array.from(element.classList).join('.');
    const text = element.textContent.substring(0, 20);
    return `${tag}_${classes}_${text}`;
  }

  function toggleZoneDrawing() {
    const btn = document.querySelector('#zoneDrawBtn');
    if (btn.classList.contains('active')) {
      btn.classList.remove('active');
      const overlay = document.querySelector('.blur-zone-drawing');
      if (overlay) overlay.remove();
    } else {
      btn.classList.add('active');
      startZoneDrawing();
    }
  }

  function startZoneDrawing() {
    const overlay = document.createElement('div');
    overlay.className = 'blur-zone-drawing';
    document.body.appendChild(overlay);

    let isDrawing = false;
    let startX, startY;
    let preview;

    const handleMouseDown = (e) => {
      isDrawing = true;
      startX = e.clientX;
      startY = e.clientY;

      preview = document.createElement('div');
      preview.className = 'blur-zone-preview';
      preview.style.left = startX + 'px';
      preview.style.top = startY + 'px';
      document.body.appendChild(preview);
    };

    const handleMouseMove = (e) => {
      if (!isDrawing || !preview) return;

      const currentX = e.clientX;
      const currentY = e.clientY;

      const left = Math.min(startX, currentX);
      const top = Math.min(startY, currentY);
      const width = Math.abs(currentX - startX);
      const height = Math.abs(currentY - startY);

      preview.style.left = left + 'px';
      preview.style.top = top + 'px';
      preview.style.width = width + 'px';
      preview.style.height = height + 'px';
    };

    const handleMouseUp = (e) => {
      if (!isDrawing || !preview) return;

      isDrawing = false;

      const currentX = e.clientX;
      const currentY = e.clientY;

      const left = Math.min(startX, currentX);
      const top = Math.min(startY, currentY);
      const width = Math.abs(currentX - startX);
      const height = Math.abs(currentY - startY);

      if (width > 10 && height > 10) {
        const zoneData = {
          left: left + window.scrollX,
          top: top + window.scrollY,
          width,
          height,
          intensity: blurIntensity,
          pinned: true
        };

        blurZones.push(zoneData);
        createBlurZone(zoneData);
        saveConfigForCurrentSite();
      }

      preview.remove();
      overlay.remove();
      document.querySelector('#zoneDrawBtn').classList.remove('active');
    };

    overlay.addEventListener('mousedown', handleMouseDown);
    overlay.addEventListener('mousemove', handleMouseMove);
    overlay.addEventListener('mouseup', handleMouseUp);
  }

  function createBlurZone(zoneData) {
    const zone = document.createElement('div');
    zone.className = 'blur-zone';
    zone.style.left = zoneData.left + 'px';
    zone.style.top = zoneData.top + 'px';
    zone.style.width = zoneData.width + 'px';
    zone.style.height = zoneData.height + 'px';
    zone.style.position = zoneData.pinned ? 'absolute' : 'fixed';
    zone.style.setProperty('--zone-blur-intensity', `${zoneData.intensity}px`);

    const zoneToolbar = document.createElement('div');
    zoneToolbar.className = 'zone-toolbar';

    let hideTimeout = null;

    // Show toolbar on hover
    zone.addEventListener('mouseenter', () => {
      if (hideTimeout) {
        clearTimeout(hideTimeout);
        hideTimeout = null;
      }
      zoneToolbar.style.opacity = '1';
      zoneToolbar.style.pointerEvents = 'auto';
    });

    // Hide toolbar after 1 second delay when mouse leaves
    zone.addEventListener('mouseleave', () => {
      hideTimeout = setTimeout(() => {
        zoneToolbar.style.opacity = '0';
        zoneToolbar.style.pointerEvents = 'none';
      }, 1000);
    });

    const pinBtn = document.createElement('button');
    pinBtn.className = 'zone-toolbar-btn';
    pinBtn.textContent = zoneData.pinned ? 'Unpin' : 'Pin';
    pinBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      zoneData.pinned = !zoneData.pinned;
      if (zoneData.pinned) {
        zone.style.position = 'absolute';
        pinBtn.textContent = 'Unpin';
      } else {
        const rect = zone.getBoundingClientRect();
        zone.style.position = 'fixed';
        zone.style.left = rect.left + 'px';
        zone.style.top = rect.top + 'px';
        pinBtn.textContent = 'Pin';
      }
      saveConfigForCurrentSite();
    });

    const removeBtn = document.createElement('button');
    removeBtn.className = 'zone-toolbar-btn danger';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      const index = blurZones.findIndex(z => z === zoneData);
      if (index > -1) {
        blurZones.splice(index, 1);
      }
      zone.remove();
      saveConfigForCurrentSite();
    });

    zoneToolbar.appendChild(pinBtn);
    zoneToolbar.appendChild(removeBtn);
    zone.appendChild(zoneToolbar);

    zoneData.element = zone;
    document.body.appendChild(zone);
  }

  function updateBlurZonesIntensity() {
    blurZones.forEach(zoneData => {
      zoneData.intensity = blurIntensity;
      if (zoneData.element && zoneData.element.isConnected) {
        zoneData.element.style.setProperty('--zone-blur-intensity', `${blurIntensity}px`);
      }
    });
  }

  function checkIfAllBlursRemoved() {
    const hasBlurs = document.querySelector('.blur-item') !== null;
    if (!hasBlurs) {
      updatePowerButtonState();
    }
  }

  function getDomain() {
    if (window.location.protocol === 'file:') {
      return window.location.pathname;
    }
    return window.location.hostname || window.location.href;
  }

  function getExceptionKey(text, type) {
    return `${type}:${text}`;
  }

  function addManualException(text, type, action) {
    const key = getExceptionKey(text, type);
    manualExceptions.set(key, action);
  }

  function hasManualException(text, type) {
    const key = getExceptionKey(text, type);
    return manualExceptions.has(key);
  }

  function getManualExceptionAction(text, type) {
    const key = getExceptionKey(text, type);
    return manualExceptions.get(key) || null;
  }

  function serializeManualExceptions() {
    const exceptions = [];
    manualExceptions.forEach((action, key) => {
      const [type, text] = key.split(':');
      exceptions.push({ text: text.substring(type.length + 1), type, action });
    });
    return exceptions;
  }


  function serializeCustomBlurs() {
    const blurs = [];
    console.log('[BLUR] Serializing custom blurs, customBlurs.size:', customBlurs.size);
    customBlurs.forEach((data, elemId) => {
      try {
        const element = data.element;
        if (element && element.isConnected) {
          // Filter out 'custom-blur-element' class when generating selector
          const classList = element.className.split(' ').filter(cls => cls && cls !== 'custom-blur-element');
          const classesStr = classList.length > 0 ? classList.join('.') : '';

          // Build selector with fallback strategies
          let selector = element.tagName.toLowerCase();
          if (element.id) {
            selector += `#${element.id}`;
          } else if (classesStr) {
            selector += `.${classesStr}`;
          } else {
            // Fallback: use nth-child if no id or stable classes
            const parent = element.parentElement;
            if (parent) {
              const siblings = Array.from(parent.children).filter(child =>
                child.tagName.toLowerCase() === element.tagName.toLowerCase()
              );
              const index = siblings.indexOf(element);
              if (index >= 0) {
                selector += `:nth-of-type(${index + 1})`;
              }
            }
          }

          const blurItem = {
            elemId: elemId,  // Store the original key
            selector: selector, // Store CSS selector for finding element
            intensity: data.intensity
          };
          blurs.push(blurItem);
          console.log('[BLUR] Serialized custom blur:', selector);
        }
      } catch (e) {
        console.warn('[BLUR] Error serializing custom blur:', e);
      }
    });
    console.log('[BLUR] Total custom blurs serialized:', blurs.length);
    return blurs;
  }

  function serializeBlurZones() {
    return blurZones.map(zone => ({
      left: zone.left,
      top: zone.top,
      width: zone.width,
      height: zone.height,
      intensity: zone.intensity,
      pinned: zone.pinned !== false  // Default to true (pinned)
    }));
  }

  function saveConfigNow() {
    // Check if extension context is still valid
    if (!chrome.runtime || !chrome.runtime.id) {
      console.warn('Extension context invalidated, cannot save config');
      return;
    }

    try {
      const domain = getDomain();
      const config = {
        manualExceptions: serializeManualExceptions(),
        customBlurs: serializeCustomBlurs(),
        blurZones: serializeBlurZones(),
        toolbarVisible: toolbarVisible,
        lastUpdated: Date.now()
      };

      console.log('[BLUR] Saving config for domain:', domain, config);

      chrome.storage.local.get(['siteConfigs'], (result) => {
        if (chrome.runtime.lastError) {
          console.warn('Error getting storage:', chrome.runtime.lastError);
          return;
        }

        const siteConfigs = result.siteConfigs || {};
        siteConfigs[domain] = config;

        chrome.storage.local.set({ siteConfigs }, () => {
          if (chrome.runtime.lastError) {
            console.warn('Error saving config:', chrome.runtime.lastError);
          } else {
            console.log('Config saved for', domain);
          }
        });
      });
    } catch (error) {
      console.warn('Error in saveConfigNow:', error);
    }
  }

  function loadConfigForCurrentSite(callback) {
    // Check if extension context is still valid
    if (!chrome.runtime || !chrome.runtime.id) {
      console.warn('Extension context invalidated, cannot load config');
      if (callback) callback();
      return;
    }

    try {
      const domain = getDomain();

      chrome.storage.local.get(['siteConfigs'], (result) => {
        if (chrome.runtime.lastError) {
          console.warn('Error loading config:', chrome.runtime.lastError);
          if (callback) callback();
          return;
        }

        const siteConfigs = result.siteConfigs || {};
        const config = siteConfigs[domain];

        console.log('[BLUR] Loading config for domain:', domain);
        console.log('[BLUR] Found config:', config);

      if (!config) {
        console.log('[BLUR] No config found for domain:', domain);
        if (callback) callback();
        return;
      }

      // Load manual exceptions
      if (config.manualExceptions && config.manualExceptions.length > 0) {
        config.manualExceptions.forEach(exception => {
          const key = getExceptionKey(exception.text, exception.type);
          manualExceptions.set(key, exception.action);
        });
      }

      // Load custom blurs
      if (config.customBlurs && config.customBlurs.length > 0) {
        console.log('[BLUR] Loading custom blurs from config:', config.customBlurs.length);
        config.customBlurs.forEach(blurData => {
          try {
            const element = document.querySelector(blurData.selector);

            if (element) {
              const removeBlurHandler = function(e) {
                e.stopPropagation();
                e.preventDefault();
                const elemId = generateElementId(this);
                customBlurs.delete(elemId);
                this.classList.remove('custom-blur-element');
                this.style.filter = '';
                this.removeEventListener('click', removeBlurHandler);
                checkIfAllBlursRemoved();
                saveConfigForCurrentSite();
              };

              element.addEventListener('click', removeBlurHandler);
              const key = blurData.elemId || blurData.selector;
              customBlurs.set(key, { element, intensity: blurData.intensity });
              element.classList.add('custom-blur-element');
              element.style.filter = `blur(${blurData.intensity}px)`;
              console.log('[BLUR] Restored custom blur with key:', key);
            } else {
              console.warn('[BLUR] Element not found for selector:', blurData.selector);

              // Debug: try to find similar elements
              const tagName = blurData.selector.split(/[#.]/)[0];
              if (tagName) {
                const similarElements = document.querySelectorAll(tagName);
                console.log(`[BLUR] Found ${similarElements.length} elements with tag '${tagName}':`);
                similarElements.forEach((el, i) => {
                  console.log(`  ${i + 1}. ${el.tagName}${el.id ? '#' + el.id : ''}${el.className ? '.' + el.className.split(' ').join('.') : ''}`);
                });
              }
            }
          } catch (e) {
            console.warn('Failed to restore custom blur:', e);
          }
        });
        console.log('[BLUR] Custom blurs loaded, customBlurs.size:', customBlurs.size);
      } else {
        console.log('[BLUR] No custom blurs to load');
      }

      // Load blur zones
      if (config.blurZones && config.blurZones.length > 0) {
        config.blurZones.forEach(zoneData => {
          try {
            blurZones.push(zoneData);
            createBlurZone(zoneData);
          } catch (e) {
            console.warn('Failed to restore blur zone:', e);
          }
        });
      }

      // Restore toolbar visibility
      if (config.toolbarVisible !== undefined) {
        toolbarVisible = config.toolbarVisible;
        const toolbar = document.querySelector('.blur-toolbar');
        if (toolbar) {
          if (toolbarVisible) {
            toolbar.classList.remove('hidden');
          } else {
            toolbar.classList.add('hidden');
          }
        }
      }


      if (callback) callback();
    });
  } catch (error) {
    console.warn('Error loading site config:', error);
    if (callback) callback();
  }
}

async function init() {
    injectStyles();
    createToolbar();

    // Check if extension context is still valid
    if (!chrome.runtime || !chrome.runtime.id) {
      console.warn('Extension context invalidated during init');
      // Still apply basic functionality without storage
      settings = getDefaultSettings();
      updatePowerButtonState();
      blurSensitiveInfo(document.body);
      setupObserver();
      return;
    }

    // Load settings from storage
    try {
      chrome.storage.sync.get(['patternSettings', 'globalPowerState'], (data) => {
        if (chrome.runtime.lastError) {
          console.warn('Error loading settings:', chrome.runtime.lastError);
          settings = getDefaultSettings();
          blursHidden = false;  // Default to enabled
          blurSensitiveInfo(document.body);
          updatePowerButtonState();
          setupObserver();
        } else {
          if (data.patternSettings) {
            settings = data.patternSettings;
          } else {
            settings = getDefaultSettings();
          }
          // Load global power state
          blursHidden = data.globalPowerState === false; // false means disabled, true means enabled
        }

        console.log('[BLUR] Loaded settings:', settings);
        console.log('[BLUR] Global power state:', !blursHidden);
        console.log('[BLUR] blursHidden flag:', blursHidden);
        console.log('[BLUR] Raw storage data:', data);

        loadConfigForCurrentSite(() => {
          console.log('[BLUR] Config callback executed, about to blur and apply power state');
          blurSensitiveInfo(document.body);

          // Apply power state AFTER blurs are created (with delay to ensure async blur creation completes)
          setTimeout(() => {
            console.log('[BLUR] About to call updatePowerButtonState with blursHidden:', blursHidden);
            updatePowerButtonState();
          }, 100);

          setupObserver();
        });
      });
    } catch (error) {
      console.warn('Error in init:', error);
      // Fallback to defaults
      settings = getDefaultSettings();
      blurSensitiveInfo(document.body);
      updatePowerButtonState();
      setupObserver();
    }
  }

  // Message listener for settings updates
  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      // Check if extension context is still valid
      if (!chrome.runtime || !chrome.runtime.id) {
        console.warn('Extension context invalidated in message listener');
        return false;
      }

      try {
        if (request.action === 'updateSettings') {
          console.log('[BLUR] Updating settings:', request.settings);
          settings = request.settings;
          debouncedReapplyBlurs();
        } else if (request.action === 'toggleAllBlurs') {
          toggleAllBlurs();
          updatePowerButtonState();
        } else if (request.action === 'getBlurCount') {
          const blurCount = document.querySelectorAll('.blur-item, .unblurred-item').length;
          sendResponse({ count: blurCount });
          return true;
        } else if (request.action === 'reapplyBlurs') {
          debouncedReapplyBlurs();
        } else if (request.action === 'toggleToolbar') {
          const isVisible = toggleToolbar();
          sendResponse({ toolbarVisible: isVisible });
          return true;
        } else if (request.action === 'showToolbar') {
          showToolbar();
          sendResponse({ success: true });
          return true;
        } else if (request.action === 'hideToolbar') {
          hideToolbar();
          sendResponse({ success: true });
          return true;
        } else if (request.action === 'getToolbarState') {
          sendResponse({ toolbarVisible: toolbarVisible });
          return true;
        } else if (request.action === 'powerStateChanged') {
          // Sync power state from other tabs
          const newPowerState = request.powerState;
          blursHidden = !newPowerState; // Convert enabled/disabled to hidden boolean
          console.log('[BLUR] Power state synced from other tab:', newPowerState);

          // Apply the new power state immediately
          if (blursHidden) {
            // Hide all blurs and add power-off class
            document.querySelectorAll('.blur-item').forEach(el => {
              el.style.filter = 'none';
              el.classList.add('power-off');
            });
            document.querySelectorAll('.unblurred-item').forEach(el => {
              el.classList.add('power-off');
            });
            customBlurs.forEach((data) => {
              const element = data.element;
              if (element && element.isConnected) {
                element.style.filter = 'none';
              }
            });
            blurZones.forEach(zone => {
              if (zone.element && zone.element.isConnected) {
                zone.element.style.display = 'none';
              }
            });
          } else {
            // Show all blurs and remove power-off class
            document.querySelectorAll('.blur-item').forEach(el => {
              el.style.filter = `blur(${blurIntensity}px)`;
              el.classList.remove('power-off');
            });
            document.querySelectorAll('.unblurred-item').forEach(el => {
              el.classList.remove('power-off');
            });
            customBlurs.forEach((data) => {
              const element = data.element;
              if (element && element.isConnected) {
                element.style.filter = `blur(${data.intensity}px)`;
              }
            });
            blurZones.forEach(zone => {
              if (zone.element && zone.element.isConnected) {
                zone.element.style.display = '';
              }
            });
          }
          updatePowerButtonState();
        } else if (request.action === 'getPowerState') {
          sendResponse({ powerState: !blursHidden });
          return true;
        } else if (request.action === 'getExceptionCount') {
          sendResponse({ count: manualExceptions.size });
          return true;
        } else if (request.action === 'resetSiteExceptions') {
          console.log('[BLUR] Resetting all manual exceptions for current site');
          manualExceptions.clear();
          saveConfigForCurrentSite();
          debouncedReapplyBlurs();
          sendResponse({ success: true, count: 0 });
          return true;
        }
      } catch (error) {
        console.warn('Error handling message:', error);
        return false;
      }
    });
  }

  // Initialize
  if (document.body) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();