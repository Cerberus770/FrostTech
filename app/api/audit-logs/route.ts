import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ensureAuditSchema } from '@/lib/audit';

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request, ['ADMIN']);
  if (auth.error) return auth.error;

  await ensureAuditSchema();

  const url = new URL(request.url);
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '50', 10)));
  const entity = url.searchParams.get('entity') || undefined;
  const action = url.searchParams.get('action') || undefined;
  const actor = url.searchParams.get('actor') || undefined;
  const search = url.searchParams.get('search') || undefined;

  const where: Record<string, unknown> = {
    actorRole: { in: ['ADMIN', 'TECHNICIAN', 'CLERK', 'CI'] },
  };
  if (entity) where.entity = entity;
  if (action) where.action = action;
  if (actor) where.actorRole = actor;
  if (search) {
    where.OR = [
      { actorName: { contains: search, mode: 'insensitive' } },
      { details: { contains: search, mode: 'insensitive' } },
      { entity: { contains: search, mode: 'insensitive' } },
      { entityId: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return NextResponse.json({ logs, total, page, limit });
}
