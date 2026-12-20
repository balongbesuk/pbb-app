/// <reference types="node" />
import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import bcrypt from "bcryptjs";


const databaseUrl = process.env.DATABASE_URL || "file:./dev.db";
const adapter = new PrismaBetterSqlite3({ url: databaseUrl });
const prisma = new PrismaClient({ adapter });

async function main() {
  const adminPass = process.env.ADMIN_PASSWORD;
  if (!adminPass || adminPass.length < 12 || adminPass.startsWith("ganti-")) {
    throw new Error("❌ ERROR: ADMIN_PASSWORD wajib diisi password kuat minimal 12 karakter (bukan placeholder). Seed dihentikan.");
  }

  const existing = await prisma.user.findUnique({ where: { username: "admin" } });
  if (existing) {
    // Jangan timpa password admin yang sudah ada (instalasi live aman saat seed diulang).
    console.log("Admin sudah ada, password tidak diubah.");
  } else {
    const hashedPassword = await bcrypt.hash(adminPass, 10);
    await prisma.user.create({
      data: {
        username: "admin",
        password: hashedPassword,
        name: "Super Admin",
        role: "ADMIN",
        mustChangePassword: true,
      },
    });
    console.log("Admin awal dibuat; wajib ganti password saat login pertama.");
  }

}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
