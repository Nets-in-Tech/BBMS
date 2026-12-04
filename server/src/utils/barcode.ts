import { randomBytes } from 'node:crypto';

// Ambiguity-free alphanumeric set (omits 0, O, 1, I) for reliable visual & scanner reading
const BARCODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SUFFIX_LENGTH = 6;

/**
 * Generates a unique, human-readable blood bag code formatted as BB-YYYYMMDD-XXXXXX.
 */
export function generateBagCode(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');

  const bytes = randomBytes(SUFFIX_LENGTH);
  let suffix = '';
  for (let i = 0; i < SUFFIX_LENGTH; i += 1) {
    const byte = bytes[i] ?? 0;
    suffix += BARCODE_ALPHABET[byte % BARCODE_ALPHABET.length] ?? 'A';
  }

  return `BB-${year}${month}${day}-${suffix}`;
}
