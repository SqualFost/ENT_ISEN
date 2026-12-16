import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "localhost",
    "127.0.0.1",
    "172.16.127.13",
    "192.168.1.3",
  ],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
