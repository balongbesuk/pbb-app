# PBB Mobile v10.6.1 — Panduan Build APK, OTA & Development
<img width="100%" alt="PBB Mobile Banner" src="https://github.com/user-attachments/assets/1cc7b3c6-030e-49c1-a388-33af515376bc" />


Dokumen ini berisi panduan teknis untuk melakukan build aplikasi **PBB Mobile** menjadi file APK (Android) menggunakan layanan **EAS Build (Expo Application Services)**.

---

## 🌟 Sorotan v10.6.x

- **Antrean Offline Petugas (v10.6.0)**: perubahan status pembayaran tersimpan di HP saat offline dan sinkron otomatis saat online; konflik dengan data server baru (mis. LUNAS Bapenda) tidak ditimpa diam-diam — petugas memutuskan kirim paksa/buang. Detail di bagian "Antrean Offline Petugas".
- **Pembaruan OTA (v10.6.0)**: perubahan tampilan/logika dikirim lewat EAS Update, tanpa build APK ulang. Detail di bagian "Pembaruan OTA".
- **Optimasi (v10.6.1, versionCode 107)**: gambar latar dashboard diperkecil (7,2 MB → 383 KB), dependensi mati dibuang (lock 1011 → 958 paket), generator DOCX + `expo-print` dimuat saat tombol ekspor ditekan, render daftar distabilkan, cek kesehatan server di-cache 30 detik. Target web Expo tidak lagi didukung — aplikasi petugas Android saja.
- **Deep-Linking Notifikasi**: mengetuk *push notification* langsung membuka detail Wajib Pajak terkait; notifikasi prioritas tinggi agar tetap berbunyi saat HP Doze.
- **Sinkronisasi Bapenda**: cek tagihan ke Bapenda langsung dari aplikasi; bila Bapenda menyatakan lunas, data desa otomatis LUNAS.
- **Filter Data WP**: saringan status "Belum Lunas" satu tombol dan pencarian cepat ribuan data.

> ⚠️ Sebelum build APK dari clone GitHub, pastikan `assets/village-bg.png` sudah versi kecil (~383 KB). Bila masih ~7,2 MB, ganti dulu dengan file hasil optimasi agar APK tidak membawa gambar besar.

---

## 📴 Antrean Offline Petugas

Perubahan status pembayaran (Tandai Lunas, batalkan, sengketa, tidak terbit) selalu disimpan dulu ke antrean di HP (`@offline_payment_queue_v1`, AsyncStorage), lalu dicoba sinkron saat itu juga. Saat offline perubahan tetap tersimpan dan tampil sebagai banner/badge "Menunggu sinkron"; sinkron berjalan otomatis saat aplikasi dibuka/kembali ke depan, daftar WP difokuskan/di-refresh, atau tombol sinkron ditekan. Tidak ada dependensi baru (tanpa NetInfo/background task): bila aplikasi tertutup total, antrean terkirim pada pembukaan berikutnya.

Keamanan sinkron di server (`POST /api/mobile/officer/taxpayers/status`):

- Setiap operasi membawa `clientOpId` unik — kirim ulang setelah respons hilang tidak menerapkan perubahan atau notifikasi dua kali.
- Operasi membawa basis keadaan data (`baseStatus`/`baseUpdatedAt`). Bila data server sudah berubah sejak petugas melihatnya (petugas lain, admin web, sinkron Bapenda) dan status tujuan belum tercapai, server menolak `409 SYNC_CONFLICT`; antrean tidak menimpa data baru dan petugas memutuskan **Kirim paksa** atau **Buang antrean** dari banner di detail WP.
- Antrean hanya terkirim ke server dan akun petugas yang membuatnya; sesi login berakhir tidak membuang antrean.

Batas: APK harus dibangun ulang (EAS/lokal) dan diuji di HP fisik sebelum fitur ini sampai ke petugas; server harus menjalankan migrasi/`db push` untuk tabel `MobileSyncOperation` terlebih dahulu atau bersamaan.

---

## 🔄 Pembaruan OTA (Tanpa Build APK Ulang)

Perubahan JavaScript/tampilan/logika bisa dikirim lewat internet (EAS Update), petugas tidak perlu instal APK baru. Konfigurasi sudah terpasang: `expo-updates`, `updates.url` + `runtimeVersion` (policy `appVersion`) di `app.json`, dan channel di `eas.json` (`production` untuk APK petugas, `preview` untuk uji coba). Aplikasi mengecek pembaruan saat dibuka/kembali ke depan (`src/utils/useOtaUpdates.ts`), mengunduhnya, lalu menawarkan restart; antrean offline tetap tersimpan. Tanpa internet, aplikasi tetap jalan versi lama.

### Syarat awal (sekali saja)

