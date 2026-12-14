import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { recordAuditLog, getClientIp } from '@/lib/audit';
import { randomUUID } from 'crypto';

const DEFAULT_SERVICE_PRICES = [
  { name: 'Regular Cleaning', price: 900, category: 'BOTH' },
  { name: 'Deep Chemical Cleaning', price: 1500, category: 'CUSTOMER' },
  { name: 'AC Diagnostic & Repair', price: 1200, category: 'CUSTOMER' },
  { name: 'AC Relocation & Re-installation', price: 2500, category: 'CUSTOMER' },
  { name: 'Routine Maintenance Inspection', price: 800, category: 'CUSTOMER' },
  { name: 'Freon Recharge / Gas Top-up', price: 1800, category: 'CUSTOMER' },
  { name: 'Deep Cleaning', price: 1500, category: 'TECH' },
  { name: 'Preventive Maintenance', price: 850, category: 'TECH' },
  { name: 'Repair & Troubleshooting', price: 1200, category: 'TECH' },
  { name: 'Chemical Coil Wash', price: 1800, category: 'TECH' },
  { name: 'Freon R32 Recharge', price: 1500, category: 'TECH' },
];

export interface ServicePriceRow {
  id: string;
  name: string;
  price: number;
  category: string;
  createdAt: Date;
}

async function ensureServicePricesSchema() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "service_prices" (
      "id" TEXT PRIMARY KEY,
      "name" TEXT NOT NULL UNIQUE,
      "price" DOUBLE PRECISION NOT NULL,
      "category" TEXT NOT NULL DEFAULT 'BOTH',
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const existing = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
    `SELECT COUNT(*)::bigint AS count FROM "service_prices";`
  );
  const count = Number(existing?.[0]?.count ?? 0);
  if (count === 0) {
    for (const s of DEFAULT_SERVICE_PRICES) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "service_prices" ("id", "name", "price", "category") VALUES ($1, $2, $3, $4) ON CONFLICT ("name") DO NOTHING;`,
        randomUUID(),
        s.name,
        s.price,
        s.category
      );
    }
  }
}

// GET /api/service-prices (Public)
export async function GET() {
  try {
    await ensureServicePricesSchema();
    const rows = await prisma.$queryRawUnsafe<ServicePriceRow[]>(
      `SELECT "id", "name", "price", "category", "createdAt" FROM "service_prices" ORDER BY "createdAt" ASC;`
    );
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Failed to fetch service prices:', error);
    return NextResponse.json(
      DEFAULT_SERVICE_PRICES.map((s, i) => ({ id: `default-${i}`, ...s })),
      { status: 200 }
    );
  }
}

// POST /api/service-prices (ADMIN only)
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    await ensureServicePricesSchema();
    const body = await request.json();
    const name = String(body.name || '').trim();
    const price = Number(body.price);
    const category = ['CUSTOMER', 'TECH', 'BOTH'].includes(String(body.category || '').toUpperCase())
      ? String(body.category).toUpperCase()
      : 'BOTH';

    if (!name || isNaN(price) || price < 0) {
      return NextResponse.json({ error: 'Valid service name and price are required.' }, { status: 400 });
    }

    const dup = await prisma.$queryRawUnsafe<ServicePriceRow[]>(
      `SELECT "id", "name" FROM "service_prices" WHERE LOWER("name") = LOWER($1) LIMIT 1;`,
      name
    );
    if (dup.length > 0) {
      return NextResponse.json({ error: `Service "${dup[0].name}" already exists.` }, { status: 409 });
    }

    const id = randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "service_prices" ("id", "name", "price", "category") VALUES ($1, $2, $3, $4);`,
      id,
      name,
      price,
      category
    );

    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'CREATE',
      entity: 'ServicePrice',
      entityId: id,
      details: `Added service "${name}" at ₱${price.toLocaleString()}.`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ id, name, price, category }, { status: 201 });
  } catch (error: any) {
    console.error('Create service price error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to add service price.' }, { status: 500 });
  }
}

// PATCH /api/service-prices (ADMIN only)
export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    await ensureServicePricesSchema();
    const body = await request.json();
    const id = String(body.id || '').trim();
    const price = Number(body.price);
    const name = body.name !== undefined ? String(body.name).trim() : undefined;

    if (!id || isNaN(price) || price < 0) {
      return NextResponse.json({ error: 'Valid service ID and price are required.' }, { status: 400 });
    }

    const found = await prisma.$queryRawUnsafe<ServicePriceRow[]>(
      `SELECT "id", "name", "price", "category" FROM "service_prices" WHERE "id" = $1 LIMIT 1;`,
      id
    );
    if (found.length === 0) {
      return NextResponse.json({ error: 'Service not found.' }, { status: 404 });
    }

    const nextName = name && name.length > 0 ? name : found[0].name;
    await prisma.$executeRawUnsafe(
      `UPDATE "service_prices" SET "name" = $1, "price" = $2, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = $3;`,
      nextName,
      price,
      id
    );

    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'UPDATE',
      entity: 'ServicePrice',
      entityId: id,
      details: `Updated service "${nextName}" price from ₱${Number(found[0].price).toLocaleString()} to ₱${price.toLocaleString()}.`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ id, name: nextName, price, category: found[0].category });
  } catch (error: any) {
    console.error('Update service price error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to update service price.' }, { status: 500 });
  }
}

// DELETE /api/service-prices?id=... (ADMIN only)
export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    await ensureServicePricesSchema();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Service ID is required.' }, { status: 400 });
    }

    const found = await prisma.$queryRawUnsafe<ServicePriceRow[]>(
      `SELECT "id", "name" FROM "service_prices" WHERE "id" = $1 LIMIT 1;`,
      id
    );
    if (found.length === 0) {
      return NextResponse.json({ error: 'Service not found.' }, { status: 404 });
    }

    await prisma.$executeRawUnsafe(`DELETE FROM "service_prices" WHERE "id" = $1;`, id);

    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'DELETE',
      entity: 'ServicePrice',
      entityId: id,
      details: `Deleted service "${found[0].name}".`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Delete service price error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to delete service.' }, { status: 500 });
  }
}
