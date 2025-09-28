const PROFILE_PRESETS = {
  default: {
    id: 'default',
    name: 'Default',
    icon: '⚙️',
    description: 'Basic privacy protection for everyday browsing',
    builtin: true,
    customPatterns: [],
    switches: {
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
    }
  },

  developer: {
    id: 'developer',
    name: 'Developer',
    icon: '💻',
    description: 'Hide technical identifiers and API keys',
    builtin: true,
    customPatterns: [],
    switches: {
      phone: false,
      email: false,
      ssn: false,
      creditCard: false,
      dollar: false,
      passport: false,
      driversLicense: false,
      dateOfBirth: false,
      bankAccount: false,
      routingNumber: false,
      iban: false,
      bitcoin: false,
      url: true,
      ipAddress: true,
      macAddress: true,
      apiKey: true,
      jwtToken: true,
      uuid: true,
      medicalRecord: false,
      insuranceId: false,
      vin: false,
      licensePlate: false
    }
  },

  financial: {
    id: 'financial',
    name: 'Financial',
    icon: '💰',
    description: 'Maximum protection for financial information',
    builtin: true,
    customPatterns: [],
    switches: {
      phone: false,
      email: false,
      ssn: false,
      creditCard: true,
      dollar: true,
      passport: false,
      driversLicense: false,
      dateOfBirth: false,
      bankAccount: true,
      routingNumber: true,
      iban: true,
      bitcoin: true,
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
    }
  },

  healthcare: {
    id: 'healthcare',
    name: 'Healthcare',
    icon: '🏥',
    description: 'HIPAA-compliant sensitive health information',
    builtin: true,
    customPatterns: [],
    switches: {
      phone: true,
      email: true,
      ssn: true,
      creditCard: false,
      dollar: false,
      passport: true,
      driversLicense: true,
      dateOfBirth: true,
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
      medicalRecord: true,
      insuranceId: true,
      vin: false,
      licensePlate: false
    }
  },

  personal: {
    id: 'personal',
    name: 'Personal Privacy',
    icon: '🔒',
    description: 'Comprehensive personal identifier protection',
    builtin: true,
    customPatterns: [],
    switches: {
      phone: true,
      email: true,
      ssn: true,
      creditCard: false,
      dollar: false,
      passport: true,
      driversLicense: true,
      dateOfBirth: true,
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
    }
  },

  maximum: {
    id: 'maximum',
    name: 'Maximum',
    icon: '🛡️',
    description: 'Blur everything - maximum privacy protection',
    builtin: true,
    customPatterns: [],
    switches: {
      phone: true,
      email: true,
      ssn: true,
      creditCard: true,
      dollar: true,
      passport: true,
      driversLicense: true,
      dateOfBirth: true,
      bankAccount: true,
      routingNumber: true,
      iban: true,
      bitcoin: true,
      url: true,
      ipAddress: true,
      macAddress: true,
      apiKey: true,
      jwtToken: true,
      uuid: true,
      medicalRecord: true,
      insuranceId: true,
      vin: true,
      licensePlate: true
    }
  },

  presentation: {
    id: 'presentation',
    name: 'Presentation',
    icon: '📺',
    description: 'Minimal blurring for screen sharing and demos',
    builtin: true,
    customPatterns: [],
    switches: {
      phone: false,
      email: true,
      ssn: false,
      creditCard: false,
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
    }
  },

  business: {
    id: 'business',
    name: 'Business',
    icon: '📋',
    description: 'Professional and legal document protection',
    builtin: true,
    customPatterns: [],
    switches: {
      phone: false,
      email: false,
      ssn: true,
      creditCard: true,
      dollar: false,
      passport: true,
      driversLicense: true,
      dateOfBirth: false,
      bankAccount: true,
      routingNumber: true,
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
    }
  }
};

function getAllPresetProfiles() {
  return Object.values(PROFILE_PRESETS);
}

function getPresetProfile(id) {
  return PROFILE_PRESETS[id] || null;
}

function getPresetProfileIds() {
  return Object.keys(PROFILE_PRESETS);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { PROFILE_PRESETS, getAllPresetProfiles, getPresetProfile, getPresetProfileIds };
}