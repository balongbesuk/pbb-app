const fs = require('fs');
const { execSync } = require('child_process');
const path = require('path');

// Setup MANUAL (npm run setup) — tidak dijalankan otomatis saat npm install,
// agar instalasi tidak memutasi database tanpa disadari.
function main() {
  const rootDir = path.join(__dirname, '..');
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) {
    console.error('❌ File .env belum ada. Salin .env.example menjadi .env, isi ADMIN_PASSWORD (min. 12 karakter) dan NEXTAUTH_SECRET, lalu jalankan lagi: npm run setup');
    process.exit(1);
  }
  const env = fs.readFileSync(envPath, 'utf-8');
  const m = env.match(/^ADMIN_PASSWORD=["']?([^"\n\r']+)["']?/m);
  if (!m || m[1].length < 12 || m[1].startsWith('ganti-')) {
    console.error('❌ ADMIN_PASSWORD di .env wajib password kuat minimal 12 karakter (bukan placeholder).');
    process.exit(1);
  }
  console.log('🛠️  Menyiapkan database (Prisma)...');
  execSync('npx prisma generate', { stdio: 'inherit' });
  execSync('npx prisma db push', { stdio: 'inherit' });
  execSync('npx prisma db seed', { stdio: 'inherit' });
  console.log('\n✅ Database siap. Login admin memakai ADMIN_PASSWORD dari .env, lalu wajib ganti password.');
}
main();
