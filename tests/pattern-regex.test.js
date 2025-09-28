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

// Helper to get all matches for a pattern
function getMatches(patternId, text) {
  for (const category of Object.values(BLUR_PROFILES)) {
    const pattern = category.profiles[patternId];
    if (pattern) {
      const regex = new RegExp(pattern.pattern.source, pattern.pattern.flags);
      const matches = [];
      let match;
      while ((match = regex.exec(text)) !== null) {
        matches.push(match[0]);
      }
      return matches;
    }
  }
  return [];
}

describe('Pattern Regex Tests', () => {
  describe('Phone Number Pattern', () => {
    test('should match US phone formats', () => {
      const validPhones = [
        '555-123-4567',
        '(555) 123-4567',
        '555.123.4567',
        '555 123 4567',
        '+1-555-123-4567',
        '+1 555 123 4567'
      ];

      validPhones.forEach(phone => {
        expect(testPattern('phone', phone)).toBe(true);
      });
    });

    test('should NOT match IBANs or long numbers', () => {
      const invalidPhones = [
        'DE89370400440532013000', // IBAN
        'GB82WEST12345698765432', // IBAN
        '12345678901234567890', // Long number
        '123456789012', // Bank account
        '987654321' // Too short
      ];

      invalidPhones.forEach(invalid => {
        expect(testPattern('phone', invalid)).toBe(false);
      });
    });
  });

  describe('SSN Pattern', () => {
    test('should match valid SSN formats', () => {
      const validSSNs = [
        '123-45-6789',
        '987-65-4321',
        '000-00-0000'
      ];

      validSSNs.forEach(ssn => {
        expect(testPattern('ssn', ssn)).toBe(true);
      });
    });

    test('should NOT match invalid SSN formats', () => {
      const invalidSSNs = [
        '123456789', // No dashes
        '123-456-789', // Wrong grouping
        '12-34-5678', // Wrong grouping
        '1234-56-789' // Wrong grouping
      ];

      invalidSSNs.forEach(ssn => {
        expect(testPattern('ssn', ssn)).toBe(false);
      });
    });
  });

  describe('Email Pattern', () => {
    test('should match valid email addresses', () => {
      const validEmails = [
        'john@example.com',
        'jane.doe@company.org',
        'test.user+tag@subdomain.example.co.uk',
        'user123@test-domain.com',
        'admin@192.168.1.1'
      ];

      validEmails.forEach(email => {
        expect(testPattern('email', email)).toBe(true);
      });
    });

    test('should NOT match invalid emails', () => {
      const invalidEmails = [
        'not-an-email',
        '@example.com',
        'user@',
        'user @example.com',
        'user@.com'
      ];

      invalidEmails.forEach(email => {
        expect(testPattern('email', email)).toBe(false);
      });
    });
  });

  describe('Credit Card Pattern', () => {
    test('should match valid credit card formats', () => {
      const validCards = [
        '4532-1234-5678-9010',
        '4532 1234 5678 9010',
        '4532123456789010',
        '3782 822463 10005', // Amex format
        '3782-822463-10005'
      ];

      validCards.forEach(card => {
        expect(testPattern('creditCard', card)).toBe(true);
      });
    });

    test('should NOT match invalid credit cards', () => {
      const invalidCards = [
        '1234-5678', // Too short
        '12345678901234567890', // Too long
        '1234 5678 9012 345', // Wrong grouping
      ];

      invalidCards.forEach(card => {
        expect(testPattern('creditCard', card)).toBe(false);
      });
    });
  });

  describe('Dollar Amount Pattern', () => {
    test('should match valid dollar amounts', () => {
      const validAmounts = [
        '$1',
        '$10',
        '$100',
        '$1,000',
        '$1,000.00',
        '$1,234.56',
        '$999,999,999.99',
        '$0.01'
      ];

      validAmounts.forEach(amount => {
        expect(testPattern('dollar', amount)).toBe(true);
      });
    });

    test('should NOT match invalid dollar formats', () => {
      const invalidAmounts = [
        '1.00', // No dollar sign
        '$ 100', // Space after dollar sign
        '$1,00', // Wrong comma placement
        '$1.000', // Three decimal places
      ];

      invalidAmounts.forEach(amount => {
        expect(testPattern('dollar', amount)).toBe(false);
      });
    });
  });

  describe('IP Address Pattern', () => {
    test('should match valid IP addresses', () => {
      const validIPs = [
        '192.168.1.1',
        '10.0.0.1',
        '8.8.8.8',
        '255.255.255.255',
        '0.0.0.0'
      ];

      validIPs.forEach(ip => {
        expect(testPattern('ipAddress', ip)).toBe(true);
      });
    });

    test('should NOT match invalid IP addresses', () => {
      const invalidIPs = [
        '256.1.1.1', // Out of range
        '1.1.1', // Too few octets
        '1.1.1.1.1', // Too many octets
        '192.168.1', // Incomplete
        'not.an.ip.address' // Text
      ];

      invalidIPs.forEach(ip => {
        expect(testPattern('ipAddress', ip)).toBe(false);
      });
    });
  });

  describe('MAC Address Pattern', () => {
    test('should match valid MAC addresses', () => {
      const validMACs = [
        '00:11:22:33:44:55',
        'AA:BB:CC:DD:EE:FF',
        '00-11-22-33-44-55',
        'aa-bb-cc-dd-ee-ff'
      ];

      validMACs.forEach(mac => {
        expect(testPattern('macAddress', mac)).toBe(true);
      });
    });

    test('should NOT match invalid MAC addresses', () => {
      const invalidMACs = [
        '00:11:22:33:44', // Too short
        '00:11:22:33:44:55:66', // Too long
        '00.11.22.33.44.55', // Wrong separator
        'GG:HH:II:JJ:KK:LL' // Invalid hex
      ];

      invalidMACs.forEach(mac => {
        expect(testPattern('macAddress', mac)).toBe(false);
      });
    });
  });

  describe('UUID Pattern', () => {
    test('should match valid UUIDs', () => {
      const validUUIDs = [
        '550e8400-e29b-41d4-a716-446655440000',
        '123e4567-e89b-12d3-a456-426614174000',
        'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'
      ];

      validUUIDs.forEach(uuid => {
        expect(testPattern('uuid', uuid)).toBe(true);
      });
    });

    test('should NOT match invalid UUIDs', () => {
      const invalidUUIDs = [
        '550e8400-e29b-41d4-a716', // Too short
        '550e8400e29b41d4a716446655440000', // No dashes
        '550e8400-e29b-41d4-a716-44665544000g', // Invalid hex
        'not-a-uuid-at-all'
      ];

      invalidUUIDs.forEach(uuid => {
        expect(testPattern('uuid', uuid)).toBe(false);
      });
    });
  });

  describe('IBAN Pattern', () => {
    test('should match valid IBAN formats', () => {
      const validIBANs = [
        'GB82WEST12345698765432',
        'DE89370400440532013000',
        'FR1420041010050500013M02606',
        'IT60X0542811101000000123456',
        'ES9121000418450200051332'
      ];

      validIBANs.forEach(iban => {
        expect(testPattern('iban', iban)).toBe(true);
      });
    });

    test('should NOT match invalid IBANs', () => {
      const invalidIBANs = [
        'US12345678901234567890', // Invalid country code
        'GB82', // Too short
        'de89370400440532013000', // Lowercase country code
        '12345678901234567890' // No country code
      ];

      invalidIBANs.forEach(iban => {
        expect(testPattern('iban', iban)).toBe(false);
      });
    });
  });

  describe('Bitcoin Address Pattern', () => {
    test('should match valid Bitcoin addresses', () => {
      const validAddresses = [
        '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', // Legacy
        '3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy', // P2SH
        'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh' // Bech32
      ];

      validAddresses.forEach(address => {
        expect(testPattern('bitcoin', address)).toBe(true);
      });
    });

    test('should NOT match invalid Bitcoin addresses', () => {
      const invalidAddresses = [
        '0A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', // Invalid prefix
        '1A1zP1eP5QGefi2', // Too short
        'notabitcoinaddress',
        '4A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa' // Invalid prefix
      ];

      invalidAddresses.forEach(address => {
        expect(testPattern('bitcoin', address)).toBe(false);
      });
    });
  });

  describe('Date of Birth Pattern', () => {
    test('should match valid date formats', () => {
      const validDates = [
        '01/15/1990',
        '1/5/1990',
        '12/31/2000',
        '1990-01-15',
        '2000-12-31'
      ];

      validDates.forEach(date => {
        expect(testPattern('dateOfBirth', date)).toBe(true);
      });
    });

    test('should NOT match invalid dates', () => {
      const invalidDates = [
        '13/15/1990', // Invalid month
        '12/32/2000', // Invalid day
        '1890-01-15', // Too old
        '2090-01-15', // Future date
        '15/01/1990' // European format
      ];

      invalidDates.forEach(date => {
        expect(testPattern('dateOfBirth', date)).toBe(false);
      });
    });
  });

  describe('VIN Pattern', () => {
    test('should match valid VIN numbers', () => {
      const validVINs = [
        '1HGBH41JXMN109186',
        'JH4KA8260MC000000',
        '2C3CDXCT2CH237648'
      ];

      validVINs.forEach(vin => {
        expect(testPattern('vin', vin)).toBe(true);
      });
    });

    test('should NOT match invalid VINs', () => {
      const invalidVINs = [
        '1HGBH41JXMN10918', // Too short (16 chars)
        '1HGBH41JXMN1091866', // Too long (18 chars)
        '1HGBH41IXMN109186', // Contains I (not allowed)
        '1HGBH41OXMN109186' // Contains O (not allowed)
      ];

      invalidVINs.forEach(vin => {
        expect(testPattern('vin', vin)).toBe(false);
      });
    });
  });

  describe('License Plate Pattern', () => {
    test('should match valid license plate formats', () => {
      const validPlates = [
        'ABC-1234',
        'XYZ 789',
        'AB123',
        '7B2K890',
        'ABC1234',
        '123ABC'
      ];

      validPlates.forEach(plate => {
        expect(testPattern('licensePlate', plate)).toBe(true);
      });
    });

    test('should NOT match invalid license plates', () => {
      const invalidPlates = [
        'A', // Too short
        'ABCDEFGHIJK', // Too long
        'abc-1234' // Lowercase (pattern expects uppercase)
      ];

      invalidPlates.forEach(plate => {
        expect(testPattern('licensePlate', plate)).toBe(false);
      });
    });
  });

  describe('Medical Record Number Pattern', () => {
    test('should match valid MRN formats', () => {
      const validMRNs = [
        'MRN: 1234567',
        'MRN 1234567',
        'MR: 123456',
        'Medical Record #9876543',
        'Medical Record: 1234567890'
      ];

      validMRNs.forEach(mrn => {
        expect(testPattern('medicalRecord', mrn)).toBe(true);
      });
    });

    test('should NOT match invalid MRN formats', () => {
      const invalidMRNs = [
        '1234567', // No prefix
        'MRN 12345', // Too short
        'Record: 1234567' // Wrong prefix
      ];

      invalidMRNs.forEach(mrn => {
        expect(testPattern('medicalRecord', mrn)).toBe(false);
      });
    });
  });

  describe('Multiple Patterns in Text', () => {
    test('should find all patterns in mixed text', () => {
      const text = 'Call 555-123-4567 or email test@example.com. Payment: $99.99 to card 4532-1234-5678-9010';

      expect(getMatches('phone', text)).toContain('555-123-4567');
      expect(getMatches('email', text)).toContain('test@example.com');
      expect(getMatches('dollar', text)).toContain('$99.99');
      expect(getMatches('creditCard', text)).toContain('4532-1234-5678-9010');
    });

    test('should handle overlapping patterns correctly', () => {
      const text = 'Account: 123456789 Routing: 021000021';

      // Both should be 9 digits but routing number pattern should be more specific
      const accountMatches = getMatches('bankAccount', text);
      const routingMatches = getMatches('routingNumber', text);

      expect(accountMatches.length).toBeGreaterThan(0);
      expect(routingMatches.length).toBeGreaterThan(0);
    });
  });
});