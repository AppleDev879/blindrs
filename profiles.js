const BLUR_PROFILES = {
  personalIdentifiers: {
    label: "Personal Identifiers",
    icon: "🔍",
    order: 1,
    profiles: {
      phone: {
        id: "phone",
        name: "Phone Numbers",
        pattern: /(?<![A-Z0-9])(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}(?![0-9])|(?<![A-Z0-9])\d{3}[-.\s]\d{3}[-.\s]\d{4}(?![0-9])|(?<![A-Z0-9])\(\d{3}\)\s?\d{3}[-.\s]\d{4}(?![0-9])/g,
        defaultEnabled: true,
        examples: ["555-123-4567", "(555) 987-6543", "+1-555-222-1111"]
      },
      ssn: {
        id: "ssn",
        name: "Social Security Numbers",
        pattern: /\b\d{3}-\d{2}-\d{4}\b/g,
        defaultEnabled: true,
        examples: ["123-45-6789"]
      },
      passport: {
        id: "passport",
        name: "Passport Numbers",
        pattern: /\b[A-Z]{1,2}\d{6,9}\b/g,
        defaultEnabled: false,
        examples: ["A12345678", "AB1234567"]
      },
      driversLicense: {
        id: "driversLicense",
        name: "Driver's License Numbers",
        pattern: /\b[A-Z]{1,2}\d{5,8}\b|\b\d{7,9}\b/g,
        defaultEnabled: false,
        examples: ["D1234567", "12345678"]
      },
      dateOfBirth: {
        id: "dateOfBirth",
        name: "Dates of Birth",
        pattern: /\b(?:0?[1-9]|1[0-2])\/(?:0?[1-9]|[12]\d|3[01])\/(?:19\d{2}|20(?:0[0-9]|1[0-9]|2[0-5]))\b|\b(?:19\d{2}|20(?:0[0-9]|1[0-9]|2[0-5]))-(?:0?[1-9]|1[0-2])-(?:0?[1-9]|[12]\d|3[01])\b/g,
        defaultEnabled: false,
        examples: ["01/15/1990", "1990-01-15"]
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
        defaultEnabled: true,
        examples: ["4532-1234-5678-9010", "3782 822463 10005"]
      },
      dollar: {
        id: "dollar",
        name: "Dollar Amounts",
        pattern: /\$(?:\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\d+(?:\.\d{2})?)(?!\d|,|\.)/g,
        defaultEnabled: true,
        examples: ["$1,234.56", "$999.99"]
      },
      bankAccount: {
        id: "bankAccount",
        name: "Bank Account Numbers",
        pattern: /\b\d{8,17}\b/g,
        defaultEnabled: false,
        examples: ["123456789012"]
      },
      routingNumber: {
        id: "routingNumber",
        name: "Routing Numbers",
        pattern: /\b\d{9}\b/g,
        defaultEnabled: false,
        examples: ["021000021"]
      },
      iban: {
        id: "iban",
        name: "IBAN Numbers",
        pattern: /\b(?:AD|AE|AL|AT|AZ|BA|BE|BG|BH|BR|BY|CH|CR|CY|CZ|DE|DK|DO|EE|EG|ES|FI|FO|FR|GB|GE|GI|GL|GR|GT|HR|HU|IE|IL|IS|IT|JO|KW|KZ|LB|LC|LI|LT|LU|LV|MC|MD|ME|MK|MR|MT|MU|NL|NO|PK|PL|PS|PT|QA|RO|RS|SA|SE|SI|SK|SM|TN|TR|UA|VG|XK)\d{2}[A-Z0-9]{1,30}\b/g,
        defaultEnabled: false,
        examples: ["GB82WEST12345698765432"]
      },
      bitcoin: {
        id: "bitcoin",
        name: "Bitcoin Addresses",
        pattern: /\b[13][a-km-zA-HJ-NP-Z1-9]{25,34}\b|bc1[a-z0-9]{39,87}\b/g,
        defaultEnabled: false,
        examples: ["1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa"]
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
        pattern: /\b[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}|(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?))\b/g,
        defaultEnabled: true,
        examples: ["john.doe@example.com", "support@company.org"]
      },
      url: {
        id: "url",
        name: "URLs",
        pattern: /https?:\/\/(?:www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b(?:[-a-zA-Z0-9()@:%_\+.~#?&\/=]*)/g,
        defaultEnabled: false,
        examples: ["https://example.com", "http://www.example.org/path"]
      },
      ipAddress: {
        id: "ipAddress",
        name: "IP Addresses",
        pattern: /(?<=^|[^0-9.])(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(?![0-9.])/g,
        defaultEnabled: false,
        examples: ["192.168.1.1", "10.0.0.1"]
      },
      macAddress: {
        id: "macAddress",
        name: "MAC Addresses",
        pattern: /(?<=^|[^0-9A-Fa-f:\-])(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}(?![0-9A-Fa-f:\-])/g,
        defaultEnabled: false,
        examples: ["00:1A:2B:3C:4D:5E"]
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
        pattern: /\b(?:api[_-]?key|apikey)[\s:=]\s*["']?[a-zA-Z0-9_\-]{20,}/gi,
        defaultEnabled: false,
        examples: ["api_key: sk_live_abc123def456"]
      },
      jwtToken: {
        id: "jwtToken",
        name: "JWT Tokens",
        pattern: /\beyJ[a-zA-Z0-9_-]*\.eyJ[a-zA-Z0-9_-]*\.[a-zA-Z0-9_-]*\b/g,
        defaultEnabled: false,
        examples: ["eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U"]
      },
      uuid: {
        id: "uuid",
        name: "UUIDs",
        pattern: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
        defaultEnabled: false,
        examples: ["550e8400-e29b-41d4-a716-446655440000"]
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
        pattern: /\b(?:MRN|MR|Medical Record)[\s:#]*\d{6,10}\b/gi,
        defaultEnabled: false,
        examples: ["MRN: 1234567"]
      },
      insuranceId: {
        id: "insuranceId",
        name: "Insurance ID Numbers",
        pattern: /\b[A-Z]{3}\d{9,12}\b/g,
        defaultEnabled: false,
        examples: ["ABC123456789"]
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
        defaultEnabled: false,
        examples: ["1HGBH41JXMN109186"]
      },
      licensePlate: {
        id: "licensePlate",
        name: "License Plates",
        pattern: /\b[A-Z]{2,3}[-\s]?[0-9]{3,4}\b|\b[0-9]{2,3}[-\s]?[A-Z]{2,3}\b|\b[A-Z0-9]{6,7}\b/g,
        defaultEnabled: false,
        examples: ["ABC-1234", "XYZ 789"]
      }
    }
  }
};

const BLUR_PRESETS = {
  basic: {
    name: "Basic",
    description: "Original 5 profiles only",
    profiles: ["phone", "ssn", "email", "dollar", "creditCard"]
  },
  professional: {
    name: "Professional",
    description: "Business + financial data",
    profiles: ["phone", "ssn", "email", "dollar", "creditCard"]
  },
  security: {
    name: "High Security",
    description: "All profiles enabled",
    profiles: "all"
  }
};

function getAllProfileIds() {
  const ids = [];
  Object.values(BLUR_PROFILES).forEach(category => {
    Object.keys(category.profiles).forEach(profileId => {
      ids.push(profileId);
    });
  });
  return ids;
}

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

function getCategoryForProfile(profileId) {
  for (const [categoryId, category] of Object.entries(BLUR_PROFILES)) {
    if (category.profiles[profileId]) {
      return { id: categoryId, ...category };
    }
  }
  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    BLUR_PROFILES,
    BLUR_PRESETS,
    getAllProfileIds,
    getDefaultSettings,
    getProfileById,
    getCategoryForProfile
  };
}