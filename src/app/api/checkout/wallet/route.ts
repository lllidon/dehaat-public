// Older cart tabs use this URL. A browser redirect preserves the POST body
// and lets the browser attach the cookie scoped to /api/customer.
export function POST() {
  return new Response(null, {
    status: 307,
    headers: { Location: '/api/customer/checkout/wallet', 'Cache-Control': 'no-store' },
  });
}
