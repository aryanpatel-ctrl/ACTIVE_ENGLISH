import path from 'node:path';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Lets the browser tests run their own `next dev` next to a developer's one (Next
  // allows a single dev server per build folder). Unset, this is the usual `.next`.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  output: 'standalone',
  outputFileTracingRoot: path.join(process.cwd(), '../../'),
  transpilePackages: ['@ielts/shared', 'react-quill-new'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;
