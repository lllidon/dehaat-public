import { NextResponse } from 'next/server';
import { readCatalogRootCategories } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const items = await readCatalogRootCategories();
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
