import type { MetadataRoute } from "next";

/** Membuat aplikasi bisa dipasang ke layar utama HP ("Tambahkan ke layar utama"). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "B-Splash",
    short_name: "B-Splash",
    description: "Jadwal, absensi, dan reschedule les renang B-Splash.",
    lang: "id",
    start_url: "/",
    display: "standalone",
    background_color: "#f6fafe",
    theme_color: "#1f4fbf",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
