import { describe, it, expect } from 'vitest';
import { maskPII } from './pii';

describe('maskPII pan-Indian phone and name redaction', () => {
  it('masks Latin phone numbers with spaces, dashes, single-digit spacing, +91 and leading 0', () => {
    const cases = [
      'Call me at 98400 12345 urgently',
      'Number is 98 400 123 45',
      'Digits: 9 8 4 0 0 1 2 3 4 5',
      'Phone +91 98400-12345 please',
      'Contact 09840012345 now',
    ];
    for (const c of cases) {
      const res = maskPII(c);
      expect(res.masked).toContain('[PHONE_REDACTED]');
      expect(res.redactedCount).toBe(1);
    }
  });

  it('masks Indic-script digit phone numbers (Devanagari, Tamil, Telugu, Kannada, Malayalam, Bengali)', () => {
    const cases = [
      'फोन ९८७६५ ४३२१०',
      'எண் ௯௮௪௦௦ ௧௨௩௪௫',
      'ఫోన్ ౯౮౪౮౦ ౧౨౩౪౫',
      'ಫೋನ್ ೯೯೦೦೧ ೧೨೨೩೩',
      'ഫോൺ ൯൪൪൭൦ ൧൨൩൪൫',
      'ফোন ৯৮৩০০ ১২৩৪৫',
    ];
    for (const c of cases) {
      const res = maskPII(c);
      expect(res.masked).toContain('[PHONE_REDACTED]');
      expect(res.redactedCount).toBe(1);
    }
  });

  it('masks Indic-script names across all 8 supported languages', () => {
    const cases: Array<[string, string]> = [
      ['என் பெயர் கார்த்திக், அவசர உதவி வேண்டும்', 'கார்த்திக்'],
      ['என் பேரு சரவணன், ஆக்சிடென்ட் ஆகிடுச்சு', 'சரவணன்'],
      ['मेरा नाम राजेश है, एक्सीडेंट हुआ है', 'राजेश'],
      ['मैं प्रिया बोल रही हूँ, तुरंत एम्बुलेंस भेजो', 'प्रिया'],
      ['నా పేరు సురేష్, ఇక్కడ యాక్సిడెంట్ అయింది', 'సురేష్'],
      ['ನನ್ನ ಹೆಸರು ಅರ್ಜುನ್, ಆಂಬ್ಯುಲೆನ್ಸ್ ಕಳಿಸಿ', 'ಅರ್ಜುನ್'],
      ['എന്റെ പേര് വിവേക്, ഉടൻ ആംബുലൻസ് വേണം', 'വിവേക്'],
      ['माझे नाव रोहन, अपघात झाला आहे', 'रोहन'],
      ['আমার নাম সৌরভ, অ্যাম্বুলেন্স পাঠান', 'সৌরভ'],
      ['My name is Priya, heavy bleeding on MG Road', 'Priya'],
    ];

    for (const [input, name] of cases) {
      const res = maskPII(input);
      expect(res.masked).toContain('[NAME_REDACTED]');
      expect(res.masked).not.toContain(name);
      expect(res.redactedCount).toBe(1);
    }
  });

  it('returns redactedCount = 0 when no PII is present', () => {
    const res = maskPII('MG Road bus stop kitta accident aagiduchu, heavy bleeding');
    expect(res.redactedCount).toBe(0);
    expect(res.masked).toBe('MG Road bus stop kitta accident aagiduchu, heavy bleeding');
  });
});
