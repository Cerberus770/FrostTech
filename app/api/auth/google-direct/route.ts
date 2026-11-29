import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { setSessionCookie } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json();
    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Valid Gmail address is required' }, { status: 400 });
    }

    // Check if user already exists
    let user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      // Derive name from email username
      const username = email.split('@')[0];
      const parts = username.split(/[._-]/);
      const firstName = parts[0] ? parts[0].charAt(0).toUpperCase() + parts[0].slice(1) : 'Customer';
      const lastName = parts[1] ? parts[1].charAt(0).toUpperCase() + parts[1].slice(1) : 'GoogleUser';

      const randomPassword = await bcrypt.hash(`google_${Date.now()}_${Math.random()}`, 10);
      user = await prisma.user.create({
        data: {
          email: email.toLowerCase(),
          password: randomPassword,
          firstName,
          lastName,
          role: 'CUSTOMER',
        },
      });
    }

    if (user.role === 'TECHNICIAN' && user.techRank === 'Pending') {
      return NextResponse.json({ error: 'Your technician account is pending admin approval.' }, { status: 403 });
    }

    const sessionPayload = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
    };
    return setSessionCookie(NextResponse.json(sessionPayload), sessionPayload);
  } catch (error) {
    console.error('Google direct auth error:', error);
    return NextResponse.json({ error: 'Failed to authenticate with Google' }, { status: 500 });
  }
}
