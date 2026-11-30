import { NextResponse } from 'next/server';
import { findClientByPhone } from '@/lib/clients';

// GET /api/admin/clients/lookup?phone=... — використовується на
// /admin/orders/new, щоб підтягнути дані клієнта (і його адресу НП), поки
// власниця вводить номер телефону, і не заводити дубль в базі.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const phone = searchParams.get('phone') ?? '';
  const client = await findClientByPhone(phone);
  return NextResponse.json({ client });
}
