import type { NextConfig } from "next";

// Permitir que next/image sirva imágenes desde el bucket público de Supabase Storage.
const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : undefined;

const nextConfig: NextConfig = {
  images: {
    // Las fotos se sirven tal cual desde Supabase: ya se suben comprimidas en WebP
    // desde el panel, y la optimización de Vercel tiene un límite mensual en el
    // plan gratis (al agotarse responde 402 y las fotos no cargan).
    unoptimized: true,
    remotePatterns: supabaseHost
      ? [
          {
            protocol: "https",
            hostname: supabaseHost,
            pathname: "/storage/v1/object/public/**",
          },
        ]
      : [],
  },
};

export default nextConfig;
