import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { recordAuditLog, getClientIp } from '@/lib/audit';

async function ensureInventorySchema() {
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "inventory_items" (
        "id" TEXT PRIMARY KEY,
        "sku" TEXT NOT NULL UNIQUE,
        "brand" TEXT NOT NULL,
        "model" TEXT NOT NULL,
        "category" TEXT NOT NULL,
        "horsepower" TEXT,
        "description" TEXT,
        "stock" INTEGER NOT NULL DEFAULT 0,
        "price" DOUBLE PRECISION NOT NULL,
        "image" TEXT,
        "images" TEXT[] DEFAULT ARRAY[]::TEXT[],
        "status" TEXT NOT NULL DEFAULT 'In Stock',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "horsepower" TEXT;`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "description" TEXT;`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "images" TEXT[] DEFAULT ARRAY[]::TEXT[];`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "status" TEXT DEFAULT 'In Stock';`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "image" TEXT;`);
  } catch (err) {
    console.error('ensureInventorySchema error:', err);
  }
}

// GET /api/inventory (ADMIN only)
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    await ensureInventorySchema();
    let items = await prisma.inventoryItem.findMany({
      orderBy: { createdAt: 'desc' },
    });

    // Auto-seed inventory if database is empty (e.g. on cloud Neon PostgreSQL)
    if (items.length === 0) {
      const seedItems = [
        { sku: 'AC-CAR-01', brand: 'Carrier', model: 'Inverter', category: 'Split Type Inverter', horsepower: '1.0 HP', description: 'Carrier Inverter Split Type AC with R32 refrigerant.', stock: 10, price: 32000, status: 'In Stock', image: '/hero-bg.png', images: ['/hero-bg.png'] },
        { sku: 'AC-CHQ-01', brand: 'Chiq', model: 'Inverter', category: 'Split Type Inverter', horsepower: '1.0 HP', description: 'Chiq Inverter Split Type AC, energy saving.', stock: 8, price: 18500, status: 'In Stock', image: '/hero-bg.png', images: ['/hero-bg.png'] },
        { sku: 'AC-IFF-01', brand: 'iFFALCON', model: 'Inverter', category: 'Split Type Inverter', horsepower: '1.0 HP', description: 'iFFALCON Inverter Split Type AC with smart AI.', stock: 12, price: 19900, status: 'In Stock', image: '/hero-bg.png', images: ['/hero-bg.png'] },
        { sku: 'AC-MID-01', brand: 'Midea', model: 'Full DC Inverter', category: 'Split Type Inverter', horsepower: '1.5 HP', description: 'Midea Full DC Inverter with iECO mode.', stock: 15, price: 26500, status: 'In Stock', image: '/hero-bg.png', images: ['/hero-bg.png'] },
        { sku: 'AC-SAM-01', brand: 'Samsung', model: 'Inverter', category: 'Split Type Inverter', horsepower: '1.5 HP', description: 'Samsung Inverter Split Type AC, fast cooling.', stock: 6, price: 35000, status: 'In Stock', image: '/hero-bg.png', images: ['/hero-bg.png'] },
        { sku: 'AC-TCL-01', brand: 'TCL', model: 'Split type Inverter', category: 'Split Type Inverter', horsepower: '1.0 HP', description: 'TCL Split Type Inverter with TitanGold fins.', stock: 20, price: 16990, status: 'In Stock', image: '/hero-bg.png', images: ['/hero-bg.png'] },
        { sku: 'PRT-R32-10', brand: 'Generic', model: 'Refrigerant R-32 (10kg Cylinder)', category: 'Spare Parts', horsepower: null, description: '10kg R-32 Refrigerant Cylinder.', stock: 10, price: 4500, status: 'In Stock', image: '/hero-bg.png', images: ['/hero-bg.png'] },
        { sku: 'PRT-CAP-45', brand: 'Generic', model: 'Starting Capacitor 45uF 450V', category: 'Spare Parts', horsepower: null, description: 'Universal 45uF 450V starting capacitor.', stock: 35, price: 350, status: 'In Stock', image: '/hero-bg.png', images: ['/hero-bg.png'] },
        { sku: 'PRT-COP-14', brand: 'Generic', model: 'Copper Tube 1/4" x 1/2" (Roll)', category: 'Spare Parts', horsepower: null, description: 'High-grade copper tubing 1/4" x 1/2" roll.', stock: 5, price: 3200, status: 'In Stock', image: '/hero-bg.png', images: ['/hero-bg.png'] },
        { sku: 'PRT-MID-CMP', brand: 'Midea', model: 'Midea Compressor', category: 'Split Type Inverter', horsepower: '0.75 HP', description: 'Best Budget friendly AC compressor replacement.', stock: 10, price: 13000, status: 'In Stock', image: '/hero-bg.png', images: ['/hero-bg.png'] }
      ];

      for (const item of seedItems) {
        try {
          await prisma.inventoryItem.create({ data: item });
        } catch { }
      }

      items = await prisma.inventoryItem.findMany({
        orderBy: { createdAt: 'desc' },
      });
    }

    // Sync any storefront Product that has no matching InventoryItem so Admin can always view/delete it
    try {
      const storefrontProducts = await prisma.product.findMany({ include: { variants: true } });
      let syncedMissing = false;
      for (const p of storefrontProducts) {
        const pBrand = (p.brand || '').trim().toLowerCase();
        const pName = (p.name || '').trim().toLowerCase();
        const hasInv = items.some((i) => {
          const iBrand = (i.brand || '').trim().toLowerCase();
          const iModel = (i.model || '').trim().toLowerCase();
          return iBrand === pBrand && (iModel === pName || iModel.includes(pName) || pName.includes(iModel));
        });
        if (!hasInv) {
          const totalStock = p.variants?.length > 0 ? p.variants.reduce((sum, v) => sum + (v.stock || 0), 0) : 10;
          const sku = `PRD-${p.id.slice(-6).toUpperCase()}`;
          await prisma.inventoryItem.upsert({
            where: { sku },
            update: {},
            create: {
              sku,
              brand: p.brand || 'Generic',
              model: p.name || 'Product',
              category: p.category || 'Split Type Inverter',
              horsepower: p.horsepower || null,
              description: p.description || null,
              stock: totalStock,
              price: p.price || 0,
              image: p.image || '/hero-bg.png',
              images: p.images && p.images.length > 0 ? p.images : p.image ? [p.image] : ['/hero-bg.png'],
              status: totalStock > 5 ? 'In Stock' : totalStock > 0 ? 'Low Stock' : 'Out of Stock',
            },
          });
          syncedMissing = true;
        }
      }
      if (syncedMissing) {
        items = await prisma.inventoryItem.findMany({
          orderBy: { createdAt: 'desc' },
        });
      }
    } catch (syncErr) {
      console.error('Sync storefront products to inventory error:', syncErr);
    }

    return NextResponse.json(items);
  } catch (error: any) {
    console.error('Inventory fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch inventory', details: error?.message }, { status: 500 });
  }
}

// POST /api/inventory - Add new item (ADMIN only)
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    const body = await request.json();
    const cleanSku = (body.sku || '').trim();

    if (!cleanSku) {
      return NextResponse.json({ error: 'SKU code is required.' }, { status: 400 });
    }

    // Check for duplicate SKU before inserting
    const existingSkuItem = await prisma.inventoryItem.findUnique({
      where: { sku: cleanSku },
    });
    if (existingSkuItem) {
      return NextResponse.json(
        { error: `The SKU code "${cleanSku}" is already used by "${existingSkuItem.brand} ${existingSkuItem.model}". Please provide a unique SKU code.` },
        { status: 409 }
      );
    }

    const images: string[] = Array.isArray(body.images) && body.images.length > 0
      ? body.images
      : body.image ? [body.image] : [];
    const mainImage = images[0] || body.image || 'https://via.placeholder.com/300';

    const inventoryData = {
      sku: cleanSku,
      brand: body.brand,
      model: body.model,
      category: body.category,
      horsepower: body.horsepower || null,
      description: body.description || null,
      stock: parseInt(body.stock, 10) || 0,
      price: parseFloat(body.price),
      image: mainImage,
      images: images,
      status: (parseInt(body.stock, 10) || 0) > 5 ? 'In Stock' : (parseInt(body.stock, 10) || 0) > 0 ? 'Low Stock' : 'Out of Stock',
    };

    const item = await prisma.inventoryItem.create({ data: inventoryData });

    // Automatic add to landing page / storefront as "Brand New" or "Second Hand"
    const conditionLabel = body.condition === 'Second Hand' ? 'Second Hand' : 'Brand New';
    const badgeLabel = conditionLabel === 'Second Hand' ? 'Used' : 'Brand New';
    const slug = (inventoryData.sku || inventoryData.model).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now().toString().slice(-4);

    const existingProduct = await prisma.product.findFirst({
      where: {
        name: inventoryData.model,
        brand: inventoryData.brand,
        category: inventoryData.category,
      },
      include: { variants: true },
    });

    if (existingProduct) {
      await prisma.productVariant.create({
        data: {
          productId: existingProduct.id,
          condition: conditionLabel,
          price: inventoryData.price,
          stock: inventoryData.stock,
        },
      });

      const allVariants = [...existingProduct.variants, { price: inventoryData.price }];
      const lowestPrice = Math.min(...allVariants.map((v) => v.price));
      await prisma.product.update({
        where: { id: existingProduct.id },
        data: {
          price: lowestPrice,
          image: mainImage || existingProduct.image,
          images: images.length > 0 ? images : existingProduct.images,
          horsepower: inventoryData.horsepower || existingProduct.horsepower,
          description: inventoryData.description || existingProduct.description,
          badge: badgeLabel,
        },
      });
    } else {
      const newProduct = await prisma.product.create({
        data: {
          slug,
          name: inventoryData.model,
          brand: inventoryData.brand,
          category: inventoryData.category,
          price: inventoryData.price,
          image: mainImage,
          images: images,
          horsepower: inventoryData.horsepower,
          description: inventoryData.description,
          badge: badgeLabel,
          specs: inventoryData.horsepower ? [inventoryData.horsepower, conditionLabel, inventoryData.category] : [conditionLabel, inventoryData.category],
        },
      });

      await prisma.productVariant.create({
        data: {
          productId: newProduct.id,
          condition: conditionLabel,
          price: inventoryData.price,
          stock: inventoryData.stock,
        },
      });
    }

    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'CREATE',
      entity: 'Product',
      entityId: item.id,
      details: `Added inventory item ${item.brand} ${item.model} (SKU: ${item.sku}, Stock: ${item.stock}, ₱${item.price}).`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(item, { status: 201 });
  } catch (error: any) {
    console.error('Inventory create error:', error);
    if (error.code === 'P2002' && error.meta?.target?.includes('sku')) {
      return NextResponse.json(
        { error: 'This SKU code is already taken by another inventory item. Please enter a unique SKU.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message || 'Failed to create inventory item' }, { status: 500 });
  }
}

async function findMatchingProducts(brand: string, model: string, sku?: string | null) {
  const brandNorm = (brand || '').trim().toLowerCase();
  const modelNorm = (model || '').trim().toLowerCase();
  const skuSuffix = sku && sku.startsWith('PRD-') ? sku.slice(4).toUpperCase() : null;
  const candidates = await prisma.product.findMany({
    include: { variants: true },
  });
  return candidates.filter((p) => {
    if (skuSuffix && p.id.slice(-6).toUpperCase() === skuSuffix) return true;
    const pBrand = (p.brand || '').trim().toLowerCase();
    const pName = (p.name || '').trim().toLowerCase();
    const pFull = `${pBrand} ${pName}`.trim();
    if (pBrand !== brandNorm && pFull !== `${brandNorm} ${modelNorm}`.trim()) return false;
    return (
      pName === modelNorm ||
      pName.includes(modelNorm) ||
      modelNorm.includes(pName) ||
      pFull === `${brandNorm} ${modelNorm}`.trim()
    );
  });
}

// PATCH /api/inventory - Update stock or details (ADMIN only)
export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    const body = await request.json();
    const { id, discountPercent, removeDiscount, ...data } = body;

    const existingItem = await prisma.inventoryItem.findUnique({ where: { id } });
    if (!existingItem) {
      return NextResponse.json({ error: 'Inventory item not found' }, { status: 404 });
    }

    const matchingProds = await findMatchingProducts(existingItem.brand, existingItem.model);
    const prod = matchingProds[0] || null;

    let originalPriceToSave: number | null | undefined = undefined;
    if (removeDiscount) {
      const restoredPrice = prod?.originalPrice && prod.originalPrice > 0 ? prod.originalPrice : existingItem.price;
      data.price = restoredPrice;
      originalPriceToSave = null;
    } else if (discountPercent !== undefined) {
      const pct = Number(discountPercent);
      if (isNaN(pct) || pct <= 0 || pct >= 100) {
        return NextResponse.json({ error: 'Discount percentage must be between 1 and 99.' }, { status: 400 });
      }
      const basePrice = prod?.originalPrice && prod.originalPrice > existingItem.price ? prod.originalPrice : existingItem.price;
      const newPrice = Math.round((basePrice * (1 - pct / 100)) * 100) / 100;
      data.price = newPrice;
      originalPriceToSave = basePrice;
    }

    const item = await prisma.inventoryItem.update({
      where: { id },
      data,
    });

    // If stock or price changed, sync with all matching storefront products & variants
    if (data.stock !== undefined || data.price !== undefined || originalPriceToSave !== undefined) {
      try {
        for (const p of matchingProds) {
          if (originalPriceToSave !== undefined || data.price !== undefined) {
            await prisma.product.update({
              where: { id: p.id },
              data: {
                ...(data.price !== undefined ? { price: parseFloat(data.price) } : {}),
                ...(originalPriceToSave !== undefined ? { originalPrice: originalPriceToSave } : {}),
              },
            });
          }
          if (p.variants && p.variants.length > 0) {
            for (const v of p.variants) {
              await prisma.productVariant.update({
                where: { id: v.id },
                data: {
                  ...(data.stock !== undefined ? { stock: parseInt(data.stock, 10) || 0 } : {}),
                  ...(data.price !== undefined ? { price: parseFloat(data.price) || v.price } : {}),
                },
              });
            }
          }
        }
      } catch (syncErr) {
        console.error('Error syncing inventory stock/price to product variant:', syncErr);
      }
    }

    const auditDetails = removeDiscount
      ? `Removed discount from ${item.brand} ${item.model} (SKU: ${item.sku}, Restored Price: ₱${item.price}).`
      : discountPercent !== undefined
        ? `Applied ${discountPercent}% discount to ${item.brand} ${item.model} (SKU: ${item.sku}, New Price: ₱${item.price}).`
        : `Updated inventory item ${item.brand} ${item.model} (SKU: ${item.sku}).`;

    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'UPDATE',
      entity: 'Product',
      entityId: item.id,
      details: auditDetails,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(item);
  } catch (error) {
    console.error('Inventory update error:', error);
    return NextResponse.json({ error: 'Failed to update inventory' }, { status: 500 });
  }
}

// DELETE /api/inventory?id=X (ADMIN only)
export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAuth(request, ['ADMIN']);
    if (auth.error) return auth.error;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'ID is required' }, { status: 400 });

    const deleted = await prisma.inventoryItem.delete({ where: { id } });

    // Also remove matching product(s) from storefront
    try {
      const matchingProds = await findMatchingProducts(deleted.brand, deleted.model, deleted.sku);
      for (const p of matchingProds) {
        await prisma.productVariant.deleteMany({ where: { productId: p.id } }).catch(() => {});
        await prisma.favorite.deleteMany({ where: { productId: p.id } }).catch(() => {});
        await prisma.review.deleteMany({ where: { productId: p.id } }).catch(() => {});
        await prisma.cartItem.deleteMany({ where: { productId: p.id } }).catch(() => {});
        await prisma.product.delete({ where: { id: p.id } });
      }
    } catch (syncErr) {
      console.error('Error deleting matching storefront product:', syncErr);
    }

    await recordAuditLog({
      actorId: auth.user.id,
      actorName: `${auth.user.firstName} ${auth.user.lastName}`,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'DELETE',
      entity: 'Product',
      entityId: id,
      details: `Deleted inventory item ${deleted.brand} ${deleted.model} (SKU: ${deleted.sku}).`,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Inventory delete error:', error);
    return NextResponse.json({ error: 'Failed to delete item' }, { status: 500 });
  }
}
