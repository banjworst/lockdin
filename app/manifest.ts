import type { MetadataRoute } from "next";

/**
 * Lets people add LockdIn to their Home Screen. On iPhone and iPad, web push only works
 * for a site added this way and opened from there.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LockdIn",
    short_name: "LockdIn",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#10b981",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
