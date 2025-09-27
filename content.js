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
    creditCard: true,
    username: true
  };

  let processedNodes = new WeakSet();
  let processedInputs = new WeakSet();
  let blursHidden = false;

  function injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      .blur-item {
        filter: blur(5px);
        cursor: pointer;
        transition: filter 0.2s;
        display: inline-block;
      }
      .blur-item:hover {
        filter: blur(3px);
      }
      input.blur-input {
        filter: blur(5px);
        cursor: pointer;
        transition: filter 0.2s;
      }
      input.blur-input:hover {
        filter: blur(3px);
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
      .unblurred-item:hover .reblur-btn,
      .reblur-btn:hover {
        opacity: 1;
        pointer-events: auto;
      }
      .reblur-btn:hover {
        background: rgba(60, 60, 60, 0.9);
      }
      .reblur-btn:active {
        transform: translateX(-50%) scale(0.95);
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

        const unblurHandler = function(e) {
          e.stopPropagation();
          e.preventDefault();
          this.style.filter = 'none';
          this.style.cursor = 'default';
          this.classList.remove('blur-item');
          this.classList.add('unblurred-item');
          this.removeEventListener('click', unblurHandler);

          const reblurBtn = document.createElement('button');
          reblurBtn.className = 'reblur-btn';
          reblurBtn.textContent = 'Reblur';
          reblurBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            span.style.filter = '';
            span.style.cursor = '';
            span.classList.remove('unblurred-item');
            span.classList.add('blur-item');
            span.addEventListener('click', unblurHandler);
            reblurBtn.remove();
          });

          this.appendChild(reblurBtn);
        };

        span.addEventListener('click', unblurHandler);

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
            blurUsernameInputs(node);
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

  function isUsernameInput(input) {
    if (!input || input.tagName !== 'INPUT') return false;
    if (input.type === 'password' || input.type === 'hidden') return false;

    const name = (input.name || '').toLowerCase();
    const id = (input.id || '').toLowerCase();
    const autocomplete = (input.getAttribute('autocomplete') || '').toLowerCase();
    const placeholder = (input.placeholder || '').toLowerCase();

    const usernamePatterns = ['username', 'user', 'login', 'account'];
    return usernamePatterns.some(pattern =>
      name.includes(pattern) ||
      id.includes(pattern) ||
      autocomplete.includes(pattern) ||
      placeholder.includes(pattern)
    );
  }

  function blurUsernameInputs(rootNode = document.body) {
    if (!settings.username) return;
    if (!rootNode || !rootNode.querySelectorAll) return;

    const inputs = rootNode.querySelectorAll('input');
    inputs.forEach(input => {
      if (processedInputs.has(input)) return;
      if (!isUsernameInput(input)) return;
      if (!input.value) return;

      processedInputs.add(input);
      input.classList.add('blur-input');

      input.addEventListener('click', function handleClick(e) {
        e.stopPropagation();
        e.preventDefault();
        this.style.filter = 'none';
        this.style.cursor = 'default';
        this.classList.remove('blur-input');
        this.removeEventListener('click', handleClick);
      });
    });
  }

  function removeAllBlurs() {
    const blurSpans = document.querySelectorAll('.blur-item');
    blurSpans.forEach(span => {
      const textNode = document.createTextNode(span.textContent);
      span.parentNode.replaceChild(textNode, span);
    });

    const blurInputs = document.querySelectorAll('input.blur-input');
    blurInputs.forEach(input => {
      input.classList.remove('blur-input');
      input.style.filter = '';
      input.style.cursor = '';
    });
  }

  function reapplyBlurs() {
    removeAllBlurs();
    processedNodes = new WeakSet();
    processedInputs = new WeakSet();
    blurSensitiveInfo(document.body);
    blurUsernameInputs(document.body);
  }

  function toggleAllBlurs() {
    if (blursHidden) {
      document.querySelectorAll('.blur-item, input.blur-input').forEach(el => {
        el.style.display = '';
      });
      document.querySelectorAll('.unblurred-item').forEach(el => {
        el.style.display = '';
      });
      blursHidden = false;
    } else {
      document.querySelectorAll('.blur-item, input.blur-input').forEach(el => {
        el.style.display = 'none';
      });
      document.querySelectorAll('.unblurred-item').forEach(el => {
        el.style.display = 'none';
      });
      blursHidden = true;
    }
  }

  function init() {
    chrome.storage.sync.get(settings, (loadedSettings) => {
      settings = loadedSettings;
      injectStyles();
      blurSensitiveInfo(document.body);
      blurUsernameInputs(document.body);
      setupObserver();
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