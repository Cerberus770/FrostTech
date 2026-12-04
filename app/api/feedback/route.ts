import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

async function ensureFeedbackSchema() {
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "customer_feedbacks" (
        "id" TEXT PRIMARY KEY,
        "customerName" TEXT NOT NULL,
        "customerLocation" TEXT,
        "customerAvatar" TEXT,
        "unitModel" TEXT NOT NULL,
        "serviceType" TEXT DEFAULT 'Installment AC Purchase',
        "rating" INTEGER NOT NULL DEFAULT 5,
        "review" TEXT NOT NULL,
        "imageUrl" TEXT,
        "verified" BOOLEAN DEFAULT true,
        "date" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`ALTER TABLE "customer_feedbacks" ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;`);
  } catch (err) {
    console.error('ensureFeedbackSchema error:', err);
  }
}

// GET /api/feedback - Retrieve customer feedback reviews
export async function GET() {
  try {
    await ensureFeedbackSchema();

    const feedbacks: any[] = await prisma.$queryRawUnsafe(`
      SELECT * FROM "customer_feedbacks" ORDER BY "createdAt" DESC;
    `);

    return NextResponse.json(feedbacks);
  } catch (error: any) {
    console.error('Feedback fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch customer feedback', details: error?.message }, { status: 500 });
  }
}

// POST /api/feedback - Customer submits a review
export async function POST(request: NextRequest) {
  try {
    await ensureFeedbackSchema();
    const body = await request.json();

    const customerName = (body.customerName || 'Anonymous Customer').trim();
    const customerLocation = (body.customerLocation || 'Philippines').trim();
    const unitModel = (body.unitModel || 'FrostTech Air Conditioner').trim();
    const serviceType = body.serviceType || 'AC Purchase / Installment';
    const rating = Math.min(5, Math.max(1, parseInt(body.rating, 10) || 5));
    const review = (body.review || '').trim();
    const imageUrl = typeof body.imageUrl === 'string' && body.imageUrl.trim() ? body.imageUrl.trim() : null;

    if (!review) {
      return NextResponse.json({ error: 'Review text cannot be empty.' }, { status: 400 });
    }

    const id = 'fb-' + Date.now();
    const initials = customerName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w: string) => w[0].toUpperCase())
      .join('') || 'FC';

    const dateStr = new Date().toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });

    await prisma.$executeRawUnsafe(
      `INSERT INTO "customer_feedbacks" ("id", "customerName", "customerLocation", "customerAvatar", "unitModel", "serviceType", "rating", "review", "imageUrl", "verified", "date")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11);`,
      id,
      customerName,
      customerLocation,
      initials,
      unitModel,
      serviceType,
      rating,
      review,
      imageUrl,
      true,
      dateStr
    );

    const created = {
      id,
      customerName,
      customerLocation,
      customerAvatar: initials,
      unitModel,
      serviceType,
      rating,
      review,
      imageUrl,
      verified: true,
      date: dateStr,
      createdAt: new Date(),
    };

    return NextResponse.json(created, { status: 201 });
  } catch (error: any) {
    console.error('Feedback submit error:', error);
    return NextResponse.json({ error: 'Failed to submit review', details: error?.message }, { status: 500 });
  }
}

