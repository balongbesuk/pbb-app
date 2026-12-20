import { defineConfig } from "prisma/config";
import "dotenv/config";

export default defineConfig({
  schema: "./prisma/schema.prisma",
  datasource: {
    // Fallback sama seperti runtime (src/lib/prisma.ts) agar
    // `prisma generate` di postinstall/CI tidak gagal tanpa .env.
    url: process.env.DATABASE_URL || "file:./prisma/dev.db",
  },
  migrations: {
    seed: 'ts-node --compiler-options {"module":"CommonJS"} prisma/seed.ts',
  },
});
