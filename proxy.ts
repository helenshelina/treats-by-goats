import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME, isValidAdminToken } from '@/lib/admin-session';

// Захищає /admin/* простим паролем (див. lib/admin-session.ts). /calc
// навмисно лишається відкритим — це лише прилюдний калькулятор без записів
// у базу, тоді як /admin реально створює замовлення й накладні.
export default async function proxy(req: NextRequest) {
  if (req.nextUrl.pathname === '/admin/login') {
    return NextResponse.next();
  }

  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!isValidAdminToken(token)) {
    const loginUrl = new URL('/admin/login', req.nextUrl);
    loginUrl.searchParams.set('next', req.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*'],
};
