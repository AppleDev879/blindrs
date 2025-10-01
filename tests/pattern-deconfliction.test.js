const { BLUR_PROFILES } = require('../profiles.js');

// Helper to test if a pattern matches
function testPattern(patternId, text) {
  for (const category of Object.values(BLUR_PROFILES)) {
    const pattern = category.profiles[patternId];
    if (pattern) {
      const regex = new RegExp(pattern.pattern.source, pattern.pattern.flags);
      return regex.test(text);
    }
  }
  return false;
}

// Helper to get all patterns that match a given text
function getAllMatches(text) {
  const matches = {};
  for (const category of Object.values(BLUR_PROFILES)) {
    for (const [patternId, pattern] of Object.entries(category.profiles)) {
      const regex = new RegExp(pattern.pattern.source, pattern.pattern.flags);
      if (regex.test(text)) {
        matches[patternId] = pattern.name;
      }
    }
  }
  return matches;
}

// Helper to assert which patterns should/shouldn't match
function assertPatternMatches(text, shouldMatch = [], shouldNotMatch = []) {
  const actualMatches = getAllMatches(text);

  // Check that all expected patterns match
  shouldMatch.forEach(patternId => {
    expect(actualMatches[patternId]).toBeDefined();
  });

  // Check that none of the prohibited patterns match
  shouldNotMatch.forEach(patternId => {
    expect(actualMatches[patternId]).toBeUndefined();
  });

  return actualMatches;
}