APK yang terpasang di HP petugas harus sudah dibangun **dengan** konfigurasi ini dan channel `production`. APK lama sebelum OTA tidak bisa menerima update — build + instal APK terbaru sekali (v10.6.1, `versionCode` 107, profil `production`; sekalian membawa antrean offline + optimasi dependensi native), setelah itu perubahan JS cukup lewat OTA.

### Cara kirim update

```bash
cd pbb-mobile
eas login            # sekali saja per mesin
npm run update:production -- --message "perbaiki label tombol lunas"
# atau uji dulu ke channel preview: npm run update:preview -- --message "..."
```

Petugas membuka aplikasi (perlu internet), pembaruan terunduh otomatis, lalu muncul tawaran restart. Update hanya sampai ke APK dengan `runtimeVersion` yang sama — karena policy `appVersion`, artinya versi di `app.json` harus sama dengan APK terpasang.

### Aturan versi

- **Jangan naikkan `version` di `app.json` untuk perubahan JS/OTA** — APK terpasang tidak akan menerima update-nya.
- Naikkan `version` + `android.versionCode` hanya saat memang build APK baru (native berubah), lalu update OTA berikutnya mengikuti versi baru itu.

### Kapan wajib build APK ulang

- Tambah/hapus/upgrade library native atau plugin Expo (mis. kamera, notifikasi, `expo-*` baru), atau upgrade Expo SDK/React Native.
- Ubah konfigurasi native di `app.json`/`eas.json`: ikon, splash, package name, permission, `googleServicesFile`, channel.
- Naikkan `version`/`versionCode` untuk rilis native baru.

Di luar itu (layar, teks, logika, perbaikan bug JS, antrean offline) cukup OTA.

---

## 🛠️ Prasyarat

Sebelum memulai proses build, pastikan lingkungan pengembangan Anda telah siap:

1. **EAS CLI**: Instal tool baris perintah Expo secara global.
   ```bash
   npm install -g eas-cli
   ```
2. **Akun Expo**: Pastikan Anda memiliki akun di [expo.dev](https://expo.dev/) dan telah ditambahkan ke proyek `pbb-mobile`.
3. **Project ID**: Pastikan `app.json` sudah memiliki `projectId` yang valid (sudah terkonfigurasi dalam repository ini).

---

## 🚀 Langkah-langkah Build

### 1. Login ke Expo
Masuk ke akun Expo Anda melalui terminal:
```bash
eas login
```

### 2. Inisialisasi (Hanya Jika Diperlukan)
Jika ini adalah pertama kalinya Anda melakukan build pada mesin baru atau setelah perubahan besar pada konfigurasi:
```bash
eas build:configure
```

### 3. Build APK Production (Rekomendasi)
Gunakan profil `production` untuk menghasilkan file APK yang sudah dioptimasi untuk penggunaan akhir. File ini dapat diinstal langsung di HP.
```bash
eas build -p android --profile production
```

### 4. Build AAB (Untuk Play Store)
Gunakan profil `store` jika Anda ingin mengunggah aplikasi ke Google Play Store (menghasilkan file .aab).
```bash
eas build -p android --profile store
```

---

## 🏗️ Menangani Hasil Build

Setelah menjalankan perintah di atas, ikuti instruksi di terminal:

1. **Upload**: EAS akan menanyakan apakah ingin mengunggah project ke server Expo. Tekan **Enter/Yes**.
2. **Monitoring**: Terminal akan memberikan link URL dari **expo.dev**. Klik link tersebut untuk memantau progres build secara real-time.
3. **Download**: Setelah status build menjadi `Finished`, Anda dapat mengunduh file APK/AAB langsung dari halaman monitoring tersebut atau membagikan QR Code-nya.

---

## 🔧 Troubleshooting & Tips

### Build Secara Lokal
Jika Anda ingin melakukan build menggunakan resource komputer sendiri (membutuhkan Android SDK & Java terinstal), gunakan flag `--local`:
```bash
eas build -p android --profile preview --local
```

### Masalah Credentials
Jika terjadi masalah terkait sertifikat digital (keystore) Android, gunakan perintah berikut untuk manajemen kredensial:
```bash
eas credentials
```

### Jalankan di Emulator (Development)
Untuk menjalankan aplikasi dalam mode pengembangan:
```bash
npx expo start
```
Kemudian tekan `a` untuk membuka di emulator Android. Target web tidak didukung (dependensi web sudah dibuang pada optimasi v10.6.1).

Cek tipe sebelum kirim OTA/build:

```bash
npm run typecheck
```

---

*Terakhir diperbarui: Desember 2026*
*Dibuat untuk ekosistem PBB App v10.6.2 & PBB Mobile v10.6.1 (versionCode 107)*
