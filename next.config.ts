import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  outputFileTracingIncludes: {
    "/**": ["./data/*.csv", "./data/*.json", "./data/*.geojson"],
  },
};

export default nextConfig;
