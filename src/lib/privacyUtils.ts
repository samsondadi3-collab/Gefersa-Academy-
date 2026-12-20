/**
 * Masks sensitive personal contact strings for display on profiles,
 * directories, and shared screens until explicitly revealed.
 */
export function maskEmail(email?: string | null): string {
  const clean = (email || '').trim();
  if (!clean) return '—';
  const atIndex = clean.indexOf('@');
  if (atIndex <= 0) return '••••••';
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  const visibleLocal = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visibleLocal}••••@${domain}`;
}

export function maskPhone(phone?: string | null): string {
  const clean = (phone || '').trim();
  if (!clean) return '—';
  if (clean.length <= 4) return '••••';
  const prefix = clean.startsWith('+251') ? '+251 ' : clean.slice(0, 2);
  const tail = clean.slice(-2);
  return `${prefix}••• ••${tail}`;
}

export function maskText(value?: string | null): string {
  const clean = (value || '').trim();
  if (!clean) return '—';
  return '••••••••••';
}
