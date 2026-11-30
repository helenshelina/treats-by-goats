import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME, isValidAdminToken } from '@/lib/admin-session';

// Захищає /admin/* і /api/admin/* простим паролем (див. lib/admin-session.ts).
// Це перший, "оптимістичний" рубіж: кожен /api/admin/* роут додатково
// перевіряє сесію сам (lib/admin-auth.ts). /calc навмисно лишається
// відкритим — це лише прилюдний калькулятор без записів у базу.
const PUBLIC_PATHS = new Set(['/admin/login', '/api/admin/login', '/api/admin/logout']);

export default async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (isValidAdminToken(token)) {
    return NextResponse.next();
  }

  // API отримує 401, а не редірект на сторінку логіну.
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const loginUrl = new URL('/admin/login', req.nextUrl);
  loginUrl.searchParams.set('next', pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*'],
};
