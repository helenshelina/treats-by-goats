import { z } from 'zod';

const nullableText = z.string().nullable();

export const clientProfile = z.strictObject({
  first_name: nullableText,
  last_name: nullableText,
  phone: nullableText,
  nova_poshta_city: nullableText,
  city_ref: nullableText,
  nova_poshta_warehouse: nullableText,
  warehouse_ref: nullableText,
});

export const clientProfileResponse = z.strictObject({ client: clientProfile.nullable() });

export const adminClient = clientProfile.extend({ id: z.uuid() });

export const clientLookupResponse = z.strictObject({ client: adminClient.nullable() });
