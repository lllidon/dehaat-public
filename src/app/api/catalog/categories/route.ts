import { NextResponse } from 'next/server';
import {
  catalogMediaUrl,
  readCatalogCollection,
  type CatalogCategory,
} from '@/lib/catalog';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const firstPage = await readCatalogCollection<CatalogCategory>('categories', {
      page: 1,
      limit: 100,
      sort: 'name',
    });
    const remainingPages = await Promise.all(
      Array.from({ length: Math.max(0, firstPage.pages - 1) }, (_, index) =>
        readCatalogCollection<CatalogCategory>('categories', {
          page: index + 2,
          limit: 100,
          sort: 'name',
        }),
      ),
    );
    const items = [firstPage, ...remainingPages]
      .flatMap(page => page.items)
      .filter(category => Number(category.level) === 1 || Number(category.level) === 2)
      .map(category => ({
        ...category,
        imageUrl: catalogMediaUrl(category.imageUrl) || undefined,
        thumbnailUrl: catalogMediaUrl(category.thumbnailUrl) || undefined,
      }));

    return NextResponse.json({ items }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'دریافت دسته‌بندی‌های دهات ناموفق بود.';
    return NextResponse.json({ message }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
