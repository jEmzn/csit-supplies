import { z } from 'zod';
import { optionalText, paginationSchema } from '../common/validation/common-schemas';

export const REVIEW_COMMENT_MAX = 500;

const RATING_MSG = 'กรุณาให้คะแนน 1 ถึง 5 ดาว';

/** Stars and comment: the same form for materials and couriers. */
export const saveSupplyReviewSchema = z.object({
  rating: z
    .number({ error: RATING_MSG })
    .int({ error: RATING_MSG })
    .min(1, { error: RATING_MSG })
    .max(5, { error: RATING_MSG }),
  comment: optionalText(REVIEW_COMMENT_MAX),
});
export type SaveSupplyReviewInput = z.output<typeof saveSupplyReviewSchema>;

export const listSupplyReviewsSchema = paginationSchema;
