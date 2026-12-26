import { isLowStock } from './low-stock';

describe('isLowStock', () => {
  it('is low when balance is at or below the reorder point', () => {
    expect(isLowStock(5, 5)).toBe(true);
    expect(isLowStock(3, 5)).toBe(true);
    expect(isLowStock(6, 5)).toBe(false);
  });

  it('treats an out-of-stock material as low even with reorder point 0', () => {
    expect(isLowStock(0, 0)).toBe(true);
    expect(isLowStock(1, 0)).toBe(false);
  });
});
