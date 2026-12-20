const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');

// Membaca .env secara manual jika ada
const envPath = path.join(__dirname, '..', '.env');
let databaseUrl = 'file:./dev.db';
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf-8');
  const match = envContent.match(/^DATABASE_URL=["']?([^"\n\r']+)["']?/m);
  if (match && match[1]) {
    databaseUrl = match[1];
  }
}

if (!process.env.ADMIN_PASSWORD && fs.existsSync(envPath)) {
  const m = fs.readFileSync(envPath, 'utf-8').match(/^ADMIN_PASSWORD=["']?([^"\n\r']+)["']?/m);
  if (m) process.env.ADMIN_PASSWORD = m[1];
}

const adapter = new PrismaBetterSqlite3({ url: databaseUrl });
const prisma = new PrismaClient({ adapter });

async function main() {
  const newPassword = process.env.ADMIN_PASSWORD;
  if (!newPassword || newPassword.length < 12 || newPassword.startsWith('ganti-')) { console.error('❌ Set ADMIN_PASSWORD (min. 12 karakter) di environment/.env dulu.'); process.exit(1); }
  const hash = await bcrypt.hash(newPassword, 10);
  
  // Cari user admin
  const user = await prisma.user.update({
    where: { username: 'admin' },
    data: {
      password: hash,
      mustChangePassword: true
    }
  });
  console.log('✅ Password admin direset ke ADMIN_PASSWORD dari .env; wajib ganti saat login.');
}

main()
  .catch((err) => {
    console.error('❌ Gagal mereset password:', err);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
