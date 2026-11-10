import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

export const dynamic = 'force-dynamic';
const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { mediaId } = body;

    if (!mediaId) {
      return NextResponse.json({ error: 'mediaId is required' }, { status: 400 });
    }

    const media = await prisma.media.findUnique({
      where: { id: mediaId },
      select: { id: true, sourceRef: true }
    });

    if (!media) {
      return NextResponse.json({ error: 'Media not found' }, { status: 404 });
    }

    let existingMeta: Record<string, any> = {};
    if (media.sourceRef) {
      try {
        const parsed = JSON.parse(media.sourceRef);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          existingMeta = parsed;
        }
      } catch {
        existingMeta = {};
      }
    }

    existingMeta.skippedTmdbMatch = true;

    await prisma.media.update({
      where: { id: mediaId },
      data: {
        sourceRef: JSON.stringify(existingMeta)
      }
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('Failed to skip TMDB match:', err);
    return NextResponse.json({ error: 'Failed to skip match', details: err.message }, { status: 500 });
  }
}
