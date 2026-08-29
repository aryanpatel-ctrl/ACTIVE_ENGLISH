/** @type {import('next').NextConfig} */
const nextConfig = {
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
