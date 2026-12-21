import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sendPhilSMS } from '@/lib/philsms';
import { requireAuth } from '@/lib/auth';
import { recordAuditLog, getClientIp } from '@/lib/audit';
import { adjustProductAndInventory } from '@/lib/stock-sync';

// GET /api/orders
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;

    const { searchParams } = new URL(request.url);
    const requestedUserId = searchParams.get('userId');
    const filterUserId = auth.user.role === 'CUSTOMER' ? auth.user.id : requestedUserId;

    const orders = await prisma.order.findMany({
      where: filterUserId ? { userId: filterUserId } : {},
      include: { user: { select: { firstName: true, lastName: true, email: true, phone: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json(orders);
  } catch (error) {
    console.error('Orders fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 });
  }
}

// POST /api/orders - Create new order
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;

    const body = await request.json();
    const hasDownpayment = !!(body.downpaymentProof || body.hasDownpayment);
    const targetUserId = auth.user.role === 'ADMIN' && body.userId ? body.userId : auth.user.id;
    
    const order = await prisma.order.create({
      data: {
        ...body,
        userId: targetUserId,
        hasDownpayment,
        notice3Days: body.notice3Days ?? false,
        notice3DaysAt: body.notice3Days ? new Date() : null,
      },
    });

    // Deduct stock & increment sold for direct purchases not already held in cart_items
    try {
      const existingCart = await prisma.cartItem.findMany({ where: { userId: targetUserId } }).catch(() => []);
      const rawItemText = String(body.item || '');
      const segments = rawItemText.split(',').map((s) => s.trim()).filter(Boolean);
      for (const seg of segments) {
        const qtyMatch = seg.match(/^(\d+)\s*x\s+(.+)$/i) || seg.match(/^(.+?)\s*\(x(\d+)\)$/i);
        const qty = qtyMatch ? (Number(qtyMatch[1]) || Number(qtyMatch[2]) || 1) : 1;
        const itemName = qtyMatch ? (isNaN(Number(qtyMatch[1])) ? qtyMatch[1] : qtyMatch[2]).trim() : seg;
        const alreadyInCart = existingCart.some((c) => {
          const cName = (c.name || '').trim().toLowerCase();
          const iName = itemName.toLowerCase();
          return cName === iName || cName.includes(iName) || iName.includes(cName);
        });
        if (!alreadyInCart) {
          await adjustProductAndInventory({
            productId: body.productId || '',
            name: itemName,
            stockDelta: -qty,
            soldDelta: qty,
          });
        }
      }
    } catch (stockErr) {
      console.warn('Order stock/sold sync warning:', stockErr);
    }
    await recordAuditLog({
      actorId: auth.user.id, actorName: `${auth.user.firstName} ${auth.user.lastName}`,
      actorEmail: auth.user.email, actorRole: auth.user.role,
      action: 'CREATE', entity: 'Order', entityId: order.id,
      details: `Order ${order.orderNo || order.id} created for "${body.item}".`,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json(order, { status: 201 });
  } catch (error) {
    console.error('Order create error:', error);
    return NextResponse.json({ error: 'Failed to create order' }, { status: 500 });
  }
}

// PATCH /api/orders - Update order status, notice, or details
export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;

    const body = await request.json();
    const { id, ...data } = body;

    if (auth.user.role === 'CUSTOMER') {
      const existing = await prisma.order.findUnique({ where: { id }, select: { userId: true } });
      if (!existing || existing.userId !== auth.user.id) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    // If starting 3-day notice, stamp the timestamp
    if (data.notice3Days && !data.notice3DaysAt) {
      data.notice3DaysAt = new Date();
    }

    const order = await prisma.order.update({
      where: { id },
      data,
    });

    await recordAuditLog({
      actorId: auth.user.id, actorName: `${auth.user.firstName} ${auth.user.lastName}`,
      actorEmail: auth.user.email, actorRole: auth.user.role,
      action: 'UPDATE', entity: 'Order', entityId: id,
      details: data.status ? `Order status changed to "${data.status}".` : `Order ${id} updated.`,
      ipAddress: getClientIp(request),
    });

    // Send SMS notification on order status change
    if (data.status === 'Approved' || data.status === 'Completed' || data.status === 'Cancelled' || data.status === 'Ready for Pick Up' || data.status === 'Picked Up') {
      try {
        const customer = await prisma.user.findUnique({
          where: { id: order.userId },
          select: { phone: true, firstName: true }
        });

        if (customer && customer.phone) {
          let msg = '';
          if (data.status === 'Ready for Pick Up') {
            msg = `Hi ${customer.firstName}! Your FrostTech order (${order.orderNo}) for "${order.item}" is now READY FOR PICK UP at our store. Please present your valid ID upon claiming. Thank you!`;
          } else if (data.status === 'Picked Up') {
            msg = `Hi ${customer.firstName}! Your FrostTech order (${order.orderNo}) has been successfully PICKED UP. Thank you for choosing FrostTech Cooling Solutions!`;
          } else if (data.status === 'Approved') {
            msg = `Hi ${customer.firstName}! Your FrostTech order (${order.orderNo}) for "${order.item}" has been APPROVED. Thank you!`;
          } else if (data.status === 'Cancelled') {
            msg = `Hi ${customer.firstName}! Your FrostTech order (${order.orderNo}) has been CANCELLED.`;
          } else {
            msg = `Hi ${customer.firstName}! Your FrostTech order (${order.orderNo}) has been COMPLETED. Thank you for choosing FrostTech Cooling Solutions!`;
          }
          await sendPhilSMS(customer.phone, msg);
        }
      } catch (smsError) {
        console.error('Failed to send order SMS:', smsError);
      }
    }

    return NextResponse.json(order);
  } catch (error) {
    console.error('Order update error:', error);
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
  }
}
