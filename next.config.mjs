/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  swcMinify: true,
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  // Cache compiled pages in dev mode for 1 hour so switching pages is instantaneous
  onDemandEntries: {
    maxInactiveAge: 60 * 60 * 1000,
    pagesBufferLength: 50,
  },
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      'recharts',
      'exceljs',
      'date-fns',
      'clsx',
      'tailwind-merge',
    ],
  },
  async rewrites() {
    const rawApiUrl =
      process.env.NEXT_PUBLIC_API_URL || 'https://guptajiconstruction.com';
    const apiUrl = rawApiUrl.replace(/\/+$/, '').replace(/\/api$/, '');
    return [
      {
        source: '/api/:path*',
        destination: `${apiUrl}/api/:path*`,
      },
      {
        source: '/uploads/:path*',
        destination: `${apiUrl}/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;
