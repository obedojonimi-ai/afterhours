import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: "Afterhours",
        short_name: "Afterhours",
        description: "Real conversations. No names attached.",
        start_url: "/",
        display: "standalone",
        background_color: "#faf7ff",
        theme_color: "#faf7ff",
        icons: [
            { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
            { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
            { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
    };
}