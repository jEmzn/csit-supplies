import { countFrequency, sortMaterials } from './material-sort';

const m = (id: number, name: string) => ({ id, name });
const list = [
  m(1, 'ปากกาไวท์บอร์ด สีน้ำเงิน'),
  m(3, 'กระดาษ A4 80 แกรม'),
  m(12, 'แฟลชไดรฟ์'),
  m(14, 'กระดาษชำระม้วนใหญ่'),
  m(7, 'กระดาษ A3 80 แกรม'),
  m(4, 'แปรงลบกระดานไวท์บอร์ด'),
];

describe('sortMaterials (FR-05, 01-domain §3.3)', () => {
  it('name: alphabetical with Thai leading vowels handled (แ sorts by its consonant)', () => {
    expect(sortMaterials(list, 'name').map((x) => x.id)).toEqual([7, 3, 14, 1, 4, 12]);
  });

  it('frequency: most issued first, ties broken by name', () => {
    const freq = countFrequency([12, 12, 12, 1, 1, 14]);
    expect(sortMaterials(list, 'frequency', freq).map((x) => x.id)).toEqual([12, 1, 14, 7, 3, 4]);
  });

  it('frequency with no history falls back to name order', () => {
    expect(sortMaterials(list, 'frequency').map((x) => x.id)).toEqual(
      sortMaterials(list, 'name').map((x) => x.id),
    );
  });

  it('does not mutate the input', () => {
    const copy = [...list];
    sortMaterials(list, 'name');
    expect(list).toEqual(copy);
  });

  it('countFrequency counts occurrences', () => {
    expect([...countFrequency([1, 3, 1]).entries()]).toEqual([
      [1, 2],
      [3, 1],
    ]);
  });
});
