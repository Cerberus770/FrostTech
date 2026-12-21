import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sendPhilSMS } from '@/lib/philsms';
import { requireAuth } from '@/lib/auth';

// Helper: Find matching storefront Product and InventoryItem even when cart name includes brand prefix
async function findMatchingProductAndInventory(productId: string, name: string) {
  const nameNorm = (name || '').trim().toLowerCase();

  let prod = await prisma.product.findFirst({
    where: {
      OR: [
        { id: productId },
        { name: { equals: name, mode: 'insensitive' } },
      ],
    },
    include: { variants: true },
  });

  if (!prod && nameNorm) {
    const allProds = await prisma.product.findMany({ include: { variants: true } });
    prod =
      allProds.find((p) => {
        const pName = (p.name || '').trim().toLowerCase();
        const pFull = `${(p.brand || '').trim()} ${(p.name || '').trim()}`.trim().toLowerCase();
        return pFull === nameNorm || pName === nameNorm || nameNorm.endsWith(pName);
      }) || null;
  }

  let inv = await prisma.inventoryItem.findFirst({
    where: {
      OR: [
        { id: productId },
        { sku: productId },
        { model: { equals: name, mode: 'insensitive' } },
      ],
    },
  });

  if (!inv) {
    const allInv = await prisma.inventoryItem.findMany();
    const prodBrandNorm = prod ? (prod.brand || '').trim().toLowerCase() : '';
    const prodNameNorm = prod ? (prod.name || '').trim().toLowerCase() : '';

    inv =
      allInv.find((item) => {
        const iBrand = (item.brand || '').trim().toLowerCase();
        const iModel = (item.model || '').trim().toLowerCase();
        const iFull = `${iBrand} ${iModel}`.trim();
        if (iFull === nameNorm || iModel === nameNorm) return true;
        if (prod && iBrand === prodBrandNorm && (iModel === prodNameNorm || iModel.includes(prodNameNorm) || prodNameNorm.includes(iModel))) {
          return true;
        }
        return false;
      }) || null;
  }

  return { prod, inv };
}

// Helper: Adjust stock (delta < 0 to reserve, delta > 0 to restore)
async function adjustStock(productId: string, name: string, delta: number) {
  const { prod, inv } = await findMatchingProductAndInventory(productId, name);

  if (inv) {
    const newStock = Math.max(0, inv.stock + delta);
    await prisma.inventoryItem.update({
      where: { id: inv.id },
      data: {
        stock: newStock,
        status: newStock > 5 ? 'In Stock' : newStock > 0 ? 'Low Stock' : 'Out of Stock',
      },
    });
  }

  if (prod && prod.variants.length > 0) {
    const variant = prod.variants[0];
    const newStock = Math.max(0, variant.stock + delta);
    await prisma.productVariant.update({
      where: { id: variant.id },
      data: { stock: newStock },
    });
  }
}

// Helper: Reduce stock from inventory when item added to cart
async function reduceStock(productId: string, name: string, qty: number) {
  try {
    await adjustStock(productId, name, -Math.abs(qty));
  } catch (e) {
    console.error('Failed to reduce stock on cart add:', e);
  }
}

// Helper: Restore stock to inventory when item removed or 3-day notice expired
async function restoreStock(productId: string, name: string, qty: number) {
  try {
    await adjustStock(productId, name, Math.abs(qty));
  } catch (e) {
    console.error('Failed to restore stock on cart remove:', e);
  }
}

