(function() {
  'use strict';

  // BLUR_PROFILES is loaded from profiles.js which is injected before this script

  // SafeChrome wrapper to handle extension context invalidation
  const SafeChrome = {
    isValid() {
      return !!(chrome.runtime && chrome.runtime.id);
    },

    storage: {
      local: {
        get(keys, callback) {
          if (!SafeChrome.isValid()) {
            console.warn('[BLUR] Context invalid, storage.local.get skipped');
            if (callback) callback({});
            return;
          }
          try {
            chrome.storage.local.get(keys, callback);
          } catch (error) {
            console.warn('[BLUR] storage.local.get error:', error.message);
            if (callback) callback({});
          }
        },
        set(items, callback) {
          if (!SafeChrome.isValid()) {
            console.warn('[BLUR] Context invalid, storage.local.set skipped');
            if (callback) callback();
            return;
          }
          try {
            chrome.storage.local.set(items, callback);
          } catch (error) {
            console.warn('[BLUR] storage.local.set error:', error.message);
            if (callback) callback();
          }
        }
      },
      sync: {
        get(keys, callback) {
          if (!SafeChrome.isValid()) {
            console.warn('[BLUR] Context invalid, storage.sync.get skipped');
            if (callback) callback({});
            return;
          }
          try {
            chrome.storage.sync.get(keys, callback);
          } catch (error) {
            console.warn('[BLUR] storage.sync.get error:', error.message);
            if (callback) callback({});
          }
        },
        set(items, callback) {
          if (!SafeChrome.isValid()) {
            console.debug('[BLUR] Context invalid, storage.sync.set skipped (this is normal)');
            if (callback) callback();
            return;
          }
          try {
            chrome.storage.sync.set(items, callback);
          } catch (error) {
            console.warn('[BLUR] storage.sync.set error:', error.message);
            if (callback) callback();
          }
        }
      }
    },

    runtime: {
      sendMessage(message, callback) {
        if (!SafeChrome.isValid()) {
          console.warn('[BLUR] Context invalid, sendMessage skipped');
          return;
        }

        try {
          chrome.runtime.sendMessage(message, (response) => {
            if (chrome.runtime.lastError) {
              console.debug('[BLUR] Message error:', chrome.runtime.lastError.message);
            } else if (callback) {
              callback(response);
            }
          });
        } catch (error) {
          console.debug('[BLUR] sendMessage failed:', error.message);
        }
      }
    }
  };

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
  let isShuttingDown = false; // Flag to prevent operations during page unload
  let processingTimeout = null; // Timeout to ensure isProcessingBlurs doesn't get stuck
  let observerTimeout = null; // Timeout for throttling mutation observer
  let pendingMutations = []; // Queue for mutations received while processing
  const OBSERVER_THROTTLE_MS = 50; // Throttle delay for mutation processing (reduced from 250ms for better dynamic content handling)

  // Helper functions for safe isProcessingBlurs flag management
  function setProcessingFlag(value) {
    const wasProcessing = isProcessingBlurs;
    isProcessingBlurs = value;

    // Clear any existing timeout
    if (processingTimeout) {
      clearTimeout(processingTimeout);
      processingTimeout = null;
    }

    // If setting to true, add safety timeout
    if (value === true) {
      processingTimeout = setTimeout(() => {
        console.warn('[BLUR] Processing flag stuck, force clearing after 5 seconds');
        isProcessingBlurs = false;
        processingTimeout = null;
        processPendingMutations();
      }, 5000); // 5 second safety timeout
    } else if (wasProcessing && !value) {
      // Flag was just cleared - process any queued mutations
      processPendingMutations();
    }
  }

  // Process any mutations that were queued during processing
  function processPendingMutations() {
    if (pendingMutations.length > 0 && !observerTimeout) {
      const toProcess = pendingMutations.slice();
      pendingMutations = [];

      // Process immediately
      const nodesToProcess = new Set();

      toProcess.forEach(mutation => {
        if (mutation.type === 'childList') {
          mutation.addedNodes.forEach(node => {
            if (node.nodeType === Node.ELEMENT_NODE) {
              if (node.classList?.contains('blur-toolbar') ||
                  node.classList?.contains('blur-zone') ||
                  node.closest('.blur-toolbar')) {
                return;
              }
              nodesToProcess.add(node);
            } else if (node.nodeType === Node.TEXT_NODE) {
              if (isValidTextNode(node) && !processedNodes.has(node)) {
                const parent = node.parentElement;
                if (parent) {
                  nodesToProcess.add(parent);
                }
              }
            }
          });
        } else if (mutation.type === 'characterData') {
          const textNode = mutation.target;
          if (textNode.nodeType === Node.TEXT_NODE && isValidTextNode(textNode)) {
            const parent = textNode.parentElement;
            if (parent && !parent.closest('.blur-toolbar, .blur-zone')) {
              nodesToProcess.add(parent);
            }
          }
        }
      });

      nodesToProcess.forEach(node => blurSensitiveInfo(node, true));
    }
  }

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
        color: inherit;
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
        color: inherit;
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
        transform: translateX(-50%) translateY(0);
        background: white;
        border-radius: 8px;
        box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        padding: 12px 15px;
        z-index: 10000;
        display: flex;
        align-items: center;
        gap: 10px;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        transition: transform 0.3s ease-out, opacity 0.3s ease-out;
        opacity: 1;
        min-height: 48px;
        box-sizing: border-box;
      }
      .blur-toolbar button {
        background: #ffffff;
        border: 2px solid #ddd;
        border-radius: 4px;
        padding: 8px 12px;
        cursor: pointer;
        font-size: 14px;
        transition: all 0.2s;
      }
      .blur-toolbar button:hover {
        background: #f0f0f0;
        border-color: #007AFF;
      }
      .blur-toolbar button.active {
        background: #007AFF;
        color: white;
        border-color: #007AFF;
      }
      .blur-toolbar .power-btn {
        font-size: 20px;
        padding: 6px 10px;
        background: #28a745;
        color: white;
        border-color: #28a745;
      }
      .blur-toolbar .power-btn:hover {
        background: #218838;
        border-color: #1e7e34;
      }
      .blur-toolbar .power-btn.all-hidden {
        background: #dc3545;
        color: white;
        border-color: #dc3545;
      }
      .blur-toolbar .power-btn.all-hidden:hover {
        background: #c82333;
        border-color: #bd2130;
      }
      .blur-toolbar .blur-count {
        background: #007AFF;
        color: white;
        padding: 4px 8px;
        border-radius: 12px;
        font-size: 12px;
        margin-left: 5px;
        min-width: 24px;
        text-align: center;
        display: inline-block;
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
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 20px;
        color: #333;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .blur-banner:hover {
        transform: translateY(-50%) translateX(2px);
        box-shadow: 3px 0 12px rgba(0, 0, 0, 0.2);
      }
      .blur-toolbar.hidden {
        transform: translateX(-50%) translateY(120px);
        opacity: 0;
        pointer-events: none;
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

  // Regex safety validation to prevent ReDoS attacks
  function isRegexSafe(patternString) {
    // Reject patterns with excessive quantifiers or nested groups
    const dangerousPatterns = [
      /(\*|\+|\{[0-9,]+\}){2,}/,  // Nested quantifiers like (a+)+
      /\(\?\=/,  // Lookaheads can cause performance issues
      /\(\?<=/,  // Positive lookbehinds
      /\(\?<!/,  // Negative lookbehinds
      /\{[0-9]{4,}\}/,  // Large quantifiers like {10000}
      /(\(.*){3,}/,  // Multiple nested groups
      /(\[.*\*.*\].*){2,}/  // Nested character classes with quantifiers
    ];

    if (dangerousPatterns.some(p => p.test(patternString))) {
      console.warn('[BLUR] Pattern rejected - contains dangerous constructs');
      return false;
    }

    // Test execution time with multiple diverse inputs
    try {
      const regex = new RegExp(patternString);
      const testInputs = [
        'a'.repeat(1000),  // Simple repetition
        'abc123'.repeat(150),  // Mixed alphanumeric
        'x'.repeat(500) + 'y'.repeat(500),  // Different chars
        '\u00A0\u00A1\u00A2'.repeat(300),  // Unicode characters
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaa!'.repeat(30)  // Adversarial input
      ];

      for (const testString of testInputs) {
        const startTime = performance.now();
        regex.test(testString);
        const duration = performance.now() - startTime;

        // Reject if takes more than 30ms on any test
        if (duration >= 30) {
          console.warn(`[BLUR] Pattern rejected - execution took ${duration}ms`);
          return false;
        }
      }

      return true;
    } catch (e) {
      console.error('[BLUR] Pattern validation error:', e);
      return false;
    }
  }

  function getAllMatches(text) {
    const allMatches = [];
    const MAX_ITERATIONS = 10000; // Safety limit for regex matching

    // Check patterns from BLUR_PROFILES
    const enabledPatterns = [];
    Object.values(BLUR_PROFILES).forEach(category => {
      Object.entries(category.profiles).forEach(([patternId, pattern]) => {
        // Check if this pattern is enabled in settings
        if (settings[patternId] !== true) return;
        enabledPatterns.push(patternId);

        const regex = new RegExp(pattern.pattern.source, pattern.pattern.flags);
        let match;
        let lastIndex = -1;
        let iterations = 0;

        while ((match = regex.exec(text)) !== null) {
          // Detect infinite loop on zero-length matches
          if (match.index === lastIndex) {
            console.warn(`[BLUR] Pattern ${patternId} matched zero-length string, stopping`);
            break;
          }

          // Safety check for iterations
          if (++iterations > MAX_ITERATIONS) {
            console.error(`[BLUR] Pattern ${patternId} exceeded max iterations`);
            break;
          }

          allMatches.push({
            type: patternId,
            text: match[0],
            index: match.index
          });

          lastIndex = match.index;

          // Manually advance if zero-length match
          if (match[0].length === 0) {
            regex.lastIndex++;
          }
        }
      });
    });

    // Custom patterns from settings
    if (settings.customPatterns && Array.isArray(settings.customPatterns)) {
      settings.customPatterns.forEach(customPattern => {
        if (!customPattern.enabled || !customPattern.pattern) return;

        // Validate pattern safety
        if (!isRegexSafe(customPattern.pattern)) {
          console.error('[BLUR] Unsafe custom pattern rejected:', customPattern.pattern);
          return;
        }

        try {
          const regex = new RegExp(customPattern.pattern, 'gi');
          let match;
          let lastIndex = -1;
          let iterations = 0;

          while ((match = regex.exec(text)) !== null) {
            // Detect infinite loop on zero-length matches
            if (match.index === lastIndex) {
              console.warn('[BLUR] Custom pattern matched zero-length string, stopping');
              break;
            }

            // Safety check for iterations
            if (++iterations > MAX_ITERATIONS) {
              console.error('[BLUR] Custom pattern exceeded max iterations');
              break;
            }

            allMatches.push({
              type: 'custom',
              text: match[0],
              index: match.index
            });

            lastIndex = match.index;

            // Manually advance if zero-length match
            if (match[0].length === 0) {
              regex.lastIndex++;
            }
          }
        } catch (e) {
          console.error('[BLUR] Invalid custom pattern:', customPattern.pattern, e);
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

    if (enabledPatterns.length === 0) {
      console.log('[BLUR] No patterns enabled in settings!', settings);
    }

    return resolvedMatches;
  }

  function blurSensitiveInfo(rootNode, skipFlagCheck = false) {
    if (!rootNode) return;

    // Skip if we're currently processing blurs to prevent duplication
    // Unless skipFlagCheck is true (called from observer which manages the flag)
    if (!skipFlagCheck && isProcessingBlurs) {
      return;
    }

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
      // Always queue mutations for batched processing
      pendingMutations.push(...mutations);

      // Queue mutations if we're currently processing blurs
      if (isProcessingBlurs) {
        return;
      }

      // Throttle processing to avoid excessive CPU usage
      if (observerTimeout) {
        // Mutations already queued, will be processed when timeout fires
        return;
      }

      observerTimeout = setTimeout(() => {
        observerTimeout = null;

        // Check again if processing in case it changed
        if (isProcessingBlurs) {
          // Will be processed when flag clears
          return;
        }

        // Process all queued mutations
        const allMutations = pendingMutations.slice();
        pendingMutations = [];

        // Batch process all mutations
        const nodesToProcess = new Set();

        allMutations.forEach(mutation => {
          if (mutation.type === 'childList') {
            mutation.addedNodes.forEach(node => {
              if (node.nodeType === Node.ELEMENT_NODE) {
                // Skip toolbar and blur zones
                if (node.classList?.contains('blur-toolbar') ||
                    node.classList?.contains('blur-zone') ||
                    node.closest('.blur-toolbar')) {
                  return;
                }
                nodesToProcess.add(node);
              } else if (node.nodeType === Node.TEXT_NODE) {
                if (isValidTextNode(node) && !processedNodes.has(node)) {
                  const parent = node.parentElement;
                  if (parent) {
                    nodesToProcess.add(parent);
                  }
                }
              }
            });
          } else if (mutation.type === 'characterData') {
            // Text content changed - process parent element
            const textNode = mutation.target;
            if (textNode.nodeType === Node.TEXT_NODE && isValidTextNode(textNode)) {
              const parent = textNode.parentElement;
              if (parent && !parent.closest('.blur-toolbar, .blur-zone')) {
                nodesToProcess.add(parent);
              }
            }
          }
        });

        // Process batched nodes
        nodesToProcess.forEach(node => {
          blurSensitiveInfo(node, true); // Skip flag check - observer manages the flag
        });
      }, OBSERVER_THROTTLE_MS);
    });

    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      characterDataOldValue: false
    });
  }

  function removeAllBlurs() {
    // Set processing flag to prevent observer interference
    setProcessingFlag(true);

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
      setProcessingFlag(false);
    }
  }

  function reapplyBlurs() {
    // Set processing flag for atomic operation
    setProcessingFlag(true);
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
          setProcessingFlag(false);

          if (mutationObserver) {
            mutationObserver.observe(document.body, {
              childList: true,
              subtree: true,
              characterData: true,
              characterDataOldValue: false
            });
          }
        }
      });
    } catch (error) {
      console.error('[BLUR] Error during reapply operation:', error);
      // Ensure flag is cleared even on error
      setProcessingFlag(false);

      // Re-enable observer
      if (mutationObserver) {
        mutationObserver.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
          characterDataOldValue: false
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

    // Send to background script to save and broadcast
    // This avoids "context invalid" errors in content script
    SafeChrome.runtime.sendMessage({
      action: 'syncPowerState',
      powerState: globalPowerState
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.warn('[BLUR] Error syncing power state:', chrome.runtime.lastError.message);
      } else {
        console.log('[BLUR] Power state synced:', globalPowerState);
      }
    });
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
    // Create banner with icon
    const banner = document.createElement('div');
    banner.className = 'blur-banner';
    const iconImg = document.createElement('img');
    iconImg.src = chrome.runtime.getURL('icon-32.png');
    iconImg.style.width = '20px';
    iconImg.style.height = '20px';
    iconImg.style.display = 'block';
    banner.appendChild(iconImg);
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
      <button id="zoneDrawBtn" title="Draw Blur Zone">⬚</button>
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

    // Constrain toolbar within viewport on resize
    window.addEventListener('resize', () => {
      constrainToolbarPosition(toolbar);
    });
  }

  function constrainToolbarPosition(toolbar) {
    if (!toolbar || toolbar.classList.contains('hidden')) return;

    const rect = toolbar.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // Get current computed position
    const style = window.getComputedStyle(toolbar);
    let left = parseInt(style.left) || rect.left;
    let top = parseInt(style.top) || rect.top;

    // If using transform (default centered position), don't constrain
    if (style.transform !== 'none' && style.left === 'auto') {
      return;
    }

    // Constrain horizontal position
    if (left < 0) {
      toolbar.style.left = '0px';
    } else if (left + rect.width > viewportWidth) {
      toolbar.style.left = `${viewportWidth - rect.width}px`;
    }

    // Constrain vertical position
    if (top < 0) {
      toolbar.style.top = '0px';
    } else if (top + rect.height > viewportHeight) {
      toolbar.style.top = `${viewportHeight - rect.height}px`;
    }
  }

  function updatePowerButtonState() {
    const blurCount = document.querySelectorAll('.blur-item, .unblurred-item').length;
    const blurredCount = document.querySelectorAll('.blur-item').length;
    const countElement = document.querySelector('.blur-count');
    const powerBtn = document.querySelector('.power-btn');


    if (countElement) {
      countElement.textContent = blurCount;
    }

    // Apply power state to all blur items
    if (blursHidden) {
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

    // Update button visual state based on power state
    if (powerBtn) {
      if (blursHidden) {
        // Power is off - show red state
        powerBtn.classList.add('all-hidden');
      } else {
        // Power is on - show green state
        powerBtn.classList.remove('all-hidden');
      }
    }
  }

  function preventClick(e) {
    if (!e.target.closest('.blur-toolbar')) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      return false;
    }
  }

  function toggleElementPicker() {
    const btn = document.querySelector('#elementPickerBtn');
    if (btn.classList.contains('active')) {
      btn.classList.remove('active');
      document.removeEventListener('mouseover', highlightElement);
      document.removeEventListener('mouseout', removeHighlight);
      document.removeEventListener('click', selectElement, true);
      document.removeEventListener('mousedown', preventClick, true);
      document.removeEventListener('mouseup', preventClick, true);
      document.removeEventListener('pointerdown', preventClick, true);
      document.removeEventListener('pointerup', preventClick, true);
      document.removeEventListener('touchstart', preventClick, true);
      document.removeEventListener('touchend', preventClick, true);
      document.querySelectorAll('.blur-highlight').forEach(el => {
        el.classList.remove('blur-highlight');
      });
    } else {
      btn.classList.add('active');
      document.addEventListener('mouseover', highlightElement);
      document.addEventListener('mouseout', removeHighlight);
      // Prevent ALL interaction events in capture phase to completely block clicks/navigation
      document.addEventListener('mousedown', preventClick, true);
      document.addEventListener('mouseup', preventClick, true);
      document.addEventListener('pointerdown', preventClick, true);
      document.addEventListener('pointerup', preventClick, true);
      document.addEventListener('touchstart', preventClick, true);
      document.addEventListener('touchend', preventClick, true);
      document.addEventListener('click', selectElement, true);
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
      // Prevent ALL click behavior - must be first
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      const element = e.target;
      element.classList.remove('blur-highlight');

      // Generate a stable CSS selector to use as the Map key
      const selector = generateElementSelector(element);

      if (customBlurs.has(selector)) {
        // Remove blur
        element.classList.remove('custom-blur-element');
        element.style.filter = '';
        customBlurs.delete(selector);
      } else {
        // Add blur
        element.classList.add('custom-blur-element');
        element.style.filter = `blur(${blurIntensity}px)`;

        const removeBlurHandler = function(e) {
          e.stopPropagation();
          e.stopImmediatePropagation();
          e.preventDefault();
          const selector = generateElementSelector(this);
          customBlurs.delete(selector);
          this.classList.remove('custom-blur-element');
          this.style.filter = '';
          this.removeEventListener('click', removeBlurHandler, true);
          checkIfAllBlursRemoved();
          saveConfigForCurrentSite();
          return false;
        };

        // Use capture phase to intercept clicks before page handlers
        element.addEventListener('click', removeBlurHandler, true);
        customBlurs.set(selector, { element, intensity: blurIntensity });
      }

      saveConfigForCurrentSite();
      toggleElementPicker();
      return false;
    }
  }

  function generateElementSelector(element) {
    // Generate a CSS selector for the element (used as Map key for session)
    // Priority: ID > classes > nth-of-type
    let selector = element.tagName.toLowerCase();

    if (element.id) {
      selector += `#${element.id}`;
    } else {
      // Filter out dynamic/temporary classes
      const stableClasses = Array.from(element.classList).filter(cls =>
        cls &&
        cls !== 'custom-blur-element' &&
        cls !== 'blur-highlight' &&
        cls !== 'power-off'
      );

      if (stableClasses.length > 0) {
        selector += '.' + stableClasses.join('.');
      } else {
        // Fallback: use nth-of-type for position-based selection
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
    }

    return selector;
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
        // Switch to absolute (pinned to document)
        const rect = zone.getBoundingClientRect();
        zone.style.position = 'absolute';
        // Convert fixed position to absolute (add scroll offset)
        zone.style.left = (rect.left + window.scrollX) + 'px';
        zone.style.top = (rect.top + window.scrollY) + 'px';
        // Update zoneData coordinates
        zoneData.left = rect.left + window.scrollX;
        zoneData.top = rect.top + window.scrollY;
        pinBtn.textContent = 'Unpin';
      } else {
        // Switch to fixed (pinned to viewport)
        const rect = zone.getBoundingClientRect();
        zone.style.position = 'fixed';
        // Convert absolute position to fixed (subtract scroll offset)
        zone.style.left = rect.left + 'px';
        zone.style.top = rect.top + 'px';
        // Update zoneData coordinates
        zoneData.left = rect.left;
        zoneData.top = rect.top;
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
    // Manual exceptions are no longer persisted - return empty array
    return [];
  }


  function serializeCustomBlurs() {
    // Serialize custom blurs for persistence
    const serialized = [];
    customBlurs.forEach((data, selector) => {
      serialized.push({
        selector: selector,
        intensity: data.intensity
      });
    });
    return serialized;
  }

  function serializeBlurZones() {
    // Serialize blur zones for persistence
    return blurZones.map(zone => ({
      left: zone.left,
      top: zone.top,
      width: zone.width,
      height: zone.height,
      intensity: zone.intensity,
      pinned: zone.pinned
    }));
  }

  function saveConfigNow() {
    const domain = getDomain();
    const config = {
      manualExceptions: serializeManualExceptions(),
      customBlurs: serializeCustomBlurs(),
      blurZones: serializeBlurZones(),
      toolbarVisible: toolbarVisible,
      lastUpdated: Date.now()
    };

    console.log('[BLUR] Saving config for domain:', domain, config);

    SafeChrome.storage.local.get(['siteConfigs'], (result) => {
      if (chrome.runtime.lastError) {
        console.warn('Error getting storage:', chrome.runtime.lastError);
        return;
      }

      let siteConfigs = result.siteConfigs || {};

      // Implement LRU eviction to prevent storage quota exceeded
      const maxSites = 100;
      const sites = Object.entries(siteConfigs);

      if (sites.length >= maxSites) {
        console.log('[BLUR] Site config limit reached, performing LRU eviction');

        // Sort by lastUpdated timestamp (oldest first)
        sites.sort((a, b) => (a[1].lastUpdated || 0) - (b[1].lastUpdated || 0));

        // Remove oldest 20% of sites
        const toRemove = Math.floor(maxSites * 0.2);
        const newSiteConfigs = {};

        // Keep newest 80% + current site
        for (let i = toRemove; i < sites.length; i++) {
          newSiteConfigs[sites[i][0]] = sites[i][1];
        }

        siteConfigs = newSiteConfigs;
        console.log(`[BLUR] Evicted ${toRemove} oldest site configs`);
      }

      // Add current site config
      siteConfigs[domain] = config;

      SafeChrome.storage.local.set({ siteConfigs }, () => {
        if (chrome.runtime.lastError) {
          // Check for quota exceeded error
          if (chrome.runtime.lastError.message && chrome.runtime.lastError.message.includes('QUOTA')) {
            console.error('[BLUR] Storage quota exceeded! Attempting graceful recovery...');

            // Strategy 1: Remove oldest 50% instead of all
            const sortedSites = Object.entries(siteConfigs)
              .sort((a, b) => (a[1].lastUpdated || 0) - (b[1].lastUpdated || 0));

            const keepCount = Math.max(Math.floor(sortedSites.length / 2), 1);
            const reducedConfigs = {};

            // Keep newest 50% + current site
            for (let i = sortedSites.length - keepCount; i < sortedSites.length; i++) {
              reducedConfigs[sortedSites[i][0]] = sortedSites[i][1];
            }
            reducedConfigs[domain] = config;

            SafeChrome.storage.local.set({ siteConfigs: reducedConfigs }, () => {
              if (chrome.runtime.lastError && chrome.runtime.lastError.message.includes('QUOTA')) {
                console.warn('[BLUR] Still over quota, trying minimal data strategy...');

                // Strategy 2: Keep only essential data
                const minimalConfigs = {};
                Object.entries(reducedConfigs).forEach(([site, cfg]) => {
                  minimalConfigs[site] = {
                    manualExceptions: cfg.manualExceptions || [],
                    blurZones: cfg.blurZones || [],
                    lastUpdated: cfg.lastUpdated
                  };
                });

                SafeChrome.storage.local.set({ siteConfigs: minimalConfigs }, () => {
                  if (chrome.runtime.lastError && chrome.runtime.lastError.message.includes('QUOTA')) {
                    console.error('[BLUR] CRITICAL: Unable to save, keeping only current site');
                    // Strategy 3: Last resort - current site only
                    SafeChrome.storage.local.set({
                      siteConfigs: { [domain]: config },
                      quotaWarningShown: false
                    }, () => {
                      console.log('[BLUR] Emergency cleanup: kept only current site');
                    });
                  } else {
                    console.log(`[BLUR] Saved with minimal data: ${Object.keys(minimalConfigs).length} sites`);
                  }
                });
              } else {
                console.log(`[BLUR] Successfully reduced storage to ${Object.keys(reducedConfigs).length} sites`);
              }
            });
          } else {
            console.warn('Error saving config:', chrome.runtime.lastError);
          }
        } else {
          console.log('Config saved for', domain);
        }
      });
    });
  }

  function loadConfigForCurrentSite(callback) {
    const domain = getDomain();

    SafeChrome.storage.local.get(['siteConfigs'], (result) => {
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

      // Manual exceptions are no longer persisted - skip loading
      // (They only last for the current page session)

      // Restore custom blurs
      if (config.customBlurs && config.customBlurs.length > 0) {
        console.log('[BLUR] Restoring custom blurs:', config.customBlurs);
        config.customBlurs.forEach(blur => {
          const element = document.querySelector(blur.selector);
          if (element) {
            element.classList.add('custom-blur-element');
            element.style.filter = `blur(${blur.intensity}px)`;
            customBlurs.set(blur.selector, { element, intensity: blur.intensity });

            // Add click handler to remove blur
            const removeBlurHandler = function(e) {
              e.stopPropagation();
              e.stopImmediatePropagation();
              e.preventDefault();
              const selector = generateElementSelector(this);
              customBlurs.delete(selector);
              this.classList.remove('custom-blur-element');
              this.style.filter = '';
              this.removeEventListener('click', removeBlurHandler, true);
              checkIfAllBlursRemoved();
              saveConfigForCurrentSite();
              return false;
            };
            element.addEventListener('click', removeBlurHandler, true);
          }
        });
      }

      // Restore blur zones
      if (config.blurZones && config.blurZones.length > 0) {
        console.log('[BLUR] Restoring blur zones:', config.blurZones);
        config.blurZones.forEach(zoneData => {
          createBlurZone(zoneData.left, zoneData.top, zoneData.width, zoneData.height, zoneData.intensity, zoneData.pinned);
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
  }

async function init() {
    injectStyles();
    createToolbar();

    // Check if extension context is still valid
    if (!chrome.runtime || !chrome.runtime.id) {
      console.warn('Extension context invalidated during init');
      // Still apply basic functionality without storage
      settings = getDefaultSettings();
      blurSensitiveInfo(document.body);
      setupObserver();
      return;
    }

    // Load settings from storage using Promises for proper sequencing
    const data = await new Promise((resolve) => {
      SafeChrome.storage.sync.get(['patternSettings', 'globalPowerState', 'toolbarEnabled', 'customPatterns'], resolve);
    });

    if (chrome.runtime.lastError) {
      console.warn('Error loading settings:', chrome.runtime.lastError);
      settings = getDefaultSettings();
      blursHidden = false;
    } else {
      settings = data.patternSettings || getDefaultSettings();
      // Add custom patterns to settings
      settings.customPatterns = data.customPatterns || [];
      // globalPowerState: true = enabled, false = disabled, undefined = enabled (default)
      blursHidden = data.globalPowerState === false;

      // Apply toolbar visibility setting (default to true if not set)
      const toolbarEnabled = data.toolbarEnabled !== false;
      if (!toolbarEnabled) {
        hideToolbar();
      }
    }


    // Load site config with Promise
    await new Promise((resolve) => {
      loadConfigForCurrentSite(resolve);
    });

    // Do initial blur scan BEFORE setting processing flag
    blurSensitiveInfo(document.body);

    // Small delay to ensure DOM mutations are complete
    await new Promise(resolve => setTimeout(resolve, 50));

    // Apply power state after all blurs are created
    updatePowerButtonState();

    // Setup observer for future mutations
    setupObserver();
  }

  // Store the listener so we can remove it
  let messageListener = null;

  function setupMessageListener() {
    // Remove old listener if it exists
    if (messageListener && chrome.runtime && chrome.runtime.onMessage) {
      try {
        chrome.runtime.onMessage.removeListener(messageListener);
      } catch (e) {
        console.debug('[BLUR] Could not remove old listener:', e);
      }
    }

    // Create new listener
    messageListener = (request, sender, sendResponse) => {
      // Check if shutting down
      if (isShuttingDown) {
        console.debug('[BLUR] Ignoring message during shutdown');
        return false;
      }

      // Check if extension context is still valid
      if (!SafeChrome.isValid()) {
        console.warn('Extension context invalidated in message listener');
        return false;
      }

      // Validate message structure
      if (!request || typeof request !== 'object' || typeof request.action !== 'string') {
        console.warn('[BLUR] Invalid message format');
        return false;
      }

      try {
        if (request.action === 'updateSettings') {
          // Validate settings object
          if (!request.settings || typeof request.settings !== 'object') {
            console.warn('[BLUR] Invalid settings object');
            return false;
          }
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
        } else if (request.action === 'setToolbarVisibility') {
          // Set toolbar visibility based on setting
          if (request.visible) {
            showToolbar();
          } else {
            hideToolbar();
          }
          sendResponse({ success: true });
          return true;
        } else if (request.action === 'getToolbarState') {
          sendResponse({ toolbarVisible: toolbarVisible });
          return true;
        } else if (request.action === 'powerStateChanged') {
          // Validate powerState parameter
          if (typeof request.powerState !== 'boolean') {
            console.warn('[BLUR] Invalid powerState type');
            return false;
          }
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
    };

    // Register the listener
    if (chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(messageListener);
    }
  }

  // Cleanup on page unload to prevent memory leaks
  window.addEventListener('beforeunload', () => {
    // Set shutdown flag to prevent new operations
    isShuttingDown = true;

    // Stop mutation observer
    if (mutationObserver) {
      mutationObserver.disconnect();
    }

    // Remove message listener
    if (messageListener && chrome.runtime && chrome.runtime.onMessage) {
      try {
        chrome.runtime.onMessage.removeListener(messageListener);
      } catch (e) {
        // Extension might be invalidated
      }
    }
  });

  // Initialize
  if (document.body) {
    init();
    setupMessageListener();
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      init();
      setupMessageListener();
    });
  }
})();