import type { MetadataRoute } from "next";

/** Installing Olivia on a phone's home screen: it opens full screen, like an app (public/sw.js keeps it working offline). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Olivia — Personal Dashboard",
    short_name: "Olivia",
    description: "Net worth, stocks and crypto, films, books and life plans in one place.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f3ea",
    theme_color: "#f6f3ea",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