// GET /api/cart?userId=X OR /api/cart?admin=true (or all items for admin)
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;

    const { searchParams } = new URL(request.url);
    const requestedUserId = searchParams.get('userId');
    const isAdmin = searchParams.get('admin') === 'true' || (!requestedUserId && searchParams.get('guest') !== 'true');

    if (isAdmin && auth.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const userId = auth.user.role === 'ADMIN' ? requestedUserId : auth.user.id;

    // Auto-activate 3-day notice on any existing cart holds that don't have it set yet
    try {
      await prisma.$executeRawUnsafe(`
        UPDATE cart_items
        SET "notice3Days" = true,
            "notice3DaysAt" = COALESCE("notice3DaysAt", "createdAt", NOW())
        WHERE "notice3Days" = false OR "notice3Days" IS NULL OR "notice3DaysAt" IS NULL
      `);
    } catch (e) {
      console.warn('Auto-activate notice3Days error:', e);
    }

    // Check for expired items (notice3Days active > 3 days OR older than 5 days without purchase)
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);

    try {
      const expiredItems: any[] = await prisma.$queryRawUnsafe(`
        SELECT id, "productId", name, quantity 
        FROM cart_items 
        WHERE ("notice3Days" = true AND "notice3DaysAt" <= $1)
           OR ("createdAt" <= $2)
      `, threeDaysAgo, fiveDaysAgo);

      if (Array.isArray(expiredItems)) {
        for (const exp of expiredItems) {
          await restoreStock(exp.productId, exp.name, exp.quantity);
          await prisma.$executeRawUnsafe(`DELETE FROM cart_items WHERE id = $1`, exp.id);
        }
      }
    } catch (e) {
      console.warn('Expired cart cleanup error:', e);
    }

    if (isAdmin) {
      try {
        const allItems: any[] = await prisma.$queryRawUnsafe(`
          SELECT c.*, u."firstName", u."lastName", u.email, u.phone 
          FROM cart_items c
          LEFT JOIN users u ON c."userId" = u.id
          ORDER BY c."createdAt" DESC
        `);

        const formatted = allItems.map(item => ({
          id: item.id,
          userId: item.userId,
          productId: item.productId,
          name: item.name,
          price: item.price,
          image: item.image,
          quantity: item.quantity,
          notice3Days: !!item.notice3Days,
          notice3DaysAt: item.notice3DaysAt,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
          user: item.firstName ? {
            firstName: item.firstName,
            lastName: item.lastName,
            email: item.email,
            phone: item.phone
          } : null
        }));

        return NextResponse.json(formatted);
      } catch (adminErr) {
        console.warn('Admin raw cart query error, fallback to prisma:', adminErr);
        const fallback = await prisma.cartItem.findMany({
          orderBy: { createdAt: 'desc' },
        });
        return NextResponse.json(fallback);
      }
    }

    // Specific user items
    try {
      const userItems: any[] = await prisma.$queryRawUnsafe(`
        SELECT * FROM cart_items 
        WHERE "userId" = $1 
        ORDER BY "createdAt" DESC
      `, userId);

      const formatted = userItems.map(item => ({
        id: item.id,
        userId: item.userId,
        productId: item.productId,
        name: item.name,
        price: item.price,
        image: item.image,
        quantity: item.quantity,
        notice3Days: !!item.notice3Days,
        notice3DaysAt: item.notice3DaysAt,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt
      }));

      return NextResponse.json(formatted);
    } catch (userErr) {
      console.warn('User cart raw query error, fallback to prisma:', userErr);
      const fallback = await prisma.cartItem.findMany({
        where: { userId: userId || '' },
        orderBy: { createdAt: 'desc' },
      }).catch(() => []);
      return NextResponse.json(fallback);
    }
  } catch (error) {
    console.error('Cart fetch error:', error);
    return NextResponse.json([]);
  }
}

