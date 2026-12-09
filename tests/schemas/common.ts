import { z } from 'zod';

export const errorResponse = z.strictObject({ error: z.string().min(1) });
