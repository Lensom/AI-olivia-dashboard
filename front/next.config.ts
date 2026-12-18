import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The service worker must never be cached itself, or a fixed version would take days to reach phones.
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] }];
  },
  // Pages that were merged into others or retired: old links and bookmarks land where the content went.
  async redirects() {
    return [
      { source: "/cinematography/year", destination: "/cinematography/stats", permanent: false },
      { source: "/cinematography/franchises", destination: "/cinematography/achievements#franchises", permanent: false },
      // Investing has no home page of its own: it opens on Overview, and the page list lives at /investing/pages.
      { source: "/investing", destination: "/investing/dashboard", permanent: false },
      // Finance and Activities became the two tabs of Operations.
      { source: "/investing/activities", destination: "/investing/operations", permanent: false },
      { source: "/investing/finance", destination: "/investing/operations?tab=funding", permanent: false },
    ];
  },
};

export default nextConfig;
