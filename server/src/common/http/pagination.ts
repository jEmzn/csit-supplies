export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Slice an in-memory list into the contract's `{ items, total, page, pageSize }`. */
export function paginate<T>(all: T[], page: number, pageSize: number): Page<T> {
  const start = (page - 1) * pageSize;
  return { items: all.slice(start, start + pageSize), total: all.length, page, pageSize };
}
