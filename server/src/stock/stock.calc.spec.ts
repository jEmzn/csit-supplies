import { computeStockFigures, ItemRow } from './stock.calc';

describe('computeStockFigures (01-domain §3.1)', () => {
  const KNIFE = 1;
  const opening = [{ materialId: KNIFE, quantity: 30 }];
  const figures = (items: ItemRow[]) =>
    computeStockFigures([KNIFE], opening, [], items).get(KNIFE)!;
  const pick = (f: { balance: number; available: number }) => ({
    balance: f.balance,
    available: f.available,
  });

  // 01-domain §3.2 — the "มีด" (knife) scenario agreed on 6/12/69
  describe('§3.2 scenario', () => {
    it('start: 30 / 30', () => {
      expect(pick(figures([]))).toEqual({ balance: 30, available: 30 });
    });

    it('A submits 2 (PENDING): 30 / 28', () => {
      expect(
        pick(figures([{ materialId: KNIFE, requestedQty: 2, issuedQty: null, status: 'PENDING' }])),
      ).toEqual({
        balance: 30,
        available: 28,
      });
    });

    it('B also submits 2: 30 / 26', () => {
      const items: ItemRow[] = [
        { materialId: KNIFE, requestedQty: 2, issuedQty: null, status: 'PENDING' },
        { materialId: KNIFE, requestedQty: 2, issuedQty: null, status: 'PENDING' },
      ];
      expect(pick(figures(items))).toEqual({ balance: 30, available: 26 });
    });

    it('A acknowledged (issued 2): 28 / 26', () => {
      const items: ItemRow[] = [
        { materialId: KNIFE, requestedQty: 2, issuedQty: 2, status: 'ACKNOWLEDGED' },
        { materialId: KNIFE, requestedQty: 2, issuedQty: null, status: 'PENDING' },
      ];
      expect(pick(figures(items))).toEqual({ balance: 28, available: 26 });
    });

    it('B acknowledged (issued 2): 26 / 26', () => {
      const items: ItemRow[] = [
        { materialId: KNIFE, requestedQty: 2, issuedQty: 2, status: 'ACKNOWLEDGED' },
        { materialId: KNIFE, requestedQty: 2, issuedQty: 2, status: 'ACKNOWLEDGED' },
      ];
      expect(pick(figures(items))).toEqual({ balance: 26, available: 26 });
    });

    it('(alt) B cancels before acknowledgement: 28 / 28', () => {
      const items: ItemRow[] = [
        { materialId: KNIFE, requestedQty: 2, issuedQty: 2, status: 'ACKNOWLEDGED' },
        { materialId: KNIFE, requestedQty: 2, issuedQty: null, status: 'CANCELLED' },
      ];
      expect(pick(figures(items))).toEqual({ balance: 28, available: 28 });
    });

    it('(alt) B acknowledged but only 1 issued: 27 / 27 (difference returns to available)', () => {
      const items: ItemRow[] = [
        { materialId: KNIFE, requestedQty: 2, issuedQty: 2, status: 'ACKNOWLEDGED' },
        { materialId: KNIFE, requestedQty: 2, issuedQty: 1, status: 'ACKNOWLEDGED' },
      ];
      expect(pick(figures(items))).toEqual({ balance: 27, available: 27 });
    });
  });

  it('PREPARED counts as issued; receipts add to balance', () => {
    const f = computeStockFigures(
      [1],
      [{ materialId: 1, quantity: 20 }],
      [{ materialId: 1, quantity: 10 }],
      [
        { materialId: 1, requestedQty: 12, issuedQty: 12, status: 'PREPARED' },
        { materialId: 1, requestedQty: 18, issuedQty: 18, status: 'PREPARED' },
      ],
    ).get(1)!;
    expect(f).toEqual({
      materialId: 1,
      opening: 20,
      received: 10,
      issued: 30,
      reserved: 0,
      balance: 0,
      available: 0,
      fundBalances: { STATE_BUDGET: 0, REVENUE: 0 },
    });
  });

  it.each(['ASSIGNED', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const)(
    'delivery stage %s keeps the issued quantity out of the store',
    (status) => {
      const f = computeStockFigures(
        [1],
        [{ materialId: 1, quantity: 20 }],
        [],
        [{ materialId: 1, requestedQty: 5, issuedQty: 4, status }],
      ).get(1)!;
      expect(f).toMatchObject({ issued: 4, reserved: 0, balance: 16, available: 16 });
    },
  );

  it('materials without opening stock default to 0 and rows of other materials are ignored', () => {
    const map = computeStockFigures(
      [7],
      [{ materialId: 99, quantity: 5 }],
      [{ materialId: 99, quantity: 5 }],
      [{ materialId: 99, requestedQty: 1, issuedQty: null, status: 'PENDING' }],
    );
    expect(map.get(7)).toMatchObject({ balance: 0, available: 0 });
    expect(map.has(99)).toBe(false);
  });
});
