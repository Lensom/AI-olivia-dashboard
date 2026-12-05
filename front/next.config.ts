import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pages that were merged into others or retired: old links and bookmarks land where the content went.
  async redirects() {
    return [
      { source: "/cinematography/year", destination: "/cinematography/stats", permanent: false },
      { source: "/cinematography/franchises", destination: "/cinematography/achievements#franchises", permanent: false },
      // Investing has no home page of its own: it opens on Overview, and the page list lives at /investing/pages.
      { source: "/investing", destination: "/investing/dashboard", permanent: false },
    ];
  },
};

export default nextConfig;
