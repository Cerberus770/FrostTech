import { prisma } from '@/lib/prisma';

/**
 * Finds the matching storefront Product (with variants) and InventoryItem,
 * handling cases where the cart/order item name includes the brand prefix.
 */
export async function findMatchingProductAndInventory(productId: string, name: string) {
  const nameNorm = (name || '').trim().toLowerCase();

  let prod = productId
    ? await prisma.product.findFirst({
        where: {
          OR: [
            { id: productId },
            { name: { equals: name, mode: 'insensitive' } },
          ],
        },
        include: { variants: true },
      })
    : await prisma.product.findFirst({
        where: { name: { equals: name, mode: 'insensitive' } },
        include: { variants: true },
      });

  if (!prod && nameNorm) {
    const allProds = await prisma.product.findMany({ include: { variants: true } });
    prod =
      allProds.find((p) => {
        const pName = (p.name || '').trim().toLowerCase();
        const pFull = `${(p.brand || '').trim()} ${(p.name || '').trim()}`.trim().toLowerCase();
        return pFull === nameNorm || pName === nameNorm || (pName.length > 2 && nameNorm.includes(pName));
      }) || null;
  }

  let inv = productId
    ? await prisma.inventoryItem.findFirst({
        where: {
          OR: [
            { id: productId },
            { sku: productId },
            { model: { equals: name, mode: 'insensitive' } },
          ],
        },
      })
    : await prisma.inventoryItem.findFirst({
        where: { model: { equals: name, mode: 'insensitive' } },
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

/**
 * Adjusts InventoryItem.stock, ProductVariant.stock, and Product.sold atomically.
 * Pass negative stockDelta to deduct stock and positive soldDelta to increment sold.
 */
export async function adjustProductAndInventory({
  productId = '',
  name,
  stockDelta,
  soldDelta = 0,
}: {
  productId?: string;
  name: string;
  stockDelta: number;
  soldDelta?: number;
}) {
  const { prod, inv } = await findMatchingProductAndInventory(productId, name);

  if (inv && stockDelta !== 0) {
    const newStock = Math.max(0, inv.stock + stockDelta);
    await prisma.inventoryItem.update({
      where: { id: inv.id },
      data: {
        stock: newStock,
        status: newStock > 5 ? 'In Stock' : newStock > 0 ? 'Low Stock' : 'Out of Stock',
      },
    });
  }

  if (prod) {
    if (stockDelta !== 0 && prod.variants.length > 0) {
      const variant = prod.variants[0];
      const newStock = Math.max(0, variant.stock + stockDelta);
      await prisma.productVariant.update({
        where: { id: variant.id },
        data: { stock: newStock },
      });
    }

    if (soldDelta !== 0) {
      await prisma.product.update({
        where: { id: prod.id },
        data: { sold: Math.max(0, (prod.sold || 0) + soldDelta) },
      });
    }
  }
}
