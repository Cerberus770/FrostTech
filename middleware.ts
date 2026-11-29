import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isAdminRoute = pathname.startsWith('/admin');
  const isTechRoute = pathname.startsWith('/technician');
  const isProfileRoute = pathname.startsWith('/profile');

  if (!isAdminRoute && !isTechRoute && !isProfileRoute) {
    return NextResponse.next();
  }

  const user = await getSessionUser(request);

  if (!user) {
    const loginUrl = new URL('/login', request.url);
    return NextResponse.redirect(loginUrl);
  }

  // Enforce strict role-based portal access
  if (isAdminRoute && user.role !== 'ADMIN') {
    if (user.role === 'TECHNICIAN') {
      return NextResponse.redirect(new URL('/technician', request.url));
    }
    return NextResponse.redirect(new URL('/profile', request.url));
  }

  if (isTechRoute && user.role !== 'TECHNICIAN') {
    if (user.role === 'ADMIN') {
      return NextResponse.redirect(new URL('/admin', request.url));
    }
    return NextResponse.redirect(new URL('/profile', request.url));
  }

  if (isProfileRoute && user.role !== 'CUSTOMER') {
    if (user.role === 'ADMIN') {
      return NextResponse.redirect(new URL('/admin', request.url));
    }
    if (user.role === 'TECHNICIAN') {
      return NextResponse.redirect(new URL('/technician', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*', '/technician/:path*', '/profile/:path*'],
};
