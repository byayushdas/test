import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
    ],
  },
  async redirects() {
    return [
      {
        source: '/farmer',
        destination: '/farmer/farmerHub/dashboard',
        permanent: false,
      },
      {
        source: '/processor',
        destination: '/processor/processorHub/dashboard',
        permanent: false,
      },
      {
        source: '/distributor',
        destination: '/distributor/distributorHub/dashboard',
        permanent: false,
      },
      {
        source: '/retailer',
        destination: '/retailer/retailerHub/dashboard',
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
