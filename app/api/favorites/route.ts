import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

let favoritesSchemaEnsured = false;

async function ensureFavoritesSchema() {
  if (favoritesSchemaEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "favorites" (
        "id" TEXT PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "productId" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX IF NOT EXISTS "favorites_userId_productId_key" ON "favorites"("userId", "productId");
    `);
    favoritesSchemaEnsured = true;
  } catch (err) {
    console.error('ensureFavoritesSchema error:', err);
  }
}

// GET /api/favorites - Get logged-in user's favorited products (even if out of stock) + similar in-stock suggestions
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;

    await ensureFavoritesSchema();

    const favorites = await prisma.favorite.findMany({
      where: { userId: auth.user.id },
      orderBy: { createdAt: 'desc' },
    });

    if (favorites.length === 0) {
      return NextResponse.json([]);
    }

    const productIds = favorites.map((f) => f.productId);
    const allProducts = await prisma.product.findMany({
      include: { variants: true },
    });

    const productMap = new Map(allProducts.map((p) => [p.id, p]));

    const result = favorites
      .map((fav) => {
        const product = productMap.get(fav.productId);
        if (!product) return null;

        const totalStock = (product.variants || []).reduce((sum, v) => sum + (v.stock || 0), 0);
        const isOutOfStock = totalStock <= 0;

        // Find similar in-stock items (same category or horsepower or brand, excluding self)
        const similarProducts = allProducts
          .filter((candidate) => {
            if (candidate.id === product.id) return false;
            const cStock = (candidate.variants || []).reduce((sum, v) => sum + (v.stock || 0), 0);
            if (cStock <= 0) return false;
            return (
              candidate.category === product.category ||
              (product.horsepower && candidate.horsepower === product.horsepower) ||
              candidate.brand === product.brand
            );
          })
          .sort((a, b) => {
            const score = (p: typeof a) =>
              (p.category === product.category ? 2 : 0) +
              (product.horsepower && p.horsepower === product.horsepower ? 2 : 0) +
              (p.brand === product.brand ? 1 : 0);
            return score(b) - score(a);
          })
          .slice(0, 4);

        return {
          favoriteId: fav.id,
          productId: product.id,
          createdAt: fav.createdAt,
          isOutOfStock,
          totalStock,
          product,
          similarProducts,
        };
      })
      .filter(Boolean);

    return NextResponse.json(result);
  } catch (error) {
    console.error('Favorites fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch favorites' }, { status: 500 });
  }
}

// POST /api/favorites - Toggle favorite for a product
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;

    await ensureFavoritesSchema();

    const body = await request.json();
    const productId = String(body.productId || '').trim();
    if (!productId) {
      return NextResponse.json({ error: 'Product ID is required.' }, { status: 400 });
    }

    const existing = await prisma.favorite.findUnique({
      where: {
        userId_productId: {
          userId: auth.user.id,
          productId,
        },
      },
    });

    if (existing) {
      await prisma.favorite.delete({ where: { id: existing.id } });
      return NextResponse.json({ favorited: false, productId });
    }

    await prisma.favorite.create({
      data: {
        userId: auth.user.id,
        productId,
      },
    });

    return NextResponse.json({ favorited: true, productId }, { status: 201 });
  } catch (error) {
    console.error('Favorite toggle error:', error);
    return NextResponse.json({ error: 'Failed to update favorite' }, { status: 500 });
  }
}
