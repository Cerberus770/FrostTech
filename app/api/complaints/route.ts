import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { recordAuditLog, getClientIp } from '@/lib/audit';

let complaintsSchemaEnsured = false;

async function ensureComplaintsSchema() {
  if (complaintsSchemaEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "complaints" (
        "id" TEXT PRIMARY KEY,
        "complaintNo" TEXT NOT NULL UNIQUE,
        "userId" TEXT NOT NULL,
        "customerName" TEXT NOT NULL,
        "customerEmail" TEXT,
        "category" TEXT NOT NULL,
        "subject" TEXT NOT NULL,
        "referenceNo" TEXT,
        "message" TEXT NOT NULL,
        "imageUrl" TEXT,
        "status" TEXT NOT NULL DEFAULT 'Pending',
        "adminReply" TEXT,
        "assignedTechId" TEXT,
        "assignedTechName" TEXT,
        "scheduledDate" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`ALTER TABLE "complaints" ADD COLUMN IF NOT EXISTS "assignedTechId" TEXT;`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "complaints" ADD COLUMN IF NOT EXISTS "assignedTechName" TEXT;`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "complaints" ADD COLUMN IF NOT EXISTS "scheduledDate" TEXT;`);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "complaints_userId_idx" ON "complaints"("userId");`);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "complaints_createdAt_idx" ON "complaints"("createdAt" DESC);`);
    complaintsSchemaEnsured = true;
  } catch (err) {
    console.error('ensureComplaintsSchema error:', err);
  }
}

// GET /api/complaints - Customer sees own complaints; Admin sees all
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;

    await ensureComplaintsSchema();

    const fullName = `${auth.user.firstName} ${auth.user.lastName}`.trim();
    const complaints =
      auth.user.role === 'ADMIN'
        ? await prisma.$queryRaw<any[]>`
            SELECT * FROM "complaints"
            ORDER BY "createdAt" DESC
          `
        : auth.user.role === 'TECHNICIAN'
          ? await prisma.$queryRaw<any[]>`
              SELECT * FROM "complaints"
              WHERE "assignedTechId" = ${auth.user.id}
                 OR (${fullName} <> '' AND LOWER(COALESCE("assignedTechName", '')) = LOWER(${fullName}))
              ORDER BY "createdAt" DESC
            `
          : await prisma.$queryRaw<any[]>`
              SELECT * FROM "complaints"
              WHERE "userId" = ${auth.user.id}
              ORDER BY "createdAt" DESC
            `;

    const userIds = Array.from(new Set(complaints.map((c) => c.userId).filter(Boolean)));
    const [addresses, orders] = userIds.length
      ? await Promise.all([
          prisma.address.findMany({
            where: { userId: { in: userIds } },
            orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
          }),
          prisma.order.findMany({
            where: { userId: { in: userIds } },
            orderBy: { createdAt: 'desc' },
            select: { userId: true, location: true },
          }),
        ])
      : [[], []];

    const enrichedComplaints = complaints.map((c) => {
      const addr = addresses.find((a) => a.userId === c.userId);
      const ord = orders.find((o) => o.userId === c.userId);
      const customerLocation = addr
        ? addr.lat != null && addr.lng != null && !addr.fullAddress.includes('| COORDS:')
          ? `${addr.fullAddress} | COORDS:${addr.lat},${addr.lng}`
          : addr.fullAddress
        : ord?.location || '';
      const customerPhone = addr?.phone || '';
      return {
        ...c,
        customerLocation,
        customerPhone,
      };
    });

    return NextResponse.json(enrichedComplaints);
  } catch (error) {
    console.error('Complaints fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch complaints' }, { status: 500 });
  }
}

