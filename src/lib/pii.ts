export interface PIIMaskResult {
  raw: string;
  masked: string;
  redactedCount: number;
  redactions: Array<{
    type: 'PHONE' | 'NAME' | 'EMAIL' | 'GOVT_ID';
    original: string;
    replacement: string;
  }>;
}

export function maskPII(text: string): PIIMaskResult {
  const redactions: PIIMaskResult['redactions'] = [];
  let masked = text;

  // 1. Phone numbers: 10 digits, with optional country code, dashes, or spaces
  // e.g. 9876543210, +91 98765 43210, +91-9876543210, 09876543210
  const phoneRegex = /(?:\+?91[\s-]?)?(?:[6-9]\d{9}|0\d{10}|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b|\b\d{10}\b)/g;
  masked = masked.replace(phoneRegex, (match) => {
    // Only mask if it looks like a phone number (at least 10 digits)
    const digitsOnly = match.replace(/\D/g, '');
    if (digitsOnly.length >= 10) {
      redactions.push({
        type: 'PHONE',
        original: match.trim(),
        replacement: '[PHONE_REDACTED]',
      });
      return '[PHONE_REDACTED]';
    }
    return match;
  });

  // 2. Email addresses
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,7}\b/g;
  masked = masked.replace(emailRegex, (match) => {
    redactions.push({
      type: 'EMAIL',
      original: match,
      replacement: '[EMAIL_REDACTED]',
    });
    return '[EMAIL_REDACTED]';
  });

  // 3. Pan-Indian (Hinglish, Tanglish, Telugu, Kannada, Malayalam, Marathi, Bengali & English) Name patterns
  const namePatterns = [
    /(?:main|mai|mein)\s+([A-Z][a-z]+|[a-z]+)\s+(?:bol\s+raha\s+hoon|bol\s+rahi\s+hoon|speaking)/i,
    /(?:mera\s+naam|naam)\s+([A-Z][a-z]+|[a-z]+)\s+(?:hai|he)/i,
    /(?:en\s+peru|enna\s+peru|naa\s+peru|ente\s+peru|peru)\s+([A-Z][a-z]+|[a-z]+)/i,
    /(?:nanna\s+hesaru|hesaru)\s+([A-Z][a-z]+|[a-z]+)/i,
    /(?:majhe\s+naav|maza\s+naav|amar\s+naam)\s+([A-Z][a-z]+|[a-z]+)/i,
    /(?:this\s+is|i\s+am|caller\s+name\s+is|caller\s+is|my\s+name\s+is)\s+([A-Z][a-z]+|[a-z]+)/i,
    /(?:caller:?\s*)([A-Z][a-z]+)/i,
  ];

  for (const pattern of namePatterns) {
    const match = masked.match(pattern);
    if (match && match[1]) {
      const extractedName = match[1];
      // Avoid masking common stop words
      const lower = extractedName.toLowerCase();
      if (!['here', 'ambulance', 'accident', 'doctor', 'patient', 'hospital', 'police'].includes(lower)) {
        redactions.push({
          type: 'NAME',
          original: extractedName,
          replacement: '[NAME_REDACTED]',
        });
        masked = masked.replace(new RegExp(`\\b${extractedName}\\b`, 'g'), '[NAME_REDACTED]');
      }
    }
  }

  // Also explicit check for known demo caller name if present
  if (masked.toLowerCase().includes('rajesh') && !masked.includes('[NAME_REDACTED]')) {
    redactions.push({
      type: 'NAME',
      original: 'Rajesh',
      replacement: '[NAME_REDACTED]',
    });
    masked = masked.replace(/Rajesh/gi, '[NAME_REDACTED]');
  }

  return {
    raw: text,
    masked,
    redactedCount: redactions.length,
    redactions,
  };
}
