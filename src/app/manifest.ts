import type { MetadataRoute } from "next";

/** Served at /manifest.webmanifest. Icons live in public/ so the URLs are stable for installed apps. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "toolmana",
    short_name: "toolmana",
    description: "Personal news reader",
    start_url: "/",
    display: "standalone",
    background_color: "#18181b",
    theme_color: "#18181b",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
