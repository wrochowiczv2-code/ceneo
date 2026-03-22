export function pickFields<T extends Record<string, unknown>>(
  obj: T,
  fields: string[],
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of fields) {
    if (field in obj) {
      result[field] = obj[field];
    }
  }
  return result;
}

export function reduceArray<T extends Record<string, unknown>>(
  items: T[],
  fields: string[],
  maxItems: number,
): { items: Record<string, unknown>[]; total: number; truncated: boolean } {
  const total = items.length;
  const truncated = total > maxItems;
  const sliced = items.slice(0, maxItems);
  return {
    items: sliced.map((item) => pickFields(item, fields)),
    total,
    truncated,
  };
}