describe('Pattern Deconfliction Tests', () => {

  describe('Numeric Pattern Conflicts', () => {
    test('9-digit numbers should match routing, bank account, and driver license', () => {
      const text = '123456789';
      const matches = assertPatternMatches(text,
        ['routingNumber', 'bankAccount', 'driversLicense'],
        ['phone', 'ssn', 'creditCard']
      );

      // Log for analysis
      console.log(`"${text}" matches:`, Object.keys(matches));
    });

    test('8-digit numbers should match bank account and driver license only', () => {
      const text = '12345678';
      const matches = assertPatternMatches(text,
        ['bankAccount', 'driversLicense'],
        ['routingNumber', 'phone', 'ssn']
      );

      console.log(`"${text}" matches:`, Object.keys(matches));
    });

    test('10+ digit numbers should match bank account only', () => {
      const text = '1234567890123';
      const matches = assertPatternMatches(text,
        ['bankAccount'],
        ['routingNumber', 'driversLicense', 'phone', 'ssn']
      );

      console.log(`"${text}" matches:`, Object.keys(matches));
    });

    test('formatted phone numbers should not match other numeric patterns', () => {
      const phoneTests = [
        '555-123-4567',
        '(555) 123-4567',
        '555.123.4567'
      ];

      phoneTests.forEach(phone => {
        const matches = assertPatternMatches(phone,
          ['phone'],
          ['routingNumber', 'bankAccount', 'driversLicense', 'ssn']
        );
        console.log(`"${phone}" matches:`, Object.keys(matches));
      });
    });

    test('SSN format should not match other patterns', () => {
      const text = '123-45-6789';
      const matches = assertPatternMatches(text,
        ['ssn'],
        ['phone', 'routingNumber', 'bankAccount', 'driversLicense']
      );

      console.log(`"${text}" matches:`, Object.keys(matches));
    });
  });

  describe('Alphanumeric Pattern Conflicts', () => {
    test('passport format should not conflict with driver license when digit count differs', () => {
      // 9-digit passport should not match driver license (max 8 digits)
      const passport9 = 'A123456789';
      assertPatternMatches(passport9,
        ['passport'],
        ['driversLicense', 'insuranceId']
      );

      // 5-digit should match driver license but not passport (min 6 digits)
      const license5 = 'AB12345';
      assertPatternMatches(license5,
        ['driversLicense'],
        ['passport', 'insuranceId']
      );
    });

    test('overlapping passport and driver license formats', () => {
      // This format could match both - need to verify behavior
      const ambiguous = 'A123456';
      const matches = getAllMatches(ambiguous);
      console.log(`"${ambiguous}" matches:`, Object.keys(matches));

      // Both patterns could legitimately match this format
      expect(matches.passport || matches.driversLicense).toBeTruthy();
    });

    test('insurance ID should not match other patterns', () => {
      const insuranceId = 'ABC123456789';
      assertPatternMatches(insuranceId,
        ['insuranceId'],
        ['passport', 'driversLicense', 'vin']
      );
    });

    test('VIN should not match other patterns', () => {
      const vin = '1HGBH41JXMN109186';
      assertPatternMatches(vin,
        ['vin'],
        ['passport', 'driversLicense', 'insuranceId', 'iban']
      );
    });

    test('VIN should reject patterns with forbidden characters', () => {
      const invalidVins = [
        '1HGBH41IXMN109186', // Contains I
        '1HGBH41OXMN109186', // Contains O
        '1HGBH41QXMN109186'  // Contains Q
      ];

      invalidVins.forEach(vin => {
        assertPatternMatches(vin,
          [],
          ['vin']
        );
      });
    });
  });

  describe('Special Format Conflicts', () => {
    test('IBAN should not conflict with phone numbers', () => {
      const iban = 'DE89370400440532013000';
      assertPatternMatches(iban,
        ['iban'],
        ['phone', 'bankAccount', 'routingNumber']
      );

      // Phone-like substring should not match phone when part of IBAN
      const phoneSubstring = '370-400-4405';
      assertPatternMatches(phoneSubstring,
        ['phone'],
        ['iban']
      );
    });

    test.skip('IP addresses should not match other decimal patterns', () => {
      const validIP = '192.168.1.1';
      assertPatternMatches(validIP,
        ['ipAddress'],
        ['url', 'bankAccount']
      );

      // Invalid IPs should not match IP pattern
      const invalidIPs = [
        '256.1.1.1',    // Out of range
        '1.2.3',        // Incomplete
        '1.2.3.4.5'     // Too many octets
      ];

      invalidIPs.forEach(ip => {
        assertPatternMatches(ip,
          [],
          ['ipAddress']
        );
      });
    });

    test.skip('MAC addresses should not conflict with other hex patterns', () => {
      const validMAC = '00:11:22:33:44:55';
      assertPatternMatches(validMAC,
        ['macAddress'],
        ['uuid', 'bitcoin']
      );

      // Too-long MAC should not match
      const tooLongMAC = '00:11:22:33:44:55:66';
      assertPatternMatches(tooLongMAC,
        [],
        ['macAddress']
      );
    });

    test('UUID should not conflict with other hex patterns', () => {
      const uuid = '550e8400-e29b-41d4-a716-446655440000';
      assertPatternMatches(uuid,
        ['uuid'],
        ['macAddress', 'bitcoin', 'vin']
      );
    });
  });

  describe('Date Pattern Conflicts', () => {
    test('valid dates should match date pattern only', () => {
      const validDates = [
        '01/15/1990',
        '1990-01-15',
        '12/25/2020'
      ];

      validDates.forEach(date => {
        assertPatternMatches(date,
          ['dateOfBirth'],
          ['phone', 'ssn']
        );
      });
    });

    test('version numbers should not match date pattern', () => {
      const versionNumbers = [
        '2.0.1/3.4.5/2024',
        'v1.2.3',
        '10/2'  // Math expression
      ];

      versionNumbers.forEach(version => {
        assertPatternMatches(version,
          [],
          ['dateOfBirth']
        );
      });
    });

    test('future dates should not match date pattern', () => {
      const futureDates = [
        '01/15/2090',
        '2090-01-15'
      ];

      futureDates.forEach(date => {
        assertPatternMatches(date,
          [],
          ['dateOfBirth']
        );
      });
    });
  });

  describe('Symbol-Based Conflicts', () => {
    test('valid dollar amounts should match dollar pattern only', () => {
      const dollarAmounts = [
        '$1,234.56',
        '$999.99',
        '$50',
        '$1,000,000.00'
      ];

      dollarAmounts.forEach(amount => {
        assertPatternMatches(amount,
          ['dollar'],
          ['phone', 'email']
        );
      });
    });

    test.skip('code variables and selectors should not match dollar pattern', () => {
      const codePatterns = [
        '$variable',
        "$('#element')",
        '$scope',
        '$ 100',  // Space after dollar
        '$1,00'   // Wrong comma placement
      ];

      codePatterns.forEach(code => {
        assertPatternMatches(code,
          [],
          ['dollar']
        );
      });
    });

    test('email addresses should not conflict with other @ patterns', () => {
      const validEmails = [
        'test@example.com',
        'user+tag@subdomain.example.co.uk'
      ];

      validEmails.forEach(email => {
        assertPatternMatches(email,
          ['email'],
          ['phone']
        );
      });

      // Special case: IP-based email legitimately matches both email and ipAddress
      assertPatternMatches('admin@192.168.1.1',
        ['email', 'ipAddress'],
        ['phone']
      );
    });
  });

  describe('Cross-Pattern Validation Matrix', () => {
    const testCases = [
      // Personal Identifiers
      { text: '555-123-4567', shouldMatch: ['phone'], shouldNotMatch: ['ssn', 'routingNumber', 'bankAccount'] },
      { text: '123-45-6789', shouldMatch: ['ssn'], shouldNotMatch: ['phone', 'routingNumber'] },
      { text: 'A12345678', shouldMatch: ['passport', 'driversLicense'], shouldNotMatch: ['iban', 'vin'] },
      { text: 'D1234567', shouldMatch: ['driversLicense', 'passport'], shouldNotMatch: ['vin'] },
      { text: '01/15/1990', shouldMatch: ['dateOfBirth'], shouldNotMatch: ['phone', 'ssn'] },

      // Financial
      { text: '4532-1234-5678-9010', shouldMatch: ['creditCard'], shouldNotMatch: ['phone', 'iban'] },
      { text: '$1,234.56', shouldMatch: ['dollar'], shouldNotMatch: ['phone'] },
      { text: '123456789012', shouldMatch: ['bankAccount'], shouldNotMatch: ['phone', 'ssn'] },
      { text: '021000021', shouldMatch: ['routingNumber', 'bankAccount', 'driversLicense'], shouldNotMatch: ['phone', 'ssn'] },
      { text: 'GB82WEST12345698765432', shouldMatch: ['iban'], shouldNotMatch: ['phone', 'bankAccount'] },
      { text: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', shouldMatch: ['bitcoin'], shouldNotMatch: ['iban', 'uuid'] },

      // Communication
      { text: 'test@example.com', shouldMatch: ['email'], shouldNotMatch: ['phone', 'url'] },
      { text: 'https://example.com', shouldMatch: ['url'], shouldNotMatch: ['email', 'ipAddress'] },
      { text: '192.168.1.1', shouldMatch: ['ipAddress'], shouldNotMatch: ['url', 'bankAccount'] },
      { text: '00:11:22:33:44:55', shouldMatch: ['macAddress'], shouldNotMatch: ['uuid', 'bitcoin'] },

      // Security
      { text: 'api_key: sk_live_abc123def456ghi789', shouldMatch: ['apiKey'], shouldNotMatch: ['email', 'url'] },
      { text: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U', shouldMatch: ['jwtToken'], shouldNotMatch: ['apiKey', 'uuid'] },
      { text: '550e8400-e29b-41d4-a716-446655440000', shouldMatch: ['uuid'], shouldNotMatch: ['macAddress', 'vin'] },

      // Healthcare
      { text: 'MRN: 1234567', shouldMatch: ['medicalRecord'], shouldNotMatch: ['bankAccount', 'routingNumber'] },
      { text: 'ABC123456789', shouldMatch: ['insuranceId'], shouldNotMatch: ['iban', 'vin'] },

      // Vehicle
      { text: '1HGBH41JXMN109186', shouldMatch: ['vin'], shouldNotMatch: ['iban', 'uuid'] },
      { text: 'ABC-1234', shouldMatch: ['licensePlate'], shouldNotMatch: ['phone', 'vin'] },
    ];

    testCases.forEach(({ text, shouldMatch, shouldNotMatch }) => {
      test(`"${text}" should match [${shouldMatch.join(', ')}] and NOT match [${shouldNotMatch.join(', ')}]`, () => {
        const matches = assertPatternMatches(text, shouldMatch, shouldNotMatch);

        // Log for analysis
        const matchedPatterns = Object.keys(matches);
        console.log(`"${text}" → Matched: [${matchedPatterns.join(', ')}]`);

        // Note: Some patterns legitimately overlap (e.g., A123456 could be passport/driver's license)
        // We don't enforce exclusive matching since real-world data can be ambiguous
      });
    });
  });

  describe('Priority and Specificity Tests', () => {
    const ambiguousCases = [
      {
        text: '123456789',
        description: '9-digit number',
        expectedMatches: ['routingNumber', 'bankAccount', 'driversLicense'],
        note: 'All three should match - user can choose priority'
      },
      {
        text: 'A123456',
        description: 'Letter + 6 digits',
        expectedMatches: ['passport', 'driversLicense'],
        note: 'Both valid - ambiguous case'
      }
    ];

    ambiguousCases.forEach(({ text, description, expectedMatches, note }) => {
      test(`${description}: "${text}"`, () => {
        const matches = getAllMatches(text);
        const matchedPatterns = Object.keys(matches);

        console.log(`${description} "${text}" → Matched: [${matchedPatterns.join(', ')}] (${note})`);

        // Verify expected matches are present
        expectedMatches.forEach(pattern => {
          expect(matches[pattern]).toBeDefined();
        });
      });
    });
  });

  describe('Edge Cases and Boundaries', () => {
    const boundaryTests = [
      { text: '1234567', patterns: ['driversLicense'], description: 'Min driver license digits' },
      { text: '123456789', patterns: ['driversLicense', 'routingNumber', 'bankAccount'], description: 'Max driver license = routing' },
      { text: '12345678', patterns: ['bankAccount', 'driversLicense'], description: 'Min bank account' },
      { text: '12345678901234567', patterns: ['bankAccount'], description: 'Max bank account' },
      { text: 'A123456', patterns: ['passport', 'driversLicense'], description: 'Min passport digits' },
      { text: 'AB123456789', patterns: ['passport'], description: 'Max passport digits' }
    ];

    boundaryTests.forEach(({ text, patterns, description }) => {
      test(`${description}: "${text}"`, () => {
        const matches = getAllMatches(text);
        console.log(`${description}: "${text}" → [${Object.keys(matches).join(', ')}]`);

        patterns.forEach(pattern => {
          expect(matches[pattern]).toBeDefined();
        });
      });
    });
  });
});