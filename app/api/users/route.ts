import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { requireAuth } from '@/lib/auth';
import { recordAuditLog, getClientIp } from '@/lib/audit';

// GET /api/users - List users with optional role filter (ADMIN only)
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    const { searchParams } = new URL(request.url);
    const roleParam = searchParams.get('role');

    const users = await prisma.user.findMany({
      where: roleParam ? { role: roleParam as any } : {},
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        role: true,
        techRank: true,
        permissions: true,
        createdAt: true,
        addresses: {
          select: {
            id: true,
            label: true,
            fullAddress: true,
            phone: true,
            isDefault: true,
          },
        },
        _count: {
          select: {
            orders: true,
            registeredACs: true,
            maintenanceJobs: true,
            assignedJobs: true,
            addresses: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(users);
  } catch (error) {
    console.error('Fetch users error:', error);
    return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
  }
}

// POST /api/users - Create new user (ADMIN only)
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    const body = await request.json();
    const { email, password, firstName, lastName, phone, role, techRank, permissions } = body;

    if (!email || !password || !firstName || !lastName || !role) {
      return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
    }
    const nameRegex = /^[A-Za-z\s'-]+$/;
    if (!nameRegex.test(String(firstName).trim()) || !nameRegex.test(String(lastName).trim())) {
      return NextResponse.json(
        { error: 'First and last name must contain alphabetical letters only (no numbers or symbols).' },
        { status: 400 }
      );
    }
    if (phone && !/^[0-9+\-\s()]+$/.test(String(phone).trim())) {
      return NextResponse.json(
        { error: 'Phone number must contain numbers only (no letters).' },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });
    if (existing) {
      return NextResponse.json({ error: 'Email already exists' }, { status: 400 });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        password: hashedPassword,
        firstName,
        lastName,
        phone: phone || null,
        role: role as any,
        techRank: techRank || (role === 'TECHNICIAN' ? 'Senior Tech' : null),
        permissions: permissions ? JSON.stringify(permissions) : '[]',
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        role: true,
        techRank: true,
        permissions: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'CREATE',
      entity: 'User',
      entityId: user.id,
      details: `Created user ${user.firstName} ${user.lastName} (${user.email}, role: ${user.role}).`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(user, { status: 201 });
  } catch (error) {
    console.error('Create user error:', error);
    return NextResponse.json({ error: 'Failed to create user' }, { status: 500 });
  }
}

// PATCH /api/users - Update user role, techRank, and/or permissions (ADMIN only)
export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    const body = await request.json();
    const { id, role, techRank, permissions } = body;

    if (!id) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    const updateData: any = {};
    if (role !== undefined) {
      updateData.role = role;
    }
    if (techRank !== undefined) {
      updateData.techRank = techRank ? String(techRank).trim() : null;
    }
    if (permissions !== undefined) updateData.permissions = JSON.stringify(permissions);

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        role: true,
        techRank: true,
        permissions: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'UPDATE',
      entity: 'User',
      entityId: updatedUser.id,
      details: `Updated user ${updatedUser.firstName} ${updatedUser.lastName} (role: ${updatedUser.role}${updatedUser.techRank ? `, rank: ${updatedUser.techRank}` : ''}).`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(updatedUser);
  } catch (error) {
    console.error('Update user error:', error);
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
  }
}

// DELETE /api/users?id=... (ADMIN only)
export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'ID is required' }, { status: 400 });

    const deletedUser = await prisma.user.delete({ where: { id } });
    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'DELETE',
      entity: 'User',
      entityId: id,
      details: `Deleted user ${deletedUser.firstName} ${deletedUser.lastName} (${deletedUser.email}).`,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete user error:', error);
    return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 });
  }
}
