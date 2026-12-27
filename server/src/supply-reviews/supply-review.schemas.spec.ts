import { saveSupplyReviewSchema } from './supply-review.schemas';

describe('saveSupplyReviewSchema', () => {
  it.each([1, 5])('accepts %i stars without a comment', (rating) => {
    expect(saveSupplyReviewSchema.parse({ rating })).toEqual({ rating, comment: null });
  });

  it.each([0, 6, 2.5, '4', null, undefined])('rejects rating %p', (rating) => {
    expect(saveSupplyReviewSchema.safeParse({ rating }).success).toBe(false);
  });

  it('trims the comment, turns blank into null and limits it to 500 characters', () => {
    expect(saveSupplyReviewSchema.parse({ rating: 3, comment: '  ดี  ' }).comment).toBe('ดี');
    expect(saveSupplyReviewSchema.parse({ rating: 3, comment: '   ' }).comment).toBeNull();
    expect(saveSupplyReviewSchema.safeParse({ rating: 3, comment: 'ก'.repeat(500) }).success).toBe(true);
    expect(saveSupplyReviewSchema.safeParse({ rating: 3, comment: 'ก'.repeat(501) }).success).toBe(false);
  });
});
