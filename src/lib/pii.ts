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

// Digit character class covering Latin + Devanagari + Tamil + Telugu + Kannada + Malayalam + Bengali
const INDIC_DIGIT_CLASS = '0-9\\u0966-\\u096F\\u0BE6-\\u0BEF\\u0C66-\\u0C6F\\u0CE6-\\u0CEF\\u0D66-\\u0D6F\\u09E6-\\u09EF';

function normalizeDigits(str: string): string {
  let out = '';
  for (const ch of str) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp >= 0x30 && cp <= 0x39) out += ch;
    else if (cp >= 0x0966 && cp <= 0x096f) out += String(cp - 0x0966); // Devanagari
    else if (cp >= 0x0be6 && cp <= 0x0bef) out += String(cp - 0x0be6); // Tamil
    else if (cp >= 0x0c66 && cp <= 0x0c6f) out += String(cp - 0x0c66); // Telugu
    else if (cp >= 0x0ce6 && cp <= 0x0cef) out += String(cp - 0x0ce6); // Kannada
    else if (cp >= 0x0d66 && cp <= 0x0d6f) out += String(cp - 0x0d66); // Malayalam
    else if (cp >= 0x09e6 && cp <= 0x09ef) out += String(cp - 0x09e6); // Bengali
  }
  return out;
}

// Match phone sequences with optional +91 / 0 prefix and arbitrary spaces/dashes/dots between digits
// (handles "98400 12345", "98 400 123 45", "9 8 4 0 0 1 2 3 4 5", "+91-98765-43210", Indic digits)
const PHONE_CANDIDATE_REGEX = new RegExp(
  `(?:\\+?[${INDIC_DIGIT_CLASS}][${INDIC_DIGIT_CLASS}\\s.\\-]{8,24}[${INDIC_DIGIT_CLASS}])`,
  'g'
);

const STOP_WORDS = new Set([
  'here',
  'ambulance',
  'accident',
  'doctor',
  'patient',
  'hospital',
  'police',
  'urgent',
  'emergency',
  'hai',
  'he',
  'is',
  'the',
]);

// Non-whitespace token (works for both Latin and all Indic Unicode scripts, stopping before punctuation)
const WORD = '([^\\s,.;:!?।|"\'()\\[\\]]+)';

const NAME_PATTERNS: RegExp[] = [
  // Romanized Hinglish / Hindi
  new RegExp(`((?:main|mai|mein)\\s+)${WORD}(\\s+(?:bol\\s+raha\\s+hoon|bol\\s+rahi\\s+hoon|bol\\s+raha|bol\\s+rahi|speaking))`, 'gi'),
  new RegExp(`((?:mera\\s+naam|naam)\\s+)${WORD}(?=\\s+(?:hai|he)\\b|[\\s,.;:!?]|$)`, 'gi'),
  // Romanized Tanglish / Telugu / Malayalam / Kannada / Marathi / Bengali
  new RegExp(`((?:en\\s+peru|enna\\s+peru|en\\s+peyar|naa\\s+peru|ente\\s+peru|peru)\\s+)${WORD}`, 'gi'),
  new RegExp(`((?:nanna\\s+hesaru|hesaru)\\s+)${WORD}`, 'gi'),
  new RegExp(`((?:majhe\\s+naav|maza\\s+naav|mazha\\s+naav|amar\\s+naam)\\s+)${WORD}`, 'gi'),
  // English
  new RegExp(`((?:this\\s+is|i\\s+am|caller\\s+name\\s+is|caller\\s+is|my\\s+name\\s+is)\\s+)${WORD}`, 'gi'),
  new RegExp(`(caller:?\\s+)${WORD}`, 'gi'),
  // Devanagari (Hindi & Marathi)
  new RegExp(`((?:मेरा\\s+नाम|माझे\\s+नाव|माझं\\s+नाव)\\s+)${WORD}`, 'gu'),
  new RegExp(`(मैं\\s+)${WORD}(\\s+बोल\\s+(?:रहा|रही))`, 'gu'),
  // Tamil
  new RegExp(`((?:என்\\s+பெயர்|என்\\s+பேரு|என்னுடைய\\s+பெயர்)\\s+)${WORD}`, 'gu'),
  // Telugu
  new RegExp(`(నా\\s+పేరు\\s+)${WORD}`, 'gu'),
  // Kannada
  new RegExp(`(ನನ್ನ\\s+ಹೆಸರು\\s+)${WORD}`, 'gu'),
  // Malayalam (with or without ZWJ)
  new RegExp(`((?:എന്റെ\\s+പേര്|എൻ്റെ\\s+പേര്)\\s+)${WORD}`, 'gu'),
  // Bengali
  new RegExp(`(আমার\\s+নাম\\s+)${WORD}`, 'gu'),
];

export function maskPII(text: string): PIIMaskResult {
  const redactions: PIIMaskResult['redactions'] = [];
  let masked = text;

  // 1. Phone numbers (Latin + Indic digits, grouped/spaced/dashed, with or without +91/0)
  masked = masked.replace(PHONE_CANDIDATE_REGEX, (match) => {
    const digits = normalizeDigits(match);
    // Indian phone numbers: 10 digits, or 11 starting with 0, or 12 starting with 91
    const isValidIndianPhone =
      digits.length === 10 ||
      (digits.length === 11 && digits.startsWith('0')) ||
      (digits.length === 12 && digits.startsWith('91'));

    if (isValidIndianPhone) {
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
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,7}\b/g;
  masked = masked.replace(emailRegex, (match) => {
    redactions.push({
      type: 'EMAIL',
      original: match,
      replacement: '[EMAIL_REDACTED]',
    });
    return '[EMAIL_REDACTED]';
  });

  // 3. Pan-Indian (Romanized + Indic-script) Name patterns
  for (const pattern of NAME_PATTERNS) {
    pattern.lastIndex = 0;
    masked = masked.replace(pattern, (fullMatch, prefix: string, nameToken: string, suffix?: string) => {
      if (!nameToken || nameToken === '[NAME_REDACTED]') return fullMatch;
      const lower = nameToken.toLowerCase();
      if (STOP_WORDS.has(lower)) return fullMatch;

      redactions.push({
        type: 'NAME',
        original: nameToken,
        replacement: '[NAME_REDACTED]',
      });
      const tail = typeof suffix === 'string' ? suffix : '';
      return `${prefix}[NAME_REDACTED]${tail}`;
    });
  }

  return {
    raw: text,
    masked,
    redactedCount: redactions.length,
    redactions,
  };
}
