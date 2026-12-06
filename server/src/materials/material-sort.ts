import { compareNames } from '../common/collation';

export type MaterialSort = 'name' | 'frequency';

/**
 * FR-05 / 01-domain §3.3
 * - name:      alphabetical by name
 * - frequency: number of RequisitionItems of *this requester* with issuedQty > 0, desc; ties by name
 */
export function sortMaterials<T extends { id: number; name: string }>(
  materials: T[],
  sort: MaterialSort,
  frequency: Map<number, number> = new Map(),
): T[] {
  return [...materials].sort((a, b) => {
    if (sort === 'frequency') {
      const diff = (frequency.get(b.id) ?? 0) - (frequency.get(a.id) ?? 0);
      if (diff !== 0) return diff;
    }
    return compareNames(a.name, b.name) || a.id - b.id;
  });
}

/** Count issued items per material (input: materialIds of items with issuedQty > 0). */
export function countFrequency(materialIds: number[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const id of materialIds) map.set(id, (map.get(id) ?? 0) + 1);
  return map;
}
