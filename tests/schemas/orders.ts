import { z } from 'zod';

export const createOrderResponse = z.strictObject({
  orderId: z.uuid(),
  orderNumber: z.string().regex(/^\d{4,}$/),
});
