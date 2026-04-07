export function normalizeBrazilPhone(input) {
  if (!input || typeof input !== 'string') return null;

  const digits = input.replace(/\D/g, '');
  if (!digits) return null;

  let normalizedDigits = digits;

  if (normalizedDigits.startsWith('55')) {
    normalizedDigits = normalizedDigits;
  } else if (normalizedDigits.length === 10 || normalizedDigits.length === 11) {
    normalizedDigits = `55${normalizedDigits}`;
  } else {
    return null;
  }

  if (normalizedDigits.length < 12 || normalizedDigits.length > 13) {
    return null;
  }

  return `+${normalizedDigits}`;
}
