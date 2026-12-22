import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { recordAuditLog, getClientIp } from '@/lib/audit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const DEFAULT_SETTINGS = {
  id: 'default',
  gcashQrUrl: '/gcash-qr.svg',
  gcashAccountName: 'FrostTech Cooling Solutions Co.',
  gcashMobile: '0917-888-3767',
};

let schemaEnsured = false;

async function ensurePaymentSettingsSchema() {
  if (schemaEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "payment_settings" (
        "id" TEXT PRIMARY KEY,
        "gcashQrUrl" TEXT NOT NULL,
        "gcashAccountName" TEXT NOT NULL,
        "gcashMobile" TEXT NOT NULL,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(
      `INSERT INTO "payment_settings" ("id", "gcashQrUrl", "gcashAccountName", "gcashMobile", "updatedAt")
       VALUES ('default', $1, $2, $3, CURRENT_TIMESTAMP)
       ON CONFLICT ("id") DO NOTHING`,
      DEFAULT_SETTINGS.gcashQrUrl,
      DEFAULT_SETTINGS.gcashAccountName,
      DEFAULT_SETTINGS.gcashMobile
    );
    schemaEnsured = true;
  } catch (err) {
    console.error('ensurePaymentSettingsSchema error:', err);
  }
}

// GET /api/payment-settings - Public read for checkout/installment/service GCash QR
export async function GET() {
  try {
    await ensurePaymentSettingsSchema();
    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT "id", "gcashQrUrl", "gcashAccountName", "gcashMobile", "updatedAt"
       FROM "payment_settings"
       WHERE "id" = 'default'
       LIMIT 1`
    );
    return NextResponse.json(rows[0] || DEFAULT_SETTINGS);
  } catch (error) {
    console.error('GET /api/payment-settings error:', error);
    return NextResponse.json(DEFAULT_SETTINGS);
  }
}

// PATCH /api/payment-settings - ADMIN only updates GCash QR image & account details
export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    await ensurePaymentSettingsSchema();

    const body = await request.json();
    const gcashQrUrl = String(body.gcashQrUrl || DEFAULT_SETTINGS.gcashQrUrl).trim();
    const gcashAccountName = String(body.gcashAccountName || DEFAULT_SETTINGS.gcashAccountName).trim();
    const gcashMobile = String(body.gcashMobile || DEFAULT_SETTINGS.gcashMobile).trim();

    if (!gcashQrUrl) {
      return NextResponse.json({ error: 'GCash QR image URL is required.' }, { status: 400 });
    }

    const updated = await prisma.$queryRawUnsafe<any[]>(
      `INSERT INTO "payment_settings" ("id", "gcashQrUrl", "gcashAccountName", "gcashMobile", "updatedAt")
       VALUES ('default', $1, $2, $3, CURRENT_TIMESTAMP)
       ON CONFLICT ("id")
       DO UPDATE SET
         "gcashQrUrl" = EXCLUDED."gcashQrUrl",
         "gcashAccountName" = EXCLUDED."gcashAccountName",
         "gcashMobile" = EXCLUDED."gcashMobile",
         "updatedAt" = CURRENT_TIMESTAMP
       RETURNING "id", "gcashQrUrl", "gcashAccountName", "gcashMobile", "updatedAt"`,
      gcashQrUrl,
      gcashAccountName,
      gcashMobile
    );

    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`.trim(),
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'UPDATE',
      entity: 'PaymentSettings',
      entityId: 'default',
      details: `Updated GCash payment QR & details (${gcashAccountName}, ${gcashMobile}).`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(updated[0] || { id: 'default', gcashQrUrl, gcashAccountName, gcashMobile });
  } catch (error) {
    console.error('PATCH /api/payment-settings error:', error);
    return NextResponse.json({ error: 'Failed to update GCash payment settings.' }, { status: 500 });
  }
}
