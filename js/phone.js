// A Bangladeshi mobile number in any common form (Bangla digits, +88, spaces) → 01XXXXXXXXX, else null.
// Kept apart from store.js so the offer page can check a number without loading the database code.
export function normalizePhone(input) {
  let p = String(input || '').replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[\s\-()]/g, '');
  if (p.startsWith('+')) p = p.slice(1);
  if (p.startsWith('880')) p = p.slice(2);
  else if (p.startsWith('88')) p = p.slice(2);
  return /^01[3-9]\d{8}$/.test(p) ? p : null;
}