// POST /api/complaints - Customer submits a complaint
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;

    await ensureComplaintsSchema();

    const body = await request.json();
    const category = String(body.category || 'Service').trim();
    const subject = String(body.subject || '').trim();
    const referenceNo = body.referenceNo ? String(body.referenceNo).trim() : null;
    const message = String(body.message || '').trim();
    const imageUrl = typeof body.imageUrl === 'string' && body.imageUrl.trim() ? body.imageUrl.trim() : null;

    if (!subject || !message) {
      return NextResponse.json(
        { error: 'Subject and complaint details are required.' },
        { status: 400 }
      );
    }

    const complaintNo = `CMP-${Math.floor(1000 + Math.random() * 9000)}-${Date.now().toString().slice(-3)}`;

    const complaint = await prisma.complaint.create({
      data: {
        complaintNo,
        userId: auth.user.id,
        customerName: `${auth.user.firstName} ${auth.user.lastName}`.trim(),
        customerEmail: auth.user.email,
        category,
        subject,
        referenceNo,
        message,
        imageUrl,
        status: 'Pending',
      },
    });

    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`.trim(),
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'CREATE',
      entity: 'Complaint',
      entityId: complaint.id,
      details: `Submitted complaint ${complaint.complaintNo} (${category}): "${subject}".`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(complaint, { status: 201 });
  } catch (error) {
    console.error('Complaint create error:', error);
    return NextResponse.json({ error: 'Failed to submit complaint' }, { status: 500 });
  }
}

// PATCH /api/complaints - Admin/Technician updates status, reply, technician assignment, or schedule
export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN', 'TECHNICIAN']);
    if (auth.error) return auth.error;

    await ensureComplaintsSchema();

    const body = await request.json();
    const { id, status, adminReply, assignedTechId, assignedTechName, scheduledDate } = body;

    if (!id) {
      return NextResponse.json({ error: 'Complaint ID is required.' }, { status: 400 });
    }

    const existingRows = await prisma.$queryRaw<any[]>`
      SELECT * FROM "complaints" WHERE "id" = ${String(id)} LIMIT 1
    `;
    const existing = existingRows[0];
    if (!existing) {
      return NextResponse.json({ error: 'Complaint not found.' }, { status: 404 });
    }

    const nextStatus = status ? String(status).trim() : existing.status;
    const nextAdminReply =
      auth.user.role === 'ADMIN' && adminReply !== undefined
        ? String(adminReply).trim()
        : existing.adminReply;
    const nextTechId =
      auth.user.role === 'ADMIN' && assignedTechId !== undefined
        ? (assignedTechId ? String(assignedTechId).trim() : null)
        : existing.assignedTechId;
    const nextTechName =
      auth.user.role === 'ADMIN' && assignedTechName !== undefined
        ? (assignedTechName ? String(assignedTechName).trim() : null)
        : existing.assignedTechName;
    const nextScheduledDate =
      auth.user.role === 'ADMIN' && scheduledDate !== undefined
        ? (scheduledDate ? String(scheduledDate).trim() : null)
        : existing.scheduledDate;

    const updatedRows = await prisma.$queryRaw<any[]>`
      UPDATE "complaints"
      SET
        "status" = ${nextStatus},
        "adminReply" = ${nextAdminReply},
        "assignedTechId" = ${nextTechId},
        "assignedTechName" = ${nextTechName},
        "scheduledDate" = ${nextScheduledDate},
        "updatedAt" = CURRENT_TIMESTAMP
      WHERE "id" = ${String(id)}
      RETURNING *
    `;
    const updated = updatedRows[0];

    const detailParts = [`Updated complaint ${updated.complaintNo} status to "${updated.status}"`];
    if (assignedTechName) detailParts.push(`assigned to ${assignedTechName}`);
    if (scheduledDate) detailParts.push(`scheduled for ${scheduledDate}`);

    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`.trim(),
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'UPDATE',
      entity: 'Complaint',
      entityId: updated.id,
      details: `${detailParts.join(', ')}.`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Complaint update error:', error);
    return NextResponse.json({ error: 'Failed to update complaint' }, { status: 500 });
  }
}
