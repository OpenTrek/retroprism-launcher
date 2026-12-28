/** Stable object keys; array order remains part of the configuration. */
export function canonicalJson(value: unknown): string {
  function order(item: unknown): unknown {
    if (Array.isArray(item)) return item.map(order);
    if (item !== null && typeof item === 'object') {
      return Object.fromEntries(Object.entries(item)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, child]) => [key, order(child)]));
    }
    return item;
  }
  return `${JSON.stringify(order(value), null, 2)}\n`;
}