// POST /api/cart — Add or upsert item and reduce inventory stock
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;

    const body = await request.json();
    const { userId: bodyUserId, productId, name, price, image, quantity } = body;
    const userId = auth.user.role === 'ADMIN' && bodyUserId ? bodyUserId : auth.user.id;
    const addQty = quantity || 1;

    if (!productId || !name || price == null) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // If no userId, return guest response
    if (!userId) {
      return NextResponse.json({
        id: 'guest-' + Date.now(),
        productId,
        name,
        price: Number(price),
        image: image || '/hero-bg.png',
        quantity: addQty,
        guest: true,
      }, { status: 201 });
    }

    // Check if user exists in DB to prevent foreign key violation
    let user: any = null;
    try {
      user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, firstName: true, phone: true },
      });
    } catch (dbErr) {
      console.warn('User lookup DB error (e.g. cloud DB offline):', dbErr);
    }

    let savedItem: any = null;
    let shouldSendAutoNoticeSms = false;

    if (user) {
      try {
        const existingRows: any[] = await prisma.$queryRawUnsafe(
          `SELECT id, "notice3Days" FROM cart_items WHERE "userId" = $1 AND "productId" = $2 LIMIT 1`,
          userId,
          productId
        ).catch(() => []);
        const alreadyNotified = Boolean(existingRows?.[0]?.notice3Days);
        shouldSendAutoNoticeSms = !alreadyNotified;

        savedItem = await prisma.cartItem.upsert({
          where: { userId_productId: { userId, productId } },
          update: {
            quantity: { increment: addQty },
            updatedAt: new Date(),
          },
          create: {
            userId,
            productId,
            name,
            price: Number(price),
            image: image || '/hero-bg.png',
            quantity: addQty,
            notice3Days: true,
            notice3DaysAt: new Date(),
            createdAt: new Date(),
          },
        });

        await prisma.$executeRawUnsafe(
          `UPDATE cart_items
           SET "notice3Days" = true,
               "notice3DaysAt" = COALESCE("notice3DaysAt", NOW())
           WHERE id = $1`,
          savedItem.id
        ).catch(() => {});

        savedItem = {
          ...savedItem,
          notice3Days: true,
          notice3DaysAt: savedItem.notice3DaysAt || new Date(),
        };
      } catch (upsertErr) {
        console.warn('Upsert fallback to raw SQL:', upsertErr);
        const cartId = 'cm' + Math.random().toString(36).substring(2, 11) + Date.now().toString(36);
        await prisma.$executeRawUnsafe(`
          INSERT INTO cart_items (id, "userId", "productId", name, price, image, quantity, "createdAt", "updatedAt", "notice3Days", "notice3DaysAt")
          VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW(), true, NOW())
          ON CONFLICT ("userId", "productId")
          DO UPDATE SET
            quantity = cart_items.quantity + $7,
            "updatedAt" = NOW(),
            "notice3Days" = true,
            "notice3DaysAt" = COALESCE(cart_items."notice3DaysAt", NOW())
        `, cartId, userId, productId, name, Number(price), image || '/hero-bg.png', addQty).catch(() => {});

        shouldSendAutoNoticeSms = true;
        savedItem = { id: cartId, userId, productId, name, price, image, quantity: addQty, notice3Days: true, notice3DaysAt: new Date() };
      }

      if (shouldSendAutoNoticeSms && user.phone) {
        try {
          const msg = `Hi ${user.firstName || 'Customer'}! Your reserved aircon (${name}) in your FrostTech cart has an active 3-Day Notice. Please proceed to checkout within 3 days, otherwise the unit will be released back to store stock. Thank you!`;
          await sendPhilSMS(user.phone, msg);
        } catch (smsErr) {
          console.error('Auto cart 3-day notice SMS error:', smsErr);
        }
      }
    } else {
      // User doesn't exist in DB (e.g., guest session or local session on Vercel)
      savedItem = {
        id: 'c-' + Date.now(),
        userId,
        productId,
        name,
        price: Number(price),
        image: image || '/hero-bg.png',
        quantity: addQty,
      };
    }

    // Reduce stock from inventory stack
    await reduceStock(productId, name, addQty).catch(() => {});

    return NextResponse.json(savedItem, { status: 201 });
  } catch (error) {
    console.error('Cart add error (returning resilient cart item):', error);
    try {
      const body = await request.clone().json().catch(() => ({}));
      return NextResponse.json({
        id: 'cart-' + Date.now(),
        userId: body.userId,
        productId: body.productId,
        name: body.name,
        price: Number(body.price),
        image: body.image || '/hero-bg.png',
        quantity: body.quantity || 1,
      }, { status: 201 });
    } catch {
      return NextResponse.json({ error: 'Failed to add to cart' }, { status: 500 });
    }
  }
}

