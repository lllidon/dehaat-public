import { NextRequest, NextResponse } from 'next/server';
import { readCatalogProducts } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const limit = Math.min(48, Math.max(1, Number(params.get('limit')) || 12));
  try {
    const result = await readCatalogProducts({
      page,
      limit,
      search: params.get('search') || undefined,
      categoryIds: params.get('categoryIds') || undefined,
      brandId: params.get('brandId') || undefined,
      unitCode: params.get('unitCode') || undefined,
      sort: params.get('sort') === 'newest' ? 'newest' : 'name',
    });
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ارتباط با کاتالوگ دهات برقرار نشد.';
    return NextResponse.json({ message }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
