import { prisma } from './prisma';

export interface AuditLogInput {
  actorId?: string | null;
  actorName: string;
  actorEmail?: string | null;
  actorRole?: string;
  action: string;       // e.g. 'CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 'APPROVE', 'REJECT'
  entity: string;       // e.g. 'Product', 'Order', 'User', 'Dispatch', 'Invoice'
  entityId?: string | null;
  details: string;
  ipAddress?: string | null;
}

let auditSchemaEnsured = false;

export async function ensureAuditSchema(): Promise<void> {
  if (auditSchemaEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "audit_logs" (
        "id" TEXT PRIMARY KEY,
        "actorId" TEXT,
        "actorName" TEXT NOT NULL,
        "actorEmail" TEXT,
        "actorRole" TEXT NOT NULL DEFAULT 'SYSTEM',
        "action" TEXT NOT NULL,
        "entity" TEXT NOT NULL,
        "entityId" TEXT,
        "details" TEXT NOT NULL,
        "ipAddress" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "audit_logs_createdAt_idx" ON "audit_logs"("createdAt" DESC);`);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "audit_logs_entity_idx" ON "audit_logs"("entity");`);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "audit_logs_actorRole_idx" ON "audit_logs"("actorRole");`);
    auditSchemaEnsured = true;
  } catch (err) {
    console.error('[AuditLog] Failed to ensure audit_logs schema:', err);
  }
}

/**
 * Records an audit log entry.  Fire-and-forget — errors are logged but never thrown
 * so they never break the calling request.
 */
export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  try {
    await ensureAuditSchema();
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorName: input.actorName,
        actorEmail: input.actorEmail ?? null,
        actorRole: input.actorRole ?? 'SYSTEM',
        action: input.action,
        entity: input.entity,
        entityId: input.entityId ?? null,
        details: input.details,
        ipAddress: input.ipAddress ?? null,
      },
    });
  } catch (err) {
    console.error('[AuditLog] Failed to write audit log:', err);
  }
}

/** Extract client IP from a NextRequest (works behind proxies). */
export function getClientIp(request: Request): string | null {
  const headers = request.headers;
  return (
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headers.get('x-real-ip') ||
    null
  );
}