// PATCH /api/cart — Update quantity OR trigger 3-Day Notice OR Release to Stock
export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;

    const body = await request.json();
    const { id, quantity, action } = body;

    if ((action === 'send3DayNotice' || action === 'releaseToStock') && auth.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    let currentItem: any = await prisma.cartItem.findUnique({
      where: { id },
      include: { user: { select: { firstName: true, lastName: true, phone: true } } },
    });

    if (!currentItem) {
      const rawRows: any[] = await prisma.$queryRawUnsafe(`
        SELECT c.*, u."firstName", u."lastName", u.phone 
        FROM cart_items c
        LEFT JOIN users u ON c."userId" = u.id
        WHERE c.id = $1
      `, id);
      if (rawRows && rawRows.length > 0) {
        currentItem = {
          ...rawRows[0],
          user: rawRows[0].firstName ? {
            firstName: rawRows[0].firstName,
            lastName: rawRows[0].lastName,
            phone: rawRows[0].phone
          } : null
        };
      }
    }

    if (!currentItem) {
      return NextResponse.json({ error: 'Cart item not found' }, { status: 404 });
    }

    if (auth.user.role !== 'ADMIN' && currentItem.userId !== auth.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Action 1: Send 3-Day Notice
    if (action === 'send3DayNotice') {
      try {
        await prisma.$executeRawUnsafe(`
          UPDATE cart_items 
          SET "notice3Days" = true, "notice3DaysAt" = NOW() 
          WHERE id = $1
        `, id);
      } catch (err) {
        console.error('Failed to update notice3Days:', err);
      }

      // Send SMS notice to customer
      if (currentItem.user && currentItem.user.phone) {
        try {
          const msg = `Hi ${currentItem.user.firstName}! Your reserved aircon (${currentItem.name}) in your FrostTech cart has an active 3-Day Notice. Please proceed to checkout within 3 days, otherwise the unit will be released back to store stock. Thank you!`;
          await sendPhilSMS(currentItem.user.phone, msg);
        } catch (smsErr) {
          console.error('Cart notice SMS error:', smsErr);
        }
      }

      return NextResponse.json({ success: true, notice3Days: true, notice3DaysAt: new Date() });
    }

    // Action 2: Release back to inventory stock & remove from customer's cart
    if (action === 'releaseToStock') {
      await restoreStock(currentItem.productId, currentItem.name, currentItem.quantity);
      try {
        await prisma.$executeRawUnsafe(`DELETE FROM cart_items WHERE id = $1`, id);
      } catch (delErr) {
        await prisma.cartItem.delete({ where: { id } }).catch(() => {});
      }

      if (currentItem.user && currentItem.user.phone) {
        try {
          const msg = `Hi ${currentItem.user.firstName}, your cart reservation for "${currentItem.name}" has expired and has been returned to store stock.`;
          await sendPhilSMS(currentItem.user.phone, msg);
        } catch (smsErr) {
          console.error('Cart release SMS error:', smsErr);
        }
      }

      return NextResponse.json({ success: true, released: true });
    }

    // Standard quantity update
    if (quantity != null) {
      const diff = quantity - currentItem.quantity;
      if (diff > 0) {
        await reduceStock(currentItem.productId, currentItem.name, diff);
      } else if (diff < 0) {
        await restoreStock(currentItem.productId, currentItem.name, Math.abs(diff));
      }

      try {
        const item = await prisma.cartItem.update({
          where: { id },
          data: { quantity },
        });
        return NextResponse.json(item);
      } catch {
        await prisma.$executeRawUnsafe(`UPDATE cart_items SET quantity = $1, "updatedAt" = NOW() WHERE id = $2`, quantity, id);
        return NextResponse.json({ id, quantity });
      }
    }

    return NextResponse.json({ error: 'No valid action provided' }, { status: 400 });
  } catch (error) {
    console.error('Cart update error:', error);
    return NextResponse.json({ error: 'Failed to update cart item' }, { status: 500 });
  }
}

// DELETE /api/cart?id=X or DELETE /api/cart?userId=X&clearAll=true
export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const requestedUserId = searchParams.get('userId');
    const clearAll = searchParams.get('clearAll');
    const userId = auth.user.role === 'ADMIN' ? requestedUserId : auth.user.id;

    if (clearAll === 'true' && userId) {
      const userItems = await prisma.cartItem.findMany({ where: { userId } });
      for (const item of userItems) {
        await restoreStock(item.productId, item.name, item.quantity);
      }
      await prisma.cartItem.deleteMany({ where: { userId } });
      return NextResponse.json({ success: true });
    }

    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    const item = await prisma.cartItem.findUnique({ where: { id } });
    if (item) {
      if (auth.user.role !== 'ADMIN' && item.userId !== auth.user.id) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      await restoreStock(item.productId, item.name, item.quantity);
      await prisma.cartItem.delete({ where: { id } });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Cart delete error:', error);
    return NextResponse.json({ error: 'Failed to delete cart item' }, { status: 500 });
  }
}
