# Blindrs - Privacy Protection Extension

A Chrome extension that automatically blurs sensitive information on web pages to protect your privacy.

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Available-brightgreen)](https://chromewebstore.google.com/detail/blindrs/lhkkijinbofikgndmnomnipbkfidcgkh)

## Installation

### From Chrome Web Store (Recommended)
Install directly from the [Chrome Web Store](https://chromewebstore.google.com/detail/blindrs/lhkkijinbofikgndmnomnipbkfidcgkh)

### For Development
1. Clone this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" (toggle in top right)
4. Click "Load unpacked" and select the project directory
5. The extension will be loaded and active on all pages

## Features

### Automatic Pattern Detection
Blindrs automatically detects and blurs sensitive information across multiple categories:

**Personal Identifiers**
- Phone numbers (US and international formats)
- Social Security Numbers (SSN)
- Passport numbers
- Driver's license numbers
- Dates of birth

**Financial Information**
- Credit card numbers (Visa, Mastercard, Amex, Discover)
- Bank account numbers
- Routing numbers
- IBAN numbers
- CVV codes

**Communication**
- Email addresses
- IP addresses (IPv4 and IPv6)
- MAC addresses

**Security**
- Passwords and API keys
- OAuth tokens
- Private keys
- Access tokens

**Healthcare**
- Medical record numbers
- Health insurance ID numbers

**Vehicle Information**
- License plate numbers
- VIN numbers

### Privacy Controls

- **Category-based toggles**: Enable/disable entire categories or individual patterns
- **Global power toggle**: Quickly turn all blurring on/off with keyboard shortcut (Ctrl+Shift+Y)
- **Custom blur intensity**: Adjust blur strength from 1-20px
- **Manual controls**:
  - Element picker: Click-to-blur specific elements
  - Zone drawing: Create rectangular blur zones for areas
  - Unblur exceptions: Click blurred items to reveal them

### User Interface

- **Floating toolbar**: Draggable toolbar with quick controls
- **Browser popup**: Quick pattern toggles and status
- **Settings page**: Full category management and customization
- **Persistent storage**: Settings sync across devices via Chrome sync

## Usage

### Basic Controls
1. Click the Blindrs icon in your browser toolbar to access quick controls
2. Toggle individual patterns or entire categories on/off
3. Use the power button to quickly enable/disable all blurring

### Keyboard Shortcuts
- **Ctrl+Shift+Y** (Windows/Linux) or **Cmd+Shift+Y** (Mac): Toggle power on/off

### Advanced Features
- **Element Picker**: Use the toolbar to select specific elements to blur manually
- **Blur Zones**: Draw rectangular zones to blur entire areas of the page
- **Unblur**: Click any blurred item to reveal it temporarily

### Settings
Access full settings by clicking "Settings" in the popup or right-clicking the extension icon and selecting "Options".

## Technical Details

- **Manifest Version**: V3 (latest Chrome extension standard)
- **Permissions**: Active tab, storage, scripting
- **Content Script**: Automatically injected into all pages
- **Storage**: Chrome sync for settings, local for per-site configurations
- **Pattern Matching**: Efficient regex-based detection with overlap resolution
- **Performance**: Lightweight with minimal performance impact

## Development

### Running Tests
```bash
npm test
```

Tests use Puppeteer to test the extension in a real Chrome environment with the extension loaded.

### Project Structure
- `content.js` - Main content script (blur logic, DOM manipulation)
- `profiles.js` - Blur pattern definitions organized by category
- `popup.js/html` - Browser action popup UI
- `settings.js/html` - Settings page
- `background.js` - Service worker (initialization, shortcuts, sync)
- `tests/` - Jest/Puppeteer test suite

### Adding New Patterns
1. Add pattern definition to `profiles.js` in appropriate category
2. Pattern automatically appears in UI
3. Add tests to verify pattern matching

## Privacy & Security

- **No data collection**: Blindrs does not collect, transmit, or store any user data
- **Local processing**: All blur detection happens locally in your browser
- **No network requests**: Extension works completely offline
- **Session-only storage**: Manual exceptions and custom blurs are session-only by default
- **Open source**: Code is available for review

## Browser Compatibility

- Chrome (Manifest V3)
- Edge (Chromium-based)
- Other Chromium-based browsers

## Support

For issues, feature requests, or questions:
- Open an issue on [GitHub](https://github.com/AppleDev879/blindrs/issues)
- Review on the [Chrome Web Store](https://chromewebstore.google.com/detail/blindrs/lhkkijinbofikgndmnomnipbkfidcgkh)

## License

[Include your license here]

## Acknowledgments

Built with Claude Code
