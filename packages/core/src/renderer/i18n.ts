export type Catalog = Record<string, string>;
export type Catalogs = Record<string, Catalog>;

/**
 * One translator over a set of catalogs. A missing key falls back to the first
 * language and then to the key itself, so a gap is visible but never fatal.
 */
export function createTranslator(catalogs: Catalogs, fallback = Object.keys(catalogs)[0]) {
  return function translate(locale: string, key: string, parameters: Record<string, string | number> = {}) {
    const text = catalogs[locale]?.[key] ?? catalogs[fallback]?.[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (_match, name: string) => String(parameters[name] ?? `{${name}}`));
  };
}

/** Every key both catalogs must share, and the placeholders they must agree on. */
export function compareCatalogs(a: Catalog, b: Catalog) {
  const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
  const missing = [
    ...Object.keys(a).filter(key => !(key in b)).map(key => `only in the first catalog: ${key}`),
    ...Object.keys(b).filter(key => !(key in a)).map(key => `only in the second catalog: ${key}`),
  ];
  const mismatched = Object.keys(a)
    .filter(key => key in b && String(placeholders(a[key])) !== String(placeholders(b[key])))
    .map(key => `different placeholders: ${key}`);
  return [...missing, ...mismatched];
}
