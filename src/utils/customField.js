function normalizeKey(value) {
  if (!value || typeof value !== 'string') return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
}

export function getCustomFieldValue(contact, targetKey) {
  const fields = Array.isArray(contact?.customFields) ? contact.customFields : [];
  if (!targetKey) return null;

  const normalizedTarget = normalizeKey(targetKey);

  for (const field of fields) {
    const candidates = [
      field?.key,
      field?.name,
      field?.fieldKey,
      field?.id,
      field?.customFieldId,
    ].filter(Boolean);

    for (const candidate of candidates) {
      if (normalizeKey(String(candidate)) === normalizedTarget) {
        return field?.value ?? field?.fieldValue ?? null;
      }
    }
  }

  return null;
}
