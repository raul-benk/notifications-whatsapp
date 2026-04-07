const CONTACT_ID_KEYS = ['contactId', 'contact_id', 'id'];

export function extractContactId(payload = {}) {
  for (const key of CONTACT_ID_KEYS) {
    const value = payload?.[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  const nestedId = payload?.contact?.id;
  if (typeof nestedId === 'string' && nestedId.trim()) {
    return nestedId.trim();
  }

  return null;
}
