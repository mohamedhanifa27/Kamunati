import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

export const dynamic = 'force-dynamic';
const prisma = new PrismaClient();

export async function GET() {
  try {
    const rawMedia = await prisma.media.findMany({
      where: {
        tmdbId: null
      },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { torrents: true }
        }
      }
    });

    // Filter out items that have been explicitly skipped
    const filtered = rawMedia.filter(m => {
      if (!m.sourceRef) return true;
      try {
        const parsed = JSON.parse(m.sourceRef);
        return !parsed.skippedTmdbMatch;
      } catch {
        return true;
      }
    });

    const items = filtered.map(m => ({
      id: m.id,
      title: m.title,
      releaseYear: m.releaseYear,
      type: m.type,
      torrentsCount: m._count?.torrents || 0,
      createdAt: m.createdAt
    }));

    return NextResponse.json({ items });
  } catch (err: any) {
    console.error('Failed to get unlinked media:', err);
    return NextResponse.json({ error: 'Failed to fetch unlinked media', details: err.message }, { status: 500 });
  }
}
