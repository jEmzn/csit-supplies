/** Demo estimates for normal delivery, in minutes from submitting the requisition. */
const DELIVERY_MINUTES_BY_ROOM = new Map<string, number>([
  ['SC2-201', 15],
  ['SC2-202', 18],
  ['SC2-305', 20],
  ['SC2-306', 22],
  ['SC2-401', 25],
  ['SC2-401 (ห้องปฏิบัติการคอมพิวเตอร์)', 25],
  ['ห้องประชุมภาควิชา', 30],
]);

const DEFAULT_DELIVERY_MINUTES = 30;

export const PICKUP_OFFER_WAIT_MINUTES = 30;

export function normalDeliveryMinutes(roomName: string): number {
  return DELIVERY_MINUTES_BY_ROOM.get(roomName) ?? DEFAULT_DELIVERY_MINUTES;
}
