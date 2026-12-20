import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Life OS",
    short_name: "Life OS",
    start_url: "/",
    display: "standalone",
    background_color: "#0A0A0A",
    theme_color: "#042F1E",
    icons: [{ src: "/life.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
