const digits = (s) => String(s || '').replace(/[^0-9X]/gi, '').toUpperCase();

// A printed ISBN, if its check digit is right (so a misread digit can't fetch the
// wrong book). Returns the bare digits or null.
export function validIsbn(raw) {
  const d = digits(raw);
  if (/^\d{13}$/.test(d)) {
    const sum = [...d].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
    return sum % 10 === 0 ? d : null;
  }
  if (/^\d{9}[\dX]$/.test(d)) {
    const sum = [...d].reduce((s, c, i) => s + (c === 'X' ? 10 : Number(c)) * (10 - i), 0);
    return sum % 11 === 0 ? d : null;
  }
  return null;
}
