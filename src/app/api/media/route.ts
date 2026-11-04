export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get('category');
    const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '20', 10), 1), 50);

    const where: any = {};
    if (category && category !== 'ALL') {
      where.category = category;
    }

    // Try finding published media first
    let media = await prisma.media.findMany({
      where: {
        isPublished: true,
        ...where,
      },
      orderBy: [
        { isFeatured: 'desc' },
        { createdAt: 'desc' },
      ],
      take: limit,
    });

    // If none found with isPublished, fallback to all matching
    if (media.length === 0) {
      media = await prisma.media.findMany({
        where,
        orderBy: [
          { isFeatured: 'desc' },
          { createdAt: 'desc' },
        ],
        take: limit,
      });
    }

    return NextResponse.json(media);
  } catch (err: any) {
    console.error('GET /api/media error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
