(function() {
  'use strict';

  const BLUR_PROFILES = {
    personalIdentifiers: {
      label: "Personal Identifiers",
      icon: "🔍",
      order: 1,
      profiles: {
        phone: {
          id: "phone",
          name: "Phone Numbers",
          pattern: /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\d{3}[-.\s]\d{3}[-.\s]\d{4}|\(\d{3}\)\s?\d{3}[-.\s]\d{4}/g,
          defaultEnabled: true
        },
        ssn: {
          id: "ssn",
          name: "Social Security Numbers",
          pattern: /\b\d{3}-\d{2}-\d{4}\b/g,
          defaultEnabled: true
        },
        passport: {
          id: "passport",
          name: "Passport Numbers",
          pattern: /\b[A-Z]{1,2}\d{6,9}\b/g,
          defaultEnabled: false
        },
        driversLicense: {
          id: "driversLicense",
          name: "Driver's License Numbers",
          pattern: /\b[A-Z]{1,2}\d{5,8}\b|\b\d{7,9}\b/g,
          defaultEnabled: false
        },
        dateOfBirth: {
          id: "dateOfBirth",
          name: "Dates of Birth",
          pattern: /\b(?:0?[1-9]|1[0-2])\/(?:0?[1-9]|[12]\d|3[01])\/(?:19|20)\d{2}\b|\b(?:19|20)\d{2}-(?:0?[1-9]|1[0-2])-(?:0?[1-9]|[12]\d|3[01])\b/g,
          defaultEnabled: false
        }
      }
    },
    financial: {
      label: "Financial",
      icon: "💰",
      order: 2,
      profiles: {
        creditCard: {
          id: "creditCard",
          name: "Credit Card Numbers",
          pattern: /\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b|\b\d{4}[-\s]?\d{6}[-\s]?\d{5}\b/g,
          defaultEnabled: true
        },
        dollar: {
          id: "dollar",
          name: "Dollar Amounts",
          pattern: /\$\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\$\d+(?:\.\d{2})?/g,
          defaultEnabled: true
        },
        bankAccount: {
          id: "bankAccount",
          name: "Bank Account Numbers",
          pattern: /\b\d{8,17}\b/g,
          defaultEnabled: false
        },
        routingNumber: {
          id: "routingNumber",
          name: "Routing Numbers",
          pattern: /\b\d{9}\b/g,
          defaultEnabled: false
        },
        iban: {
          id: "iban",
          name: "IBAN Numbers",
          pattern: /\b[A-Z]{2}\d{2}[A-Z0-9]{1,30}\b/g,
          defaultEnabled: false
        },
        bitcoin: {
          id: "bitcoin",
          name: "Bitcoin Addresses",
          pattern: /\b[13][a-km-zA-HJ-NP-Z1-9]{25,34}\b|bc1[a-z0-9]{39,87}\b/g,
          defaultEnabled: false
        }
      }
    },
    communication: {
      label: "Communication",
      icon: "📧",
      order: 3,
      profiles: {
        email: {
          id: "email",
          name: "Email Addresses",
          pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
          defaultEnabled: true
        },
        url: {
          id: "url",
          name: "URLs",
          pattern: /https?:\/\/(?:www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b(?:[-a-zA-Z0-9()@:%_\+.~#?&\/=]*)/g,
          defaultEnabled: false
        },
        ipAddress: {
          id: "ipAddress",
          name: "IP Addresses",
          pattern: /\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b/g,
          defaultEnabled: false
        },
        macAddress: {
          id: "macAddress",
          name: "MAC Addresses",
          pattern: /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g,
          defaultEnabled: false
        }
      }
    },
    security: {
      label: "Security & Authentication",
      icon: "🔐",
      order: 4,
      profiles: {
        apiKey: {
          id: "apiKey",
          name: "API Keys",
          pattern: /\b(?:api[_-]?key|apikey)[:\s=]["']?([a-zA-Z0-9_\-]{20,})/gi,
          defaultEnabled: false
        },
        jwtToken: {
          id: "jwtToken",
          name: "JWT Tokens",
          pattern: /\beyJ[a-zA-Z0-9_-]*\.eyJ[a-zA-Z0-9_-]*\.[a-zA-Z0-9_-]*\b/g,
          defaultEnabled: false
        },
        uuid: {
          id: "uuid",
          name: "UUIDs",
          pattern: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
          defaultEnabled: false
        }
      }
    },
    healthcare: {
      label: "Healthcare",
      icon: "🏥",
      order: 5,
      profiles: {
        medicalRecord: {
          id: "medicalRecord",
          name: "Medical Record Numbers",
          pattern: /\b(?:MRN|MR|Medical Record)[:\s#]?\d{6,10}\b/gi,
          defaultEnabled: false
        },
        insuranceId: {
          id: "insuranceId",
          name: "Insurance ID Numbers",
          pattern: /\b[A-Z]{3}\d{9,12}\b/g,
          defaultEnabled: false
        }
      }
    },
    vehicle: {
      label: "Vehicle & Transportation",
      icon: "🚗",
      order: 6,
      profiles: {
        vin: {
          id: "vin",
          name: "VIN Numbers",
          pattern: /\b[A-HJ-NPR-Z0-9]{17}\b/g,
          defaultEnabled: false
        },
        licensePlate: {
          id: "licensePlate",
          name: "License Plates",
          pattern: /\b[A-Z0-9]{2,3}[-\s]?[A-Z0-9]{3,4}\b/g,
          defaultEnabled: false
        }
      }
    }
  };

  function getDefaultSettings() {
    const settings = {};
    Object.values(BLUR_PROFILES).forEach(category => {
      Object.entries(category.profiles).forEach(([id, profile]) => {
        settings[id] = profile.defaultEnabled;
      });
    });
    return settings;
  }

  function getProfileById(profileId) {
    for (const category of Object.values(BLUR_PROFILES)) {
      if (category.profiles[profileId]) {
        return category.profiles[profileId];
      }
    }
    return null;
  }

  let settings = getDefaultSettings();

  let processedNodes = new WeakSet();
  let blursHidden = false;
  let customBlurs = new Map();
  let blurZones = [];
  let manualExceptions = new Map();
  let blurIntensity = 5;
  let pickerActive = false;
  let zoneDrawingActive = false;
  let toolbar = null;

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
      }
      .blur-toolbar {
        position: fixed;
        top: 20px;
        right: 20px;
        background: white;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        padding: 12px 16px;
        z-index: 999999;
        display: flex;
        align-items: center;
        gap: 12px;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        cursor: move;
        user-select: none;
        transition: opacity 0.3s, transform 0.3s;
      }
      .blur-toolbar.hidden {
        opacity: 0;
        transform: translateX(20px);
        pointer-events: none;
      }
      .blur-toolbar.dragging {
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
      }
      .blur-toolbar-btn {
        background: #007bff;
        color: white;
        border: none;
        border-radius: 6px;
        padding: 8px 12px;
        font-size: 16px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s;
        min-width: 36px;
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .blur-toolbar-btn:hover {
        background: #0056b3;
      }
      .blur-toolbar-btn.active {
        background: #28a745;
      }
      .blur-toolbar-btn.power-off {
        background: #dc3545;
      }
      .blur-toolbar-btn.power-off:hover {
        background: #c82333;
      }
      .blur-toolbar-btn.close-btn {
        background: #6c757d;
      }
      .blur-toolbar-btn.close-btn:hover {
        background: #5a6268;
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
      .blur-intensity-label {
        font-size: 13px;
        color: #666;
        font-weight: 500;
      }
      .blur-intensity-slider {
        width: 150px;
        cursor: pointer;
      }
      .blur-intensity-value {
        font-size: 13px;
        color: #333;
        font-weight: 600;
        min-width: 35px;
        text-align: right;
      }
      .profile-badge {
        font-size: 16px;
        padding: 6px 10px;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        border-radius: 6px;
        cursor: help;
        user-select: none;
      }
      .element-highlight {
        outline: 3px solid #007bff !important;
        outline-offset: 2px;
        cursor: crosshair !important;
        animation: borderSnap 0.2s cubic-bezier(0.34, 1, 0.64, 1);
      }
      @keyframes borderSnap {
        0% {
          outline-width: 0px;
          outline-offset: 8px;
          opacity: 0;
        }
        50% {
          outline-width: 4px;
        }
        100% {
          outline-width: 3px;
          outline-offset: 2px;
          opacity: 1;
        }
      }
      .custom-blur-element {
        transition: filter 0.2s;
      }
      .zone-drawing-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        cursor: crosshair;
        z-index: 999998;
      }
      .zone-selection-box {
        position: fixed;
        border: 2px dashed #007bff;
        background: rgba(0, 123, 255, 0.1);
        pointer-events: none;
        z-index: 999998;
      }
      .blur-zone {
        position: absolute;
        background: rgba(200, 200, 200, 0.3);
        backdrop-filter: blur(var(--zone-blur-intensity, 10px));
        cursor: pointer;
        transition: backdrop-filter 0.2s, outline 0.2s;
        z-index: 999998;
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
        z-index: 999999;
      }
      .zone-toolbar.visible {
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
    `;
    document.head.appendChild(style);
  }

  function isValidTextNode(node) {
    if (!node || node.nodeType !== Node.TEXT_NODE) return false;

    const parent = node.parentElement;
    if (!parent) return false;

    const tagName = parent.tagName.toLowerCase();
    if (['script', 'style', 'noscript', 'iframe'].includes(tagName)) return false;
    if (parent.classList.contains('blur-item')) return false;
    if (parent.closest('.blur-toolbar') || parent.closest('.blur-banner') || parent.closest('.blur-zone')) return false;

    return true;
  }

  function getAllMatches(text) {
    const allMatches = [];

    // Built-in patterns
    Object.values(BLUR_PROFILES).forEach(category => {
      Object.entries(category.profiles).forEach(([profileId, profile]) => {
        if (!settings[profileId]) return;

        const regex = new RegExp(profile.pattern.source, profile.pattern.flags);
        let match;
        while ((match = regex.exec(text)) !== null) {
          allMatches.push({
            type: profileId,
            text: match[0],
            index: match.index
          });
        }
      });
    });

    // Custom patterns from active profile
    if (settings.customPatterns && Array.isArray(settings.customPatterns)) {
      settings.customPatterns.forEach(customPattern => {
        if (!customPattern.enabled || !customPattern.pattern) return;

        try {
          const regex = new RegExp(customPattern.pattern, customPattern.flags || 'g');
          let match;
          while ((match = regex.exec(text)) !== null) {
            allMatches.push({
              type: `custom-${customPattern.name}`,
              text: match[0],
              index: match.index
            });
          }
        } catch (error) {
          console.warn(`Invalid custom pattern "${customPattern.name}":`, error);
        }
      });
    }

    allMatches.sort((a, b) => a.index - b.index);

    const nonOverlapping = [];
    let lastEnd = -1;

    allMatches.forEach(match => {
      if (match.index >= lastEnd) {
        nonOverlapping.push(match);
        lastEnd = match.index + match.text.length;
      }
    });

    return nonOverlapping;
  }

  function blurSensitiveInfo(rootNode) {
    if (!rootNode || !rootNode.nodeType) return;

    const walker = document.createTreeWalker(
      rootNode,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function(node) {
          return isValidTextNode(node) && !processedNodes.has(node)
            ? NodeFilter.FILTER_ACCEPT
            : NodeFilter.FILTER_REJECT;
        }
      }
    );

    const nodesToProcess = [];
    let node;
    while (node = walker.nextNode()) {
      const matches = getAllMatches(node.textContent);
      if (matches.length > 0) {
        nodesToProcess.push({ node, matches });
      }
    }

    nodesToProcess.forEach(({ node: textNode, matches }) => {
      processedNodes.add(textNode);
      const text = textNode.textContent;
      const fragment = document.createDocumentFragment();
      let lastIndex = 0;

      matches.forEach(match => {
        if (match.index > lastIndex) {
          fragment.appendChild(
            document.createTextNode(text.slice(lastIndex, match.index))
          );
        }

        const span = document.createElement('span');
        span.textContent = match.text;
        span.dataset.type = match.type;
        span.dataset.blurrable = 'true';

        const exceptionAction = getManualExceptionAction(match.text, match.type);
        if (exceptionAction === 'unblur') {
          span.className = 'unblurred-item';
          span.style.filter = 'none';
          span.style.cursor = 'default';
        } else {
          span.className = 'blur-item';
          span.style.filter = `blur(${blurIntensity}px)`;
        }

        span.addEventListener('click', function(e) {
          e.stopPropagation();
          const text = this.textContent;
          const type = this.dataset.type;

          if (this.classList.contains('blur-item')) {
            e.preventDefault();
            this.style.filter = 'none';
            this.style.cursor = 'default';
            this.classList.remove('blur-item');
            this.classList.add('unblurred-item');
            addManualException(text, type, 'unblur');
            checkIfAllBlursRemoved();
          } else {
            this.style.filter = `blur(${blurIntensity}px)`;
            this.style.cursor = 'pointer';
            this.classList.remove('unblurred-item');
            this.classList.add('blur-item');
            const key = getExceptionKey(text, type);
            manualExceptions.delete(key);
            saveConfigNow();
            checkIfAllBlursRemoved();
          }
        });

        fragment.appendChild(span);
        lastIndex = match.index + match.text.length;
      });

      if (lastIndex < text.length) {
        fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
      }

      textNode.parentNode.replaceChild(fragment, textNode);
    });
  }

  function setupObserver() {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            if (node.classList && (node.classList.contains('blur-toolbar') ||
                node.classList.contains('blur-banner') ||
                node.classList.contains('blur-zone') ||
                node.classList.contains('zone-drawing-overlay') ||
                node.classList.contains('zone-selection-box'))) {
              return;
            }
            blurSensitiveInfo(node);
          } else if (node.nodeType === Node.TEXT_NODE && node.parentElement) {
            const parent = node.parentElement;
            if (parent.closest('.blur-toolbar') ||
                parent.closest('.blur-banner') ||
                parent.closest('.blur-zone')) {
              return;
            }
            blurSensitiveInfo(node.parentElement);
          }
        });
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  function removeAllBlurs() {
    const blurSpans = document.querySelectorAll('.blur-item, .unblurred-item');
    blurSpans.forEach(span => {
      const textNode = document.createTextNode(span.textContent);
      span.parentNode.replaceChild(textNode, span);
    });
  }

  function reapplyBlurs() {
    removeAllBlurs();

    document.querySelectorAll('.custom-blur-element').forEach(el => {
      el.classList.remove('custom-blur-element');
      el.style.filter = '';
    });
    customBlurs.clear();

    document.querySelectorAll('.blur-zone').forEach(zone => zone.remove());
    blurZones = [];

    processedNodes = new WeakSet();

    loadConfigForCurrentSite(() => {
      blurSensitiveInfo(document.body);
    });
  }

  function toggleAllBlurs() {
    if (blursHidden) {
      document.querySelectorAll('.blur-item').forEach(el => {
        el.style.filter = `blur(${blurIntensity}px)`;
      });
      customBlurs.forEach((data, elementId) => {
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
      });
      customBlurs.forEach((data, elementId) => {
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
  }

  function createToolbar() {
    if (toolbar) return;

    const banner = document.createElement('div');
    banner.className = 'blur-banner';
    banner.textContent = 'Blur Toolbar';
    banner.title = 'Click to show/hide toolbar';
    document.body.appendChild(banner);

    toolbar = document.createElement('div');
    toolbar.className = 'blur-toolbar';
    toolbar.innerHTML = `
      <span class="profile-badge" id="profileBadge" title="Active Profile">⚙️</span>
      <button class="blur-toolbar-btn" id="powerBtn" title="Toggle all blurs on/off">⚡</button>
      <button class="blur-toolbar-btn" id="pickElementBtn" title="Pick an element to blur">🖱️</button>
      <button class="blur-toolbar-btn" id="drawZoneBtn" title="Draw a zone to blur">✏️</button>
      <span class="blur-intensity-label">Blur Intensity</span>
      <input type="range" class="blur-intensity-slider" id="blurIntensitySlider" min="1" max="20" value="${blurIntensity}" step="0.5">
      <span class="blur-intensity-value" id="blurIntensityValue">${blurIntensity}px</span>
      <button class="blur-toolbar-btn close-btn" id="closeToolbarBtn" title="Hide toolbar">✕</button>
    `;

    document.body.appendChild(toolbar);

    banner.addEventListener('click', () => {
      toolbar.classList.toggle('hidden');
    });

    const powerBtn = toolbar.querySelector('#powerBtn');
    const pickBtn = toolbar.querySelector('#pickElementBtn');
    const drawZoneBtn = toolbar.querySelector('#drawZoneBtn');
    const closeBtn = toolbar.querySelector('#closeToolbarBtn');
    const slider = toolbar.querySelector('#blurIntensitySlider');
    const valueDisplay = toolbar.querySelector('#blurIntensityValue');

    powerBtn.addEventListener('click', () => {
      toggleAllBlurs();
      updatePowerButtonState();
    });
    pickBtn.addEventListener('click', toggleElementPicker);
    drawZoneBtn.addEventListener('click', toggleZoneDrawing);
    closeBtn.addEventListener('click', () => {
      toolbar.classList.add('hidden');
    });

    slider.addEventListener('input', (e) => {
      blurIntensity = parseFloat(e.target.value);
      valueDisplay.textContent = `${blurIntensity}px`;
      // Always update intensity, but only apply if blurs are visible
      document.querySelectorAll('.blur-item').forEach(el => {
        if (el.style.filter && el.style.filter !== 'none') {
          el.style.filter = `blur(${blurIntensity}px)`;
        }
      });
      applyCustomBlurs();
      updateBlurZonesIntensity();
    });

    let isDragging = false;
    let currentX, currentY, initialX, initialY;

    toolbar.addEventListener('mousedown', (e) => {
      if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT') return;
      isDragging = true;
      toolbar.classList.add('dragging');
      initialX = e.clientX - (toolbar.offsetLeft || 0);
      initialY = e.clientY - (toolbar.offsetTop || 0);
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      e.preventDefault();
      currentX = e.clientX - initialX;
      currentY = e.clientY - initialY;
      toolbar.style.left = currentX + 'px';
      toolbar.style.top = currentY + 'px';
      toolbar.style.right = 'auto';
    });

    document.addEventListener('mouseup', () => {
      if (isDragging) {
        isDragging = false;
        toolbar.classList.remove('dragging');
      }
    });

    updatePowerButtonState();
  }

  function toggleElementPicker() {
    const pickBtn = document.getElementById('pickElementBtn');
    pickerActive = !pickerActive;

    if (pickerActive) {
      pickBtn.classList.add('active');
      document.body.style.cursor = 'crosshair';
      document.addEventListener('mouseover', highlightElement);
      document.addEventListener('mouseout', removeHighlight);
      document.addEventListener('click', selectElement, true);
    } else {
      pickBtn.classList.remove('active');
      document.body.style.cursor = '';
      document.removeEventListener('mouseover', highlightElement);
      document.removeEventListener('mouseout', removeHighlight);
      document.removeEventListener('click', selectElement, true);
    }
  }

  function highlightElement(e) {
    if (e.target.closest('.blur-toolbar')) return;
    if (e.target.classList.contains('blur-item')) return;
    if (e.target.classList.contains('custom-blur-element')) return;
    if (e.target.classList.contains('unblurred-item')) return;
    e.target.classList.add('element-highlight');
  }

  function removeHighlight(e) {
    e.target.classList.remove('element-highlight');
  }

  function selectElement(e) {
    if (e.target.closest('.blur-toolbar')) return;
    if (e.target.classList.contains('blur-item')) return;
    if (e.target.classList.contains('unblurred-item')) return;
    e.preventDefault();
    e.stopPropagation();

    const element = e.target;
    element.classList.remove('element-highlight');

    const elementId = generateElementId(element);
    if (customBlurs.has(elementId)) {
      customBlurs.delete(elementId);
      element.classList.remove('custom-blur-element');
      element.style.filter = '';
      checkIfAllBlursRemoved();
      saveConfigNow();
    } else {
      const removeBlurHandler = function(e) {
        e.stopPropagation();
        e.preventDefault();
        const elemId = generateElementId(this);
        customBlurs.delete(elemId);
        this.classList.remove('custom-blur-element');
        this.style.filter = '';
        this.removeEventListener('click', removeBlurHandler);
        checkIfAllBlursRemoved();
        saveConfigNow();
      };

      element.addEventListener('click', removeBlurHandler);
      customBlurs.set(elementId, { element, intensity: blurIntensity });
      element.classList.add('custom-blur-element');
      element.style.filter = `blur(${blurIntensity}px)`;
      checkIfAllBlursRemoved();
      saveConfigForCurrentSite();
    }

    toggleElementPicker();
  }

  function generateElementId(element) {
    if (element.id) return `id-${element.id}`;
    const path = [];
    while (element && element.nodeType === Node.ELEMENT_NODE) {
      let selector = element.nodeName.toLowerCase();
      if (element.className) {
        selector += '.' + Array.from(element.classList).join('.');
      }
      path.unshift(selector);
      element = element.parentNode;
      if (path.length > 5) break;
    }
    return path.join('>');
  }

  function applyCustomBlurs() {
    customBlurs.forEach((data, elementId) => {
      const element = data.element;
      if (element && element.isConnected) {
        element.style.filter = `blur(${blurIntensity}px)`;
        data.intensity = blurIntensity;
      } else {
        customBlurs.delete(elementId);
      }
    });
  }

  function toggleZoneDrawing() {
    const drawZoneBtn = document.getElementById('drawZoneBtn');
    zoneDrawingActive = !zoneDrawingActive;

    if (zoneDrawingActive) {
      if (pickerActive) {
        toggleElementPicker();
      }
      drawZoneBtn.classList.add('active');
      startZoneDrawing();
    } else {
      drawZoneBtn.classList.remove('active');
    }
  }

  function startZoneDrawing() {
    const overlay = document.createElement('div');
    overlay.className = 'zone-drawing-overlay';
    document.body.appendChild(overlay);

    let startX, startY, selectionBox;
    let isDrawing = false;

    const handleMouseDown = (e) => {
      if (e.target.closest('.blur-toolbar')) return;
      isDrawing = true;
      startX = e.pageX;
      startY = e.pageY;

      selectionBox = document.createElement('div');
      selectionBox.className = 'zone-selection-box';
      selectionBox.style.left = e.clientX + 'px';
      selectionBox.style.top = e.clientY + 'px';
      selectionBox.style.width = '0px';
      selectionBox.style.height = '0px';
      document.body.appendChild(selectionBox);
    };

    const handleMouseMove = (e) => {
      if (!isDrawing) return;

      const currentX = e.clientX;
      const currentY = e.clientY;
      const startClientX = startX - window.scrollX;
      const startClientY = startY - window.scrollY;

      const width = Math.abs(currentX - startClientX);
      const height = Math.abs(currentY - startClientY);
      const left = Math.min(currentX, startClientX);
      const top = Math.min(currentY, startClientY);

      selectionBox.style.left = left + 'px';
      selectionBox.style.top = top + 'px';
      selectionBox.style.width = width + 'px';
      selectionBox.style.height = height + 'px';
    };

    const handleMouseUp = (e) => {
      if (!isDrawing) return;
      isDrawing = false;

      const endX = e.pageX;
      const endY = e.pageY;

      const width = Math.abs(endX - startX);
      const height = Math.abs(endY - startY);

      if (width > 20 && height > 20) {
        const zoneData = {
          left: Math.min(startX, endX),
          top: Math.min(startY, endY),
          width: width,
          height: height,
          intensity: blurIntensity,
          pinned: true
        };
        blurZones.push(zoneData);
        createBlurZone(zoneData);
        checkIfAllBlursRemoved();
        saveConfigForCurrentSite();
      }

      selectionBox.remove();
      overlay.remove();
      toggleZoneDrawing();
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

    const showToolbar = () => {
      clearTimeout(hideTimeout);
      zoneToolbar.classList.add('visible');
    };

    const hideToolbar = () => {
      clearTimeout(hideTimeout);
      hideTimeout = setTimeout(() => {
        zoneToolbar.classList.remove('visible');
      }, 1000);
    };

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

    zone.addEventListener('mouseenter', showToolbar);
    zone.addEventListener('mouseleave', hideToolbar);
    zoneToolbar.addEventListener('mouseenter', showToolbar);
    zoneToolbar.addEventListener('mouseleave', hideToolbar);

    zone.addEventListener('click', function(e) {
      if (e.target === zone) {
        const index = blurZones.indexOf(zoneData);
        if (index > -1) {
          blurZones.splice(index, 1);
        }
        zone.remove();
        checkIfAllBlursRemoved();
        saveConfigNow();
      }
    });

    zoneToolbar.appendChild(pinBtn);
    zone.appendChild(zoneToolbar);

    zoneData.element = zone;
    document.body.appendChild(zone);
  }

  function updateBlurZonesIntensity() {
    blurZones.forEach(zone => {
      zone.intensity = blurIntensity;
      if (zone.element && zone.element.isConnected) {
        zone.element.style.setProperty('--zone-blur-intensity', `${blurIntensity}px`);
      }
    });
  }

  function updatePowerButtonState() {
    const powerBtn = document.getElementById('powerBtn');
    if (powerBtn) {
      if (blursHidden) {
        powerBtn.classList.add('power-off');
      } else {
        powerBtn.classList.remove('power-off');
      }
    }
  }

  function checkIfAllBlursRemoved() {
    const hasBlurItems = document.querySelector('.blur-item') !== null;
    const hasCustomBlurs = Array.from(customBlurs.values()).some(data =>
      data.element && data.element.isConnected && data.element.style.filter !== 'none'
    );
    const hasVisibleZones = blurZones.some(zone =>
      zone.element && zone.element.isConnected && zone.element.style.display !== 'none'
    );

    if (!hasBlurItems && !hasCustomBlurs && !hasVisibleZones && !blursHidden) {
      blursHidden = true;
      updatePowerButtonState();
    } else if ((hasBlurItems || hasCustomBlurs || hasVisibleZones) && blursHidden) {
      blursHidden = false;
      updatePowerButtonState();
    }
  }

  function getDomain() {
    if (window.location.protocol === 'file:') {
      return window.location.pathname;
    }
    return window.location.hostname || window.location.href;
  }

  function serializeCustomBlurs() {
    const blurs = [];
    customBlurs.forEach((data, selector) => {
      blurs.push({
        selector: selector,
        intensity: data.intensity
      });
    });
    return blurs;
  }

  function serializeBlurZones() {
    return blurZones.map(zone => ({
      left: zone.left,
      top: zone.top,
      width: zone.width,
      height: zone.height,
      intensity: zone.intensity,
      pinned: zone.pinned
    }));
  }

  function getExceptionKey(text, type) {
    return `${type}:${text}`;
  }

  function addManualException(text, type, action) {
    const key = getExceptionKey(text, type);
    manualExceptions.set(key, {
      text: text,
      type: type,
      action: action,
      timestamp: Date.now()
    });
    saveConfigForCurrentSite();
  }

  function hasManualException(text, type) {
    const key = getExceptionKey(text, type);
    return manualExceptions.has(key);
  }

  function getManualExceptionAction(text, type) {
    const key = getExceptionKey(text, type);
    const exception = manualExceptions.get(key);
    return exception ? exception.action : null;
  }

  function serializeManualExceptions() {
    const exceptions = [];
    manualExceptions.forEach(exception => {
      exceptions.push({
        text: exception.text,
        type: exception.type,
        action: exception.action,
        timestamp: exception.timestamp
      });
    });
    return exceptions;
  }

  let saveTimeout = null;
  function saveConfigNow() {
    const domain = getDomain();
    const config = {
      customBlurs: serializeCustomBlurs(),
      blurZones: serializeBlurZones(),
      manualExceptions: serializeManualExceptions(),
      lastUpdated: Date.now()
    };

    chrome.storage.local.get(['siteConfigs'], (result) => {
      const siteConfigs = result.siteConfigs || {};
      siteConfigs[domain] = config;
      chrome.storage.local.set({ siteConfigs }, () => {
        if (chrome.runtime.lastError) {
          console.error('Failed to save config:', chrome.runtime.lastError);
        }
      });
    });
  }

  function saveConfigForCurrentSite() {
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
      saveConfigNow();
    }, 500);
  }

  function loadConfigForCurrentSite(callback) {
    const domain = getDomain();

    chrome.storage.local.get(['siteConfigs'], (result) => {
      const siteConfigs = result.siteConfigs || {};
      const config = siteConfigs[domain];

      if (!config) {
        if (callback) callback();
        return;
      }

      if (config.customBlurs && config.customBlurs.length > 0) {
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
                saveConfigNow();
              };

              element.addEventListener('click', removeBlurHandler);
              customBlurs.set(blurData.selector, { element, intensity: blurData.intensity });
              element.classList.add('custom-blur-element');
              element.style.filter = `blur(${blurData.intensity}px)`;
            }
          } catch (e) {
            console.warn('Failed to restore custom blur:', e);
          }
        });
      }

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

      if (config.manualExceptions && config.manualExceptions.length > 0) {
        config.manualExceptions.forEach(exception => {
          const key = getExceptionKey(exception.text, exception.type);
          manualExceptions.set(key, exception);
        });
      }

      checkIfAllBlursRemoved();
      if (callback) callback();
    });
  }

  async function init() {
    console.log('[BLUR] Init starting...');
    injectStyles();
    createToolbar();

    const domain = getDomain();
    console.log('[BLUR] Domain:', domain);

    const profileId = await new Promise((resolve) => {
      chrome.storage.sync.get(['siteProfiles', 'defaultProfile'], (data) => {
        const siteProfiles = data.siteProfiles || {};
        const defaultProfile = data.defaultProfile || 'default';
        const resolved = siteProfiles[domain] || defaultProfile;
        console.log('[BLUR] Profile ID:', resolved, 'siteProfiles:', siteProfiles, 'defaultProfile:', defaultProfile);
        resolve(resolved);
      });
    });

    console.log('[BLUR] Requesting profile:', profileId);
    const profile = await new Promise((resolve) => {
      chrome.runtime.sendMessage({ action: 'getProfile', profileId }, (response) => {
        console.log('[BLUR] Profile response:', response);
        if (chrome.runtime.lastError) {
          console.error('[BLUR] Error getting profile:', chrome.runtime.lastError.message || chrome.runtime.lastError);
          resolve(null);
        } else {
          resolve(response);
        }
      });
    });

    if (profile) {
      console.log('[BLUR] Setting profile switches:', profile.switches);
      settings = {
        ...profile.switches,
        customPatterns: profile.customPatterns || []
      };
    } else {
      console.warn('[BLUR] No profile loaded, using defaults');
      settings = getDefaultSettings();
    }

    console.log('[BLUR] Final settings:', settings);

    loadConfigForCurrentSite(() => {
      blurSensitiveInfo(document.body);
      setupObserver();
      console.log('[BLUR] Init complete');
    });
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'updateSettings') {
      settings = request.settings;
      reapplyBlurs();
    } else if (request.action === 'toggleAllBlurs') {
      toggleAllBlurs();
      updatePowerButtonState();
    } else if (request.action === 'getBlurCount') {
      const blurCount = document.querySelectorAll('.blur-item, .unblurred-item').length;
      sendResponse({ count: blurCount });
      return true;
    } else if (request.action === 'reapplyBlurs') {
      reapplyBlurs();
    }
  });

  if (document.body) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();