import type { MetadataRoute } from "next";
import { assetPath } from "@/lib/utils";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Esmail Ali | Data Scientist & Software Developer",
    short_name: "esmailx",
    description:
      "Bilingual portfolio of Esmail Ali (Esmail Alsayaghi) — data science, data engineering, Flutter apps, Next.js web platforms, IoT systems, and verified certificates.",
    start_url: assetPath("/"),
    display: "standalone",
    background_color: "#f7f9f8",
    theme_color: "#00593f",
    lang: "en",
    dir: "auto",
    icons: [
      {
        src: assetPath("/icon.svg"),
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: assetPath("/icon-192.png"),
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: assetPath("/icon-512.png"),
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
