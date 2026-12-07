import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { setSessionCookie, requireAuth } from '@/lib/auth';
import { recordAuditLog, getClientIp } from '@/lib/audit';

// Helper to ensure database table compatibility
async function ensureDbColumns() {
  try {
    await prisma.$executeRawUnsafe(`ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'CLERK';`);
  } catch {}
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "techRank" TEXT;`);
  } catch {}
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "permissions" TEXT DEFAULT '[]';`);
  } catch {}
}

// Auto-seed default Admin, Technician, and Customer accounts if no ADMIN exists yet
async function ensureDefaultAccounts() {
  try {
    const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } });
    if (adminCount > 0) return;

    const [hashedAdmin, hashedTech, hashedCustomer] = await Promise.all([
      bcrypt.hash('admin123', 10),
      bcrypt.hash('tech123', 10),
      bcrypt.hash('customer123', 10),
    ]);

    await prisma.user.upsert({
      where: { email: 'admin@frostech.com' },
      update: {},
      create: {
        email: 'admin@frostech.com',
        password: hashedAdmin,
        firstName: 'Frost',
        lastName: 'Admin',
        role: 'ADMIN',
      },
    });

    await prisma.user.upsert({
      where: { email: 'tech@frostech.com' },
      update: {},
      create: {
        email: 'tech@frostech.com',
        password: hashedTech,
        firstName: 'Carlos',
        lastName: 'Rivera',
        role: 'TECHNICIAN',
        techRank: 'Senior Tech',
      },
    });

    await prisma.user.upsert({
      where: { email: 'juan@example.com' },
      update: {},
      create: {
        email: 'juan@example.com',
        password: hashedCustomer,
        firstName: 'Juan',
        lastName: 'Dela Cruz',
        phone: '09171234567',
        role: 'CUSTOMER',
      },
    });
  } catch (err) {
    console.error('ensureDefaultAccounts error:', err);
  }
}

// POST /api/login
export async function POST(request: NextRequest) {
  try {
    await ensureDbColumns();
    await ensureDefaultAccounts();
    const body = await request.json();
    const { email, password, action } = body;

    if (action === 'signup') {
      // --- SIGNUP ---
      const { firstName, lastName, phone, role } = body;
      const nameRegex = /^[A-Za-z\s'-]+$/;
      if (!firstName || !lastName || !nameRegex.test(String(firstName).trim()) || !nameRegex.test(String(lastName).trim())) {
        return NextResponse.json(
          { error: 'First and last name must contain alphabetical letters only (no numbers or symbols).' },
          { status: 400 }
        );
      }

      const existing = await prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (existing) {
        return NextResponse.json({ error: 'Email already registered' }, { status: 400 });
      }

      const hashedPassword = await bcrypt.hash(password, 10);
      const requestedRole = role === 'TECHNICIAN' ? 'TECHNICIAN' : 'CUSTOMER';
      const user = await prisma.user.create({
        data: {
          email,
          password: hashedPassword,
          firstName,
          lastName,
          phone: phone || null,
          role: requestedRole,
          techRank: requestedRole === 'TECHNICIAN' ? 'Pending' : 'Tech',
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          techRank: true,
        },
      });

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
      if (user.role !== 'CUSTOMER') {
        await recordAuditLog({
          actorId: user.id, actorName: `${user.firstName} ${user.lastName}`, actorEmail: user.email,
          actorRole: user.role, action: 'SIGNUP', entity: 'User', entityId: user.id,
          details: `New ${user.role.toLowerCase()} account created.`,
          ipAddress: getClientIp(request),
        });
      }
      const res = NextResponse.json(sessionPayload);
      return setSessionCookie(res, sessionPayload);
    }

    // --- LOGIN ---
    const cleanEmail = String(email || '').trim();
    if (!cleanEmail || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: { email: { equals: cleanEmail, mode: 'insensitive' } },
      select: {
        id: true,
        email: true,
        password: true,
        firstName: true,
        lastName: true,
        role: true,
        techRank: true,
      },
    });
    if (!user) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      if (user.role !== 'CUSTOMER') {
        await recordAuditLog({
          actorId: user.id, actorName: `${user.firstName} ${user.lastName}`, actorEmail: user.email,
          actorRole: user.role, action: 'LOGIN_FAILED', entity: 'User', entityId: user.id,
          details: `Login failed — wrong password.`,
          ipAddress: getClientIp(request),
        });
      }
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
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
    if (user.role !== 'CUSTOMER') {
      await recordAuditLog({
        actorId: user.id, actorName: `${user.firstName} ${user.lastName}`, actorEmail: user.email,
        actorRole: user.role, action: 'LOGIN', entity: 'User', entityId: user.id,
        details: `${user.role} logged in successfully.`,
        ipAddress: getClientIp(request),
      });
    }
    const res = NextResponse.json(sessionPayload);
    return setSessionCookie(res, sessionPayload);
  } catch (error: unknown) {
    console.error('Auth error:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: `Authentication failed: ${message}` }, { status: 500 });
  }
}

// PATCH /api/login (change password)
export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;

    await ensureDbColumns();
    const body = await request.json();
    const { userId, currentPassword, newPassword } = body;

    if (!userId || !currentPassword || !newPassword) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (auth.user.role !== 'ADMIN' && auth.user.id !== userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, password: true },
    });
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const isValidPassword = await bcrypt.compare(currentPassword, user.password);
    if (!isValidPassword) {
      return NextResponse.json({ error: 'Invalid current password' }, { status: 401 });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Password update error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
