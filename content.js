(function() {
  'use strict';

  const phoneRegex = /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\d{3}[-.\s]\d{3}[-.\s]\d{4}|\(\d{3}\)\s?\d{3}[-.\s]\d{4}/g;
  const processedNodes = new WeakSet();

  function injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      .phone-blur {
        filter: blur(5px);
        cursor: pointer;
        transition: filter 0.2s;
        display: inline-block;
      }
      .phone-blur:hover {
        filter: blur(3px);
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
    if (parent.classList.contains('phone-blur')) return false;

    return true;
  }

  function blurPhoneNumbers(rootNode) {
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
      if (phoneRegex.test(node.textContent)) {
        nodesToProcess.push(node);
      }
    }

    nodesToProcess.forEach(textNode => {
      processedNodes.add(textNode);
      const text = textNode.textContent;
      const matches = [...text.matchAll(phoneRegex)];

      if (matches.length === 0) return;

      const fragment = document.createDocumentFragment();
      let lastIndex = 0;

      matches.forEach(match => {
        const phoneNumber = match[0];
        const matchIndex = match.index;

        if (matchIndex > lastIndex) {
          fragment.appendChild(
            document.createTextNode(text.slice(lastIndex, matchIndex))
          );
        }

        const span = document.createElement('span');
        span.className = 'phone-blur';
        span.textContent = phoneNumber;
        span.addEventListener('click', function(e) {
          e.stopPropagation();
          this.style.filter = 'none';
          this.style.cursor = 'default';
          this.classList.remove('phone-blur');
        });

        fragment.appendChild(span);
        lastIndex = matchIndex + phoneNumber.length;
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
            blurPhoneNumbers(node);
          } else if (node.nodeType === Node.TEXT_NODE) {
            blurPhoneNumbers(node.parentElement);
          }
        });
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  injectStyles();
  blurPhoneNumbers(document.body);
  setupObserver();
})();