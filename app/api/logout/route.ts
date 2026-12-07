import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie, getSessionUser } from '@/lib/auth';
import { recordAuditLog, getClientIp } from '@/lib/audit';

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request);
  if (user && user.role !== 'CUSTOMER') {
    await recordAuditLog({
      actorId: user.id,
      actorName: `${user.firstName} ${user.lastName}`,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'LOGOUT',
      entity: 'User',
      entityId: user.id,
      details: `${user.role} logged out.`,
      ipAddress: getClientIp(request),
    });
  }
  const response = NextResponse.json({ success: true });
  return clearSessionCookie(response);
}
