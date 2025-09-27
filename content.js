(function() {
  'use strict';

  const patterns = {
    phone: /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\d{3}[-.\s]\d{3}[-.\s]\d{4}|\(\d{3}\)\s?\d{3}[-.\s]\d{4}/g,
    ssn: /\b\d{3}-\d{2}-\d{4}\b/g,
    email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
    dollar: /\$\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\$\d+(?:\.\d{2})?/g,
    creditCard: /\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b|\b\d{4}[-\s]?\d{6}[-\s]?\d{5}\b/g
  };

  let settings = {
    phone: true,
    ssn: true,
    email: true,
    dollar: true,
    creditCard: true
  };

  let processedNodes = new WeakSet();
  let blursHidden = false;
  let customBlurs = new Map();
  let blurIntensity = 5;
  let pickerActive = false;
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
      .reblur-btn {
        position: absolute;
        top: -35px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(0, 0, 0, 0.85);
        color: white;
        border: none;
        border-radius: 8px;
        padding: 6px 12px;
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        z-index: 10000;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.2s, background 0.15s;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
        backdrop-filter: blur(10px);
      }
      .reblur-btn.visible {
        opacity: 1;
        pointer-events: auto;
      }
      .reblur-btn:hover {
        background: rgba(60, 60, 60, 0.9);
      }
      .reblur-btn:active {
        transform: translateX(-50%) scale(0.95);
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
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s;
      }
      .blur-toolbar-btn:hover {
        background: #0056b3;
      }
      .blur-toolbar-btn.active {
        background: #28a745;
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
      .element-highlight {
        outline: 3px solid #007bff !important;
        outline-offset: 2px;
        cursor: crosshair !important;
        animation: borderSnap 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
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

    return true;
  }

  function getAllMatches(text) {
    const allMatches = [];

    Object.keys(patterns).forEach(type => {
      if (!settings[type]) return;

      const regex = new RegExp(patterns[type].source, patterns[type].flags);
      let match;
      while ((match = regex.exec(text)) !== null) {
        allMatches.push({
          type,
          text: match[0],
          index: match.index
        });
      }
    });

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
        span.className = 'blur-item';
        span.textContent = match.text;
        span.dataset.type = match.type;
        span.dataset.blurrable = 'true';
        span.style.filter = `blur(${blurIntensity}px)`;

        span.addEventListener('click', function(e) {
          e.stopPropagation();
          e.preventDefault();
          this.style.filter = 'none';
          this.style.cursor = 'default';
          this.classList.remove('blur-item');
          this.classList.add('unblurred-item');

          const reblurBtn = document.createElement('button');
          reblurBtn.className = 'reblur-btn';
          reblurBtn.textContent = 'Reblur';
          let hideTimeout = null;

          const showButton = () => {
            clearTimeout(hideTimeout);
            reblurBtn.classList.add('visible');
          };

          const hideButton = () => {
            clearTimeout(hideTimeout);
            hideTimeout = setTimeout(() => {
              reblurBtn.classList.remove('visible');
            }, 2000);
          };

          reblurBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            e.preventDefault();
            clearTimeout(hideTimeout);
            span.style.filter = '';
            span.style.cursor = '';
            span.classList.remove('unblurred-item');
            span.classList.add('blur-item');
            reblurBtn.remove();
          });

          span.addEventListener('mouseenter', showButton);
          span.addEventListener('mouseleave', hideButton);
          reblurBtn.addEventListener('mouseenter', showButton);
          reblurBtn.addEventListener('mouseleave', hideButton);

          this.appendChild(reblurBtn);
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
            blurSensitiveInfo(node);
          } else if (node.nodeType === Node.TEXT_NODE && node.parentElement) {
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
    const blurSpans = document.querySelectorAll('.blur-item');
    blurSpans.forEach(span => {
      const textNode = document.createTextNode(span.textContent);
      span.parentNode.replaceChild(textNode, span);
    });
  }

  function reapplyBlurs() {
    removeAllBlurs();
    processedNodes = new WeakSet();
    blurSensitiveInfo(document.body);
  }

  function toggleAllBlurs() {
    if (blursHidden) {
      document.querySelectorAll('[data-blurrable="true"]').forEach(el => {
        el.style.filter = `blur(${blurIntensity}px)`;
        if (!el.classList.contains('blur-item')) {
          el.classList.add('blur-item');
          el.style.cursor = '';
        }
      });
      customBlurs.forEach((data, elementId) => {
        const element = data.element;
        if (element && element.isConnected) {
          element.style.filter = `blur(${data.intensity}px)`;
        }
      });
      blursHidden = false;
    } else {
      document.querySelectorAll('[data-blurrable="true"]').forEach(el => {
        el.style.filter = 'none';
      });
      customBlurs.forEach((data, elementId) => {
        const element = data.element;
        if (element && element.isConnected) {
          element.style.filter = 'none';
        }
      });
      blursHidden = true;
    }
  }

  function createToolbar() {
    if (toolbar) return;

    toolbar = document.createElement('div');
    toolbar.className = 'blur-toolbar';
    toolbar.innerHTML = `
      <button class="blur-toolbar-btn" id="pickElementBtn">Pick Element</button>
      <span class="blur-intensity-label">Blur Intensity</span>
      <input type="range" class="blur-intensity-slider" id="blurIntensitySlider" min="1" max="20" value="${blurIntensity}" step="0.5">
      <span class="blur-intensity-value" id="blurIntensityValue">${blurIntensity}px</span>
    `;

    document.body.appendChild(toolbar);

    const pickBtn = toolbar.querySelector('#pickElementBtn');
    const slider = toolbar.querySelector('#blurIntensitySlider');
    const valueDisplay = toolbar.querySelector('#blurIntensityValue');

    pickBtn.addEventListener('click', toggleElementPicker);

    slider.addEventListener('input', (e) => {
      blurIntensity = parseFloat(e.target.value);
      valueDisplay.textContent = `${blurIntensity}px`;
      document.querySelectorAll('.blur-item').forEach(el => {
        el.style.filter = `blur(${blurIntensity}px)`;
      });
      applyCustomBlurs();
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
  }

  function toggleElementPicker() {
    const pickBtn = document.getElementById('pickElementBtn');
    pickerActive = !pickerActive;

    if (pickerActive) {
      pickBtn.classList.add('active');
      pickBtn.textContent = 'Click Element';
      document.body.style.cursor = 'crosshair';
      document.addEventListener('mouseover', highlightElement);
      document.addEventListener('mouseout', removeHighlight);
      document.addEventListener('click', selectElement, true);
    } else {
      pickBtn.classList.remove('active');
      pickBtn.textContent = 'Pick Element';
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
    } else {
      const removeBlurHandler = function(e) {
        e.stopPropagation();
        e.preventDefault();
        const elemId = generateElementId(this);
        customBlurs.delete(elemId);
        this.classList.remove('custom-blur-element');
        this.style.filter = '';
        this.removeEventListener('click', removeBlurHandler);
      };

      element.addEventListener('click', removeBlurHandler);
      customBlurs.set(elementId, { element, intensity: blurIntensity });
      element.classList.add('custom-blur-element');
      element.style.filter = `blur(${blurIntensity}px)`;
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

  function init() {
    chrome.storage.sync.get(settings, (loadedSettings) => {
      settings = loadedSettings;
      injectStyles();
      blurSensitiveInfo(document.body);
      setupObserver();
      createToolbar();
    });
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'updateSettings') {
      settings = request.settings;
      reapplyBlurs();
    } else if (request.action === 'toggleAllBlurs') {
      toggleAllBlurs();
    }
  });

  if (document.body) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();