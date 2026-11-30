import type { NextConfig } from "next";

// Gambar event disimpan di Supabase Storage. Hanya bucket itu yang boleh
// dilewatkan ke pengoptimal gambar Next.js.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: supabaseUrl
      ? [new URL("/storage/v1/object/public/event-images/**", supabaseUrl)]
      : [],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
