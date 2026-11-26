import type { NextConfig } from "next";

const isGithubPages = process.env.GITHUB_PAGES === "true";

const nextConfig: NextConfig = {
  transpilePackages: ["@parcelshield/shared"],
  ...(isGithubPages
    ? {
        output: "export",
        basePath: "/parcelshield-bd",
        images: { unoptimized: true },
      }
    : {}),
};

export default nextConfig;
