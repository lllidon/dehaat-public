import type { NextConfig } from 'next';

const businessPanelOrigin = (process.env.BUSINESS_PANEL_ORIGIN || 'http://localhost:3002').replace(/\/+$/, '');
const servicePanelOrigin = (process.env.SERVICE_PANEL_ORIGIN || 'http://localhost:5174').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async rewrites() {
    return [
      { source: '/workspace/business', destination: businessPanelOrigin + '/workspace/business/' },
      { source: '/workspace/business/:path*', destination: businessPanelOrigin + '/workspace/business/:path*' },
      { source: '/workspace/services', destination: servicePanelOrigin + '/workspace/services/' },
      { source: '/workspace/services/:path*', destination: servicePanelOrigin + '/workspace/services/:path*' },
    ];
  },
};

export default nextConfig;
