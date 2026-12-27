import { z } from 'zod';
import { optionalText, paginationShape, positiveInt } from '../common/validation/common-schemas';

export const REWARD_NAME_MAX = 100;
export const REWARD_DESCRIPTION_MAX = 300;
const MAX_NUMBER = 1_000_000;

const POINT_COST_MSG = 'แต้มที่ใช้ต้องเป็นจำนวนเต็มตั้งแต่ 1 ถึง 1,000,000';
const STOCK_MSG = 'จำนวนต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง 1,000,000';

const name = z
  .string({ error: 'กรุณากรอกชื่อของขวัญ' })
  .trim()
  .min(1, { error: 'กรุณากรอกชื่อของขวัญ' })
  .max(REWARD_NAME_MAX, { error: `ชื่อของขวัญต้องไม่เกิน ${REWARD_NAME_MAX} ตัวอักษร` });
const pointCost = positiveInt(POINT_COST_MSG).max(MAX_NUMBER, { error: POINT_COST_MSG });
const stock = z
  .number({ error: STOCK_MSG })
  .int({ error: STOCK_MSG })
  .min(0, { error: STOCK_MSG })
  .max(MAX_NUMBER, { error: STOCK_MSG });

export const createRewardSchema = z.object({
  name,
  description: optionalText(REWARD_DESCRIPTION_MAX),
  pointCost,
  stock,
});
export type CreateRewardInput = z.output<typeof createRewardSchema>;

const rewardStateSchema = createRewardSchema.extend({
  isActive: z.boolean({ error: 'ต้องเป็น true หรือ false' }),
});
/** The whole form is sent; `previous` is the reward as the officer saw it before editing. */
export const updateRewardSchema = rewardStateSchema.extend({ previous: rewardStateSchema });
export type UpdateRewardInput = z.output<typeof updateRewardSchema>;

/** `pointCost` = the price the requester saw and accepted. */
export const redeemSchema = z.object({ pointCost });

const REDEMPTION_STATUSES = ['PENDING', 'HANDED_OVER', 'CANCELLED'] as const;
export const listRedemptionsSchema = z.object({
  status: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.enum(REDEMPTION_STATUSES, { error: `ค่าที่ใช้ได้: ${REDEMPTION_STATUSES.join(', ')}` }).optional(),
  ),
  ...paginationShape,
});
export type ListRedemptionsQuery = z.output<typeof listRedemptionsSchema>;
