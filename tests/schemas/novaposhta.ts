import { z } from 'zod';

export const city = z.strictObject({
  ref: z.string().min(1),
  description: z.string().min(1),
});

export const warehouse = z.strictObject({
  ref: z.string().min(1),
  description: z.string().min(1),
  number: z.string().min(1),
});

export const citiesResponse = z.array(city);
export const warehousesResponse = z.array(warehouse);
