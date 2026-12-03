import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Every screen is per-user and read through RLS, so pages render on request.
  // Self-contained server bundle for the Docker image (see Dockerfile).
  output: 'standalone',
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

export default nextConfig
