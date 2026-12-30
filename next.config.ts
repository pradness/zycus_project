import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["mammoth", "docx"],
  async rewrites() {
    return [
      {
        source: "/ppt",
        destination: "/ppt/index.html",
      },
    ];
  },
};

export default nextConfig;
