import { z } from 'zod';

export const adminCreateOrderResponse = z.strictObject({ id: z.uuid() });

export const ttnResponse = z.strictObject({ ttn: z.string().regex(/^\d{14}$/) });

export const logoutResponse = z.strictObject({ ok: z.literal(true) });
