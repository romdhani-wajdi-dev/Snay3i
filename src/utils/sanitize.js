/**
 * Input sanitization utilities for Sna3i
 * Prevents injection attacks and ensures data integrity
 */

/**
 * Sanitize a text string: trim, limit length, strip control characters
 * @param {string} input - Raw user input
 * @param {number} maxLength - Maximum allowed length (default 500)
 * @returns {string} Sanitized string
 */
export const sanitizeText = (input, maxLength = 500) => {
  if (typeof input !== 'string') return '';
  return input
    .trim()
    // Remove null bytes and other dangerous control characters
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .substring(0, maxLength);
};

/**
 * Sanitize a display name
 */
export const sanitizeName = (input) => {
  return sanitizeText(input, 100);
};

/**
 * Sanitize a description / message
 */
export const sanitizeDescription = (input) => {
  return sanitizeText(input, 1000);
};

/**
 * Validate that a value looks like a valid coordinate
 */
export const isValidCoordinate = (lat, lng) => {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (isNaN(lat) || isNaN(lng)) return false;
  if (lat < -90 || lat > 90) return false;
  if (lng < -180 || lng > 180) return false;
  return true;
};

/**
 * Sanitize a numeric value, returning null if invalid
 */
export const sanitizeNumber = (input, min = 0, max = 999999) => {
  const num = Number(input);
  if (isNaN(num) || num < min || num > max) return null;
  return num;
};
