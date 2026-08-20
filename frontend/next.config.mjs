/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
    remotePatterns: [
      { hostname: 'www.digikey.com' },
      { hostname: 'mm.digikey.com' },
      { hostname: 'media.digikey.com' },
    ],
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: '/api/:path*',
          destination: 'http://127.0.0.1:9201/api/:path*',
        },
        {
          source: '/auth/:path*',
          destination: 'http://127.0.0.1:9201/auth/:path*',
        },
      ],
    }
  },
}

export default nextConfig
