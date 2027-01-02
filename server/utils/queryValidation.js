const MAX_QUERY_STRING_LENGTH = 100;
const MAX_CATALOG_RESULTS = 100;
const MAX_PRICE_LIMIT = 10000000;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseScalarString(raw, fieldName, maxLen = MAX_QUERY_STRING_LENGTH) {
  if (raw === undefined) return { value: undefined };
  if (typeof raw !== 'string') {
    return { error: `${fieldName} must be a single text value.` };
  }
  const trimmed = raw.trim();
  if (trimmed.length > maxLen) {
    return { error: `${fieldName} must not exceed ${maxLen} characters.` };
  }
  return { value: trimmed || undefined };
}

function parseFiniteNumber(raw, fieldName, { min = 0, max = MAX_PRICE_LIMIT } = {}) {
  if (raw === undefined) return { value: undefined };
  if (typeof raw !== 'string') {
    return { error: `${fieldName} must be a valid number.` };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { value: undefined };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < min || num > max) {
    return { error: `${fieldName} must be a finite number between ${min} and ${max}.` };
  }
  return { value: num };
}

function validatePriceRange(minPrice, maxPrice) {
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    return 'minPrice cannot be greater than maxPrice.';
  }
  return null;
}

module.exports = {
  MAX_QUERY_STRING_LENGTH,
  MAX_CATALOG_RESULTS,
  MAX_PRICE_LIMIT,
  escapeRegex,
  parseScalarString,
  parseFiniteNumber,
  validatePriceRange,
};
