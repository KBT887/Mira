// Street addresses: "<number> <1-3 words> <street type>". Words that are plain English connectors
// ("3 columns all the way down", "3 lanes down the road") never count as part of an address.
const ADDRESS_STOP_WORDS = ['the', 'a', 'an', 'of', 'to', 'in', 'on', 'at', 'and', 'or', 'for', 'all', 'down', 'up', 'out',
  'is', 'are', 'was', 'with', 'by', 'from', 'that', 'this', 'it', 'as', 'but', 'not', 'no', 'way'];
const ADDRESS_STOP = ADDRESS_STOP_WORDS.flatMap(w => [w, w[0].toUpperCase() + w.slice(1), w.toUpperCase()]).join('|');
const ADDRESS_MIDDLE = `(?:(?!(?:${ADDRESS_STOP})\\b)[A-Za-z0-9'.-]+\\s+){1,3}`;
// Unambiguous street types match in any case; verbs and nouns that double as street types
// (drive, lane, court, way) and abbreviations only match capitalised or upper-case.
const STREET_ANY_CASE = new RegExp(`\\b\\d{1,5}\\s+${ADDRESS_MIDDLE}(?:street|avenue|road|boulevard|crescent)\\b`, 'i');
const STREET_CAPITALISED = new RegExp(
  `\\b\\d{1,5}\\s+${ADDRESS_MIDDLE}(?:(?:Drive|DRIVE|Lane|LANE|Court|COURT|St|ST|Ave|AVE|Rd|RD|Blvd|BLVD|Dr|DR|Ln|LN|Ct|CT)\\b` +
  `|(?:Way|WAY)(?=\\s*(?:$|[,.;:)\\]"'])))`);

const PRIVACY_PATTERNS = [
  ['Windows user path', /[A-Za-z]:[\\/]+Users[\\/]/i],
  ['POSIX home path', /(?:^|[^A-Za-z0-9_])(?:\/users\/|\/home\/)[A-Za-z0-9._-]+/i],
  ['POSIX root or mount path', /(?:^|[^A-Za-z0-9_])(?:\/root\/|\/mnt\/[a-z0-9_-]+\/|\/[a-z]\/users\/|~[\\/])/i],
  ['home variable', /%(?:USERPROFILE|APPDATA|LOCALAPPDATA|HOMEPATH|HOMEDRIVE)%|\$\{?HOME\}?(?![A-Za-z0-9_])|\$env:USERPROFILE/i],
  ['Windows drive path', /\b[A-Za-z]:[\\/]+[^\s"'`]+/],
  ['network share path', /(?:^|[\s"'`(=])(?:\\\\|\/\/)[^\s\\/]+[\\/][^\s"'`]+/],
  ['file URI', /file:\/\//i],
  ['data URI', /data:image\//i],
  ['email address', /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/],
  ['phone number', /(?<![A-Za-z0-9])(?:\+?1[-.\s]?)?\(?[2-9]\d{2}\)?[-.\s]?[2-9]\d{2}[-.\s]?\d{4}(?![A-Za-z0-9])/],
  ['phone number', /(?<![A-Za-z0-9])\+\d{1,3}[-.\s]?\(?\d{1,4}\)?(?:[-.\s]?\d{2,4}){2,4}(?!\d)/],
  ['street address', STREET_ANY_CASE],
  ['street address', STREET_CAPITALISED],
  ['parent traversal', /(?:^|[^A-Za-z0-9_])(?:\.|%2e){2}(?:[\\/]|%2f|%5c)/i],
  ['image file reference', /\.(?:png|jpe?g|webp|gif|svg|avif|bmp|tiff?|heic|heif)\b/i],
];

export function privacyFindings(values) {
  const labels = new Set();
  for (const [label, pattern] of PRIVACY_PATTERNS) {
    if (values.some(value => pattern.test(value))) labels.add(label);
  }
  return [...labels];
}
