import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Шрифти для генерації PDF читаються динамічно через fs.readFileSync —
  // трасування файлів Vercel може не підхопити їх автоматично без явної вказівки.
  outputFileTracingIncludes: {
    '/api/telegram/webhook': ['./assets/fonts/**'],
  },
};

export default nextConfig;
