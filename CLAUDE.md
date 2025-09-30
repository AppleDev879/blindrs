# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Chrome Manifest V3 extension that automatically blurs sensitive information on web pages. It uses pattern matching to detect and blur various types of sensitive data (phone numbers, SSNs, credit cards, emails, etc.) with category-based privacy controls.

## Commands

### Testing
```bash
npm test
```
Runs Jest tests using Puppeteer to test the extension in a real Chrome environment. Tests are located in `tests/` directory.

### Loading Extension for Development
1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top right)
3. Click "Load unpacked" and select this directory
4. The extension will be loaded and active on all pages

## Architecture

### Core Files Structure

**Content Scripts** (injected into web pages):
- `profiles.js` - Defines BLUR_PROFILES object containing all blur pattern definitions organized by category (Personal Identifiers, Financial, Communication, Security, Healthcare, Vehicle)
- `content.js` - Main content script that performs blur operations, manages state, handles user interactions, and coordinates with storage

**Extension Pages**:
- `popup.js/html` - Browser action popup for quick pattern toggles and status
- `settings.js/html` - Full settings page with category management
- `background.js` - Service worker for initialization, keyboard shortcuts, and cross-tab power state synchronization

### Key Architectural Patterns

**Pattern System**: All blur patterns are defined in `profiles.js` as regular expressions organized into categories. Each pattern has:
- `id`: Unique identifier
- `name`: Display name
- `pattern`: RegEx for matching
- `defaultEnabled`: Whether enabled by default
- `examples`: Sample matches for UI

**State Management**:
- Pattern settings stored in `chrome.storage.sync` (syncs across devices)
- Per-site configs stored in `chrome.storage.local` with domain as key
- Power state (global on/off) stored in `chrome.storage.sync.globalPowerState`
- Manual exceptions (user-unblurred items) stored per-site

**Blur Lifecycle**:
1. `init()` loads settings and applies blurs to document.body
2. `blurSensitiveInfo(rootNode)` walks DOM tree finding text nodes
3. `getAllMatches(text)` finds all pattern matches with overlap resolution
4. Text nodes replaced with `<span class="blur-item">` with blur filter
5. `MutationObserver` watches for new content and applies blurs
6. `processedNodes` WeakSet prevents duplicate processing

**Duplication Prevention**: The codebase has extensive safeguards against duplicate blur elements:
- `isProcessingBlurs` flag blocks observer during atomic operations
- `processedNodes` WeakSet tracks processed text nodes
- Parent element checks before creating blur spans
- Diagnostic logging tracks blur count changes

**Power State Synchronization**: When power button toggled:
1. State saved to `chrome.storage.sync`
2. Background script broadcasts to all tabs via `powerStateChanged` message
3. Each tab applies state to blur elements immediately
4. 100ms delay after blur creation ensures async operations complete

**Custom Blurs & Zones**:
- Element picker allows manual selection of elements to blur
- Zone drawing creates fixed/pinned rectangular blur overlays
- Both persist per-site using CSS selectors

**Toolbar**: Draggable floating toolbar with:
- Power button (global toggle)
- Blur count display
- Element picker and zone drawing tools
- Intensity slider (1-20px)
- Show/hide toggle via side banner

## Testing Architecture

Tests use Puppeteer with `headless: false` to test in real Chrome with extension loaded. Key test patterns:
- `beforeAll`: Launch browser with extension loaded
- Tests navigate to test HTML pages with known patterns
- Tests query DOM for `.blur-item` elements to verify blurs applied
- Tests simulate clicks and settings changes
- `afterAll`: Cleanup browser

Test files:
- `blur-extension.test.js` - Core blur functionality
- `pattern-regex.test.js` - Pattern matching validation
- `pattern-deconfliction.test.js` - Overlap resolution logic
- `all-patterns.test.js` - All pattern types
- `bug-tests.test.js` - Regression tests

## Storage Schema

**chrome.storage.sync**:
```javascript
{
  patternSettings: { phone: true, email: true, ... }, // Pattern enable/disable
  globalPowerState: true // Global on/off (true = enabled)
}
```

**chrome.storage.local**:
```javascript
{
  siteConfigs: {
    "example.com": {
      manualExceptions: [{ text: "555-1234", type: "phone", action: "unblur" }],
      customBlurs: [{ selector: "div.foo", intensity: 8 }],
      blurZones: [{ left: 100, top: 200, width: 300, height: 200, intensity: 10, pinned: true }],
      toolbarVisible: false,
      lastUpdated: 1234567890
    }
  }
}
```

## Common Development Patterns

**Adding a New Blur Pattern**:
1. Add to appropriate category in `profiles.js` BLUR_PROFILES
2. Add to default settings in `background.js`, `content.js`, and `popup.js`
3. Pattern will automatically appear in UI

**Modifying Blur Application Logic**:
- Edit `blurSensitiveInfo()` or `getAllMatches()` in `content.js`
- Use `isProcessingBlurs` flag wrapper for atomic operations
- Always call `updatePowerButtonState()` after blur changes

**Debugging Blur Issues**:
- Check console for `[BLUR]` prefixed debug logs
- Verify `processedNodes` WeakSet isn't blocking legitimate processing
- Check mutation observer isn't being blocked by `isProcessingBlurs`
- Verify power state is correctly loaded and applied

**Message Passing**:
- popup/settings → content script: Direct chrome.tabs.sendMessage
- content script → background: chrome.runtime.sendMessage
- background → all content scripts: Broadcast via chrome.tabs.query + sendMessage loop