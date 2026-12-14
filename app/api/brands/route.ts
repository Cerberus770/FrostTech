import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { recordAuditLog, getClientIp } from '@/lib/audit';
import { randomUUID } from 'crypto';

const DEFAULT_BRANDS = [
  { name: 'Carrier', displayName: 'CARRIER', logo: '/brands/Carrier.jpg' },
  { name: 'Chiq', displayName: 'CHiQ', logo: '/brands/CHiQ.svg' },
  { name: 'iFFALCON', displayName: 'iFFALCON', logo: '/brands/Iffalcon.png' },
  { name: 'Midea', displayName: 'MIDEA', logo: '/brands/midea.jpg' },
  { name: 'Samsung', displayName: 'SAMSUNG', logo: '/brands/Samsung.jpg' },
  { name: 'TCL', displayName: 'TCL', logo: '/brands/TCL.jpg' },
];

export interface BrandRow {
  id: string;
  name: string;
  displayName: string;
  logo: string | null;
  createdAt: Date;
}

async function ensureBrandsSchema() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "brands" (
      "id" TEXT PRIMARY KEY,
      "name" TEXT NOT NULL UNIQUE,
      "displayName" TEXT NOT NULL,
      "logo" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const existing = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
    `SELECT COUNT(*)::bigint AS count FROM "brands";`
  );
  const count = Number(existing?.[0]?.count ?? 0);
  if (count === 0) {
    for (const b of DEFAULT_BRANDS) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "brands" ("id", "name", "displayName", "logo") VALUES ($1, $2, $3, $4) ON CONFLICT ("name") DO NOTHING;`,
        randomUUID(),
        b.name,
        b.displayName,
        b.logo
      );
    }
  }
}

// GET /api/brands (Public)
export async function GET() {
  try {
    await ensureBrandsSchema();
    const rows = await prisma.$queryRawUnsafe<BrandRow[]>(
      `SELECT "id", "name", "displayName", "logo", "createdAt" FROM "brands" ORDER BY "createdAt" ASC;`
    );
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Failed to fetch brands:', error);
    return NextResponse.json(
      DEFAULT_BRANDS.map((b, i) => ({ id: `default-${i}`, ...b })),
      { status: 200 }
    );
  }
}

// POST /api/brands (ADMIN only)
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    await ensureBrandsSchema();
    const body = await request.json();
    const name = String(body.name || '').trim();
    const displayName = String(body.displayName || name).trim();
    const logo = body.logo ? String(body.logo).trim() : null;

    if (!name) {
      return NextResponse.json({ error: 'Brand name is required.' }, { status: 400 });
    }

    const dup = await prisma.$queryRawUnsafe<BrandRow[]>(
      `SELECT "id", "name" FROM "brands" WHERE LOWER("name") = LOWER($1) LIMIT 1;`,
      name
    );
    if (dup.length > 0) {
      return NextResponse.json({ error: `Brand "${dup[0].name}" already exists.` }, { status: 409 });
    }

    const id = randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "brands" ("id", "name", "displayName", "logo") VALUES ($1, $2, $3, $4);`,
      id,
      name,
      displayName,
      logo
    );

    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'CREATE',
      entity: 'Brand',
      entityId: id,
      details: `Added brand "${name}"${logo ? ' with logo' : ''}.`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ id, name, displayName, logo }, { status: 201 });
  } catch (error: any) {
    console.error('Create brand error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to create brand.' }, { status: 500 });
  }
}

// DELETE /api/brands?id=... (ADMIN only)
export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    await ensureBrandsSchema();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Brand ID is required.' }, { status: 400 });
    }

    const found = await prisma.$queryRawUnsafe<BrandRow[]>(
      `SELECT "id", "name" FROM "brands" WHERE "id" = $1 LIMIT 1;`,
      id
    );
    if (found.length === 0) {
      return NextResponse.json({ error: 'Brand not found.' }, { status: 404 });
    }

    await prisma.$executeRawUnsafe(`DELETE FROM "brands" WHERE "id" = $1;`, id);

    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'DELETE',
      entity: 'Brand',
      entityId: id,
      details: `Deleted brand "${found[0].name}".`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Delete brand error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to delete brand.' }, { status: 500 });
  }
}
