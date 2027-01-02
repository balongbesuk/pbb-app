# Changelog

## v10.6.24 - 2027-01-02: Dependensi rawan dibereskan sampai audit 0 (root + mobile)

- **Audit dependensi bersih**: `npm audit` root dan `pbb-mobile` sama-sama **0 kerentanan** (sebelumnya root 16, mobile 20). Paket yang dinaikkan antara lain es-toolkit 1.48.1→1.54.0, js-yaml 4.3.2→4.4.1 (root) / 4.3.3 (mobile), minimatch 11.0.10/11.0.19→11.0.33, @isaacs/nonrecursive-glob-match 1.1.9→1.1.15, glob 14.0.6→15.0.21, ws 8.23.0→8.23.4 (mobile ws 7.5.14→7.5.16), mysql2 3.24.6→3.27.0, node-forge 1.4.4→1.7.0, tar 8.0.2→8.2.5, postcss-selector-parser 6.1.5→6.1.6, dan ua-parser-js 0.7.41→0.7.42. Lompatan major yang tidak terkait keamanan (better-sqlite3, html-to-image, readable-stream) tidak diambil.
- **Cheerio diganti htmlparser2**: rantai parser cheerio (domutils/parse5 lama) rawan dan cheerio belum merilis versi dengan rantai baru, jadi pembacaan halaman Bapenda kini memakai htmlparser2 12 + domhandler 6 langsung dengan perilaku sama (test parser Bapenda 11/11, seluruh test 136/136, typecheck dan build lolos).
- Data pajak, tahun pajak aktif (2027), dan toggle Auto-Sync Bapenda (mati) tidak diubah. Endpoint petugas/APK tidak berubah; perubahan mobile hanya dependensi perkakas dan ua-parser-js, berlaku pada OTA/build APK berikutnya oleh pemilik, tidak perlu build APK sekarang.

## v10.6.23 - 2027-01-02: Pencarian WP di Peta WP + pin Detail ke lokasi bidang

- **Kotak pencarian di Peta Wilayah** (petugas login, tetap tampil saat fullscreen): cari nama, NOP dengan/tanpa titik-strip, alamat, atau penarik, mengikuti tahun pajak aktif/terpilih. Hasil ringkas berisi nama, NOP, alamat/RT-RW, status, nominal, dan penarik; yang belum punya bidang diberi tanda **Belum terpetakan**. Klik hasil terpetakan: layer WP dibuka, peta terbang ke bidangnya, bidang disorot, dan popup WP terbuka. NOP yang tercatat di lebih dari satu bidang disorot semuanya.
- **Ikon pin Detail Objek Pajak menjadi tombol "Lihat di Peta"**: membuka Peta Wilayah langsung ke NOP dan tahun data itu, menyorot bidang dan membuka popup-nya. Bila bidang belum terpetakan tampil pesan jelas "Bidang WP ini belum terpetakan" beserta data WP-nya, bukan peta kosong.
- Pencarian memakai endpoint web petugas baru `/api/peta/wp-search` (ADMIN/PENARIK saja); endpoint petugas/APK yang sudah ada tidak berubah, tidak perlu build/OTA APK. Data pajak, tahun pajak aktif (2027), dan toggle Auto-Sync Bapenda (mati) tidak diubah.

## v10.6.22 - 2027-01-01: Dialog aplikasi menggantikan popup bawaan browser

- Semua `confirm()`/`alert()` bawaan browser diganti dialog aplikasi: konfirmasi Ganti Pemilik/NOP, Pecah Bidang, Hapus Batas Peta, hapus aturan otomasi wilayah, dan Restore Database, plus pemberitahuan berhasil/gagal edit, hapus, ganti pemilik, dan pecah bidang.
- Dialog mengikuti tema aplikasi, tombol Batal/Ya jelas, dan tetap tampil saat peta fullscreen.
- Data pajak, tahun pajak aktif (2027), dan toggle Auto-Sync Bapenda (mati) tidak diubah. Endpoint petugas/APK tidak berubah, tidak perlu build/OTA APK.

## v10.6.21 - 2027-01-01: Popup bidang WP dikembalikan seperti sebelum v10.6.20

- **Tampilan popup bidang WP kembali seperti semula**: tombol aksi bertumpuk lebar penuh (Detail Data Pajak, Edit Batas Peta, Ganti Pemilik / NOP, Pecah Bidang, Hapus Batas Peta), bukan dua kolom ringkas v10.6.20.
- **Perbaikan ganti pemilik tetap dipertahankan**: NOP lama ganda tidak ditolak, yang diganti hanya bidang yang diklik.
- Data pajak, tahun pajak aktif (2027), dan toggle Auto-Sync Bapenda (mati) tidak diubah. Endpoint petugas/APK tidak berubah, tidak perlu build/OTA APK.

## v10.6.20 - 2027-01-01: Ganti pemilik bidang yang diklik + popup bidang ringkas

- **Ganti Pemilik / NOP tidak lagi ditolak karena NOP lama ganda**: bila NOP lama tercatat di lebih dari satu bidang, yang diganti hanya bidang yang diklik (dikenali server dari geometri persis polygon yang diklik), bidang kembar lain tetap NOP lama. Bila bidang sudah berubah di server sejak peta dimuat, simpan ditolak dan diminta muat ulang agar tidak salah bidang. NOP baru yang sudah terpetakan di bidang lain tetap ditolak.
- **Popup bidang WP lebih ringkas**: lebar mengikuti layar HP, info NOP/Blok/Status padat, tombol aksi dua kolom dengan target sentuh lebih besar (Detail Data Pajak dan Hapus Batas lebar penuh), panel Ganti Pemilik menyesuaikan lebar HP.
- Data pajak, tahun pajak aktif (2027), dan toggle Auto-Sync Bapenda (mati) tidak diubah. Endpoint petugas/APK tidak berubah, tidak perlu build/OTA APK.

## v10.6.19 - 2027-01-01: Pecah bidang WP + GIS langsung tampil + optimasi muat/render

- **Pecah bidang WP**: klik bidang di Peta Wilayah kini ada tombol **Pecah Bidang**. Pilih NOP bidang kedua dari data pajak tahun terpilih yang belum terpetakan, gambar garis potong mulai dari luar bidang melintasi bidang sampai luar lagi (boleh berbelok), simpan — satu polygon jadi dua bidang NOP berbeda, bidang pertama tetap NOP asal, garis potong jadi batas bersama.
- **Validasi aman di server**: hanya admin, NOP bidang kedua wajib ada di data pajak tahun itu (nama dari database) dan belum terpetakan; garis wajib memotong batas tepat dua kali dan mulai/berakhir di luar bidang; hasil serpihan terlalu kecil ditolak; bidang berlubang/MultiPolygon dan NOP asal ganda ditolak agar tidak salah pecah.
- **Langsung tampil tanpa refresh manual**: sesudah edit batas, tambah bidang (digitasi), ganti pemilik, pecah bidang, dan hapus bidang, layer WP dimuat ulang otomatis dari server (sebelumnya edit/tambah hanya mengosongkan data tanpa pemicu muat ulang).
- **Optimasi GIS WP**: file bidang di-parse sekali dan di-cache di memori server (divalidasi mtime+ukuran, edit tetap langsung terbaca); `/api/peta/wp` memakai ETag + revalidasi sehingga muat ulang tanpa perubahan cukup dibalas 304 tanpa mengirim ulang ribuan polygon; polygon dirender dengan canvas renderer Leaflet; label popup/tooltip bidang dibangun saat dibuka, bukan untuk ribuan bidang sekaligus; layer WP tidak lagi di-render ulang hanya karena statistik wilayah berubah.
- Data pajak, tahun pajak aktif (2027), dan toggle Auto-Sync Bapenda (mati) tidak diubah. Endpoint petugas/APK tetap sama (isi `/api/peta/wp` tidak berubah), tidak perlu build/OTA APK.

## v10.6.18 - 2027-01-01: Ganti pemilik/NOP bidang GIS WP tanpa hapus polygon

- Klik bidang WP di Peta Wilayah kini ada tombol **Ganti Pemilik / NOP**: pilih pemilik baru dari daftar NOP data pajak tahun terpilih yang belum terpetakan, konfirmasi, selesai — gambar batas bidang tidak berubah, tidak perlu hapus dan digitasi ulang.
- Server memvalidasi: hanya admin, NOP baru wajib ada di data pajak tahun itu (nama diambil dari database, bukan dari klien), NOP baru ditolak bila sudah terpetakan di bidang lain, dan ditolak bila NOP lama tercatat ganda agar tidak salah bidang.
- Layer bidang WP kini benar-benar memuat ulang sesudah simpan/hapus/ganti pemilik.

## v10.6.17 - 2027-01-01: Turnstile cukup sekali cek per kunjungan (server)

- **Sekali per kunjungan**: menggantikan sesi 30 menit v10.6.16. Satu verifikasi Turnstile berhasil menerbitkan cookie sesi browser bertanda tangan HMAC (`httpOnly`, `SameSite=Lax`, tanpa `Max-Age`), jadi selama kunjungan yang sama pencarian berikutnya, muat halaman, dan pindah menu tidak memuat widget lagi berapa pun lamanya. Cookie hilang saat browser ditutup, kunjungan baru verifikasi sekali lagi.
- **Pengaman server**: nilai cookie tetap kedaluwarsa di server sesudah 12 jam, untuk berjaga bila browser memulihkan sesi lama berhari-hari; kunjungan normal tidak menyentuh batas itu. Rate limit pencarian (15/menit per IP) tetap berlaku.
- Data pajak, tahun pajak aktif (2027), dan toggle Auto-Sync Bapenda (mati) tidak diubah. Endpoint petugas/APK tidak berubah, tidak perlu build/OTA APK.

## v10.6.16 - 2027-01-01: Turnstile cukup sekali cek per 30 menit (server)

- **Penyebab loading berulang**: token Turnstile hanya sekali pakai dan widget di-reset sesudah setiap pencarian, jadi pindah menu/pencarian berikutnya selalu memuat ulang verifikasi.
- **Sesi terverifikasi 30 menit**: satu verifikasi Turnstile berhasil kini diterbitkan cookie sesi bertanda tangan HMAC (`httpOnly`, `SameSite=Lax`) oleh server. Selama 30 menit pencarian, muat halaman berikutnya, dan pindah menu tidak memuat widget lagi; sesudah kedaluwarsa verifikasi diminta sekali lagi. Rate limit pencarian (15/menit per IP) tetap berlaku.
- Data pajak, tahun pajak aktif (2027), dan toggle Auto-Sync Bapenda (mati) tidak diubah. Endpoint petugas/APK tidak berubah, tidak perlu build/OTA APK.

## v10.6.15 - 2027-01-01: Pemilih tahun GIS di tengah + fullscreen, capaian RW bertahun (server)

- **Pemilih tahun peta GIS di tengah**: pemilih Tahun Pajak peta publik (dan Tahun Data peta admin) kini di tengah atas peta, bukan kiri atas.
- **Tetap tampil saat fullscreen**: pemilih tahun dirender di dalam wadah fullscreen peta (`overlay` RegionMap); sebelumnya pemilih ada di luar wadah yang diperbesar tombol fullscreen, jadi hilang saat fullscreen.
- **Capaian Realisasi per RW bertahun**: judul grafik dashboard kini menampilkan tahun datanya (mis. "Capaian Realisasi per RW 2027") dan nama file unduhan grafik memakai tahun itu. Datanya sudah mengikuti tahun pajak aktif/terpilih sejak v10.6.14 (target 2027, terbayar masih kosong karena belum ada pembayaran 2027) — label tahun ditambahkan agar tidak terbaca sebagai data tahun lama.
- Data pajak 2026/2027, status lunas, penarik, tahun pajak aktif (2027), dan toggle Auto-Sync Bapenda (mati) tidak diubah. Endpoint petugas/APK tidak berubah, tidak perlu build/OTA APK.

## v10.6.14 - 2027-01-01: Semua sistem mengikuti tahun pajak aktif + peta GIS bertahun (server)

- **Audit tahun**: tidak ada tahun hardcoded, tetapi banyak bawaan memakai tahun kalender — saat kalender 2027 dan tahun pajak aktif masih 2026, dashboard/data pajak/laporan/laporan GIS/endpoint APK bisa menampilkan tahun berbeda dari halaman publik.
- **Satu patokan `tahunPajak` aktif**: bawaan dashboard, data pajak, laporan, laporan GIS, pengguna, ekspor/cetak laporan, backup penugasan, statistik wilayah/peta, dan endpoint petugas/APK (dashboard + daftar WP) serta cek publik kini mengikuti tahun pajak aktif bila parameter tahun tidak diberikan. Parameter tahun eksplisit tetap dihormati untuk melihat tahun lain.
- **Tampilan klien**: filter tahun dashboard/data pajak, reset laporan GIS, target impor, dan tambah data manual bawaannya tahun aktif.
- **Peta GIS publik**: pemilih Tahun Pajak (bawaan tahun aktif, ditandai "(aktif)", pilihan dari tahun yang datanya ada mis. 2026/2027), legenda "Status Bayar {tahun}", dan popup wilayah menampilkan tahunnya. Ganti tahun memuat ulang statistik semua layer.
- **Arsip**: unggah/scan arsip tanpa tahun mengikuti tahun aktif.
- Data pajak 2026/2027, status lunas, penarik, tahun pajak aktif, dan toggle Auto-Sync Bapenda (mati) tidak diubah. Bentuk respons endpoint APK tidak berubah, tidak perlu build/OTA APK; petugas yang tidak mengirim tahun kini menerima data tahun aktif.

## v10.6.13 - 2027-01-01: Backup/restore penugasan mengikuti tahun pajak aktif (server)

- **Jebakan tahun lama ditutup**: tombol Backup/Restore Penugasan sebelumnya mengunci tahun 2026, sehingga sesudah tahun pajak aktif diganti (mis. 2027) backup tetap menarik penugasan 2026 dan restore bisa menimpa alokasi penarik tahun lama.
- **Mengikuti tahun aktif**: backup/restore penugasan kini memakai `tahunPajak` aktif dari konfigurasi desa, dan tahunnya tampil di tombol serta dialog konfirmasi restore.
- **Bawaan tahun tidak lagi 2026**: konfigurasi baru/reset, form tahun aktif, arsip, dan peta wilayah memakai tahun berjalan sebagai bawaan. Tahun pajak aktif yang sudah tersimpan tidak diubah.
- Data pajak 2026/2027, status lunas, penarik, tahun pajak aktif, dan toggle Auto-Sync Bapenda (mati) tidak diubah. Endpoint petugas/APK tidak berubah, tidak perlu build/OTA APK.

## v10.6.12 - 2027-01-01: Backup utuh streaming, tidak lagi timeout 524/502 (server)

- **Penyebab**: backup utuh (`/api/backup`) dibangun seluruhnya di RAM (AdmZip in-memory, termasuk arsip digital SPPT) sehingga di VPS 1,9 GB prosesnya memblokir aplikasi dan Cloudflare membalas 524/502 saat persiapan impor 2027.
- **Perbaikan**: ZIP backup kini ditulis streaming bertahap ke disk (folder `backups/` server, dibersihkan bila lebih dari 7 hari) lalu diunduh streaming; isi dan format sama persis (ZIP v2, manifest + checksum sha256, restore lama tetap bisa membaca). Backup pengaman sebelum restore ikut memakai jalur streaming.
- **Anti-dobel**: backup kedua saat satu backup masih berjalan ditolak 409, tidak lagi dua proses berebut RAM.
- Data pajak 2026/2027, status lunas, penarik, tahun pajak, dan toggle Auto-Sync Bapenda (mati) tidak diubah. Endpoint petugas/APK tidak berubah, tidak perlu build/OTA APK.

## v10.6.11 - 2027-01-01: Auto-Sync Bapenda mati sebagai bawaan (server)

- **Toggle admin tetap penentu**: Pengaturan > Integrasi Bapenda > Auto-Sync Bapenda (Real-Time). Saat mati, endpoint sinkron menolak sebelum menghubungi web Bapenda, jadi tidak ada auto-lunas dari Bapenda; pelunasan dicatat manual/petugas (mis. dilunasi BUMDes).
- **Bawaan mati**: konfigurasi baru/reset tidak lagi menyalakan Auto-Sync Bapenda sendiri (`enableBapendaSync` bawaan false, sama seperti skema database).
- **Health APK tidak ping Bapenda saat mati**: `/api/mobile/health` sebelumnya tetap menghubungi bapenda.jombangkab.go.id walau toggle mati; sekarang hanya bila Auto-Sync aktif. Bentuk respons tidak berubah (`status.bapenda` false saat mati), APK lama kompatibel, tidak perlu build/OTA APK.
- Data pajak, status lunas, penarik, dan tahun pajak tidak diubah.

## v10.6.10 - 2026-12-27: Laporan selisih ketetapan Bapenda (server)

- **Temuan tercatat terstruktur**: setiap sinkron Bapenda (lunas/belum lunas/sebagian) yang menemukan ketetapan Bapenda berbeda dari ketetapan lokal mencatat audit `BAPENDA_KETETAPAN_SELISIH` (NOP, tahun, nama WP, kedua nominal, selisih) + notifikasi admin. Selisih persis sama tidak dicatat ulang — termasuk yang sudah diabaikan — agar tidak spam; nominal berubah menjadi temuan baru. Ketetapan lokal tetap TIDAK diubah otomatis.
- **Halaman admin Selisih Ketetapan** (`/selisih-ketetapan`, menu sidebar khusus ADMIN): daftar NOP menunggu keputusan, terbaru per NOP+tahun, dengan ketetapan lokal vs Bapenda, selisih, status, dan tanggal ditemukan.
- **Tombol Samakan ke Bapenda / Abaikan**: samakan mengubah ketetapan lokal (+ sisa tagihan mengikuti konvensi LUNAS = 0) hanya bila data lokal tunggal dan belum berubah sejak temuan dicatat — data ganda per NOP+tahun atau temuan basi ditolak dengan alasan jelas, periksa manual. Abaikan menutup temuan tanpa mengubah data. Keputusan dicatat audit `BAPENDA_SELISIH_RESOLUSI` atas nama admin.
- Tanpa skema/tabel baru (memakai audit log); bentuk respons endpoint sinkron dan endpoint petugas/APK tidak berubah; PIN turunan NOP, pencarian via nama, tagihan 0 = lunas, dan tukar pajak antar penarik tetap.

## v10.6.9 - 2026-12-27: Kesehatan sinkron Bapenda + tanda beda nama/alamat (server)

- **Catatan hasil tiap run sinkron**: setiap sinkron Bapenda dicatat di audit log (`BAPENDA_SYNC_RUN`: lunas/belum lunas/sebagian/tidak ditemukan/gagal koneksi/gagal HTTP/layout berubah/diblokir breaker) tanpa skema baru.
- **Circuit breaker**: 5 kegagalan beruntun (koneksi/HTTP/NOP kepala halaman tidak cocok) menghentikan sinkron sementara 10 menit dengan respons 503 dan pesan coba lagi, agar tidak menghajar server Bapenda yang down/layoutnya berubah. Lewat cooldown satu percobaan dibiarkan lewat; berhasil menutup breaker, gagal membuka cooldown baru. Run yang diblokir tidak memperpanjang cooldown.
- **Peringatan admin**: saat kegagalan beruntun tepat mencapai ambang, admin diberi notifikasi sekali per rentetan (bukan per kegagalan).
- **Tanda beda nama/alamat**: nama dan alamat subjek/objek di kepala halaman Bapenda dibandingkan dengan data lokal (ambang longgar, beda gelar/ejaan tidak jadi alarm). Beda jauh dicatat di audit (`BAPENDA_IDENTITY_MISMATCH`, maks sekali per NOP per hari) + notifikasi admin sebagai indikasi mutasi/balik nama belum tercatat — data lokal TIDAK diubah otomatis.
- Bentuk respons sukses endpoint dan endpoint petugas/APK tidak berubah (hanya status 503 baru saat breaker terbuka); PIN turunan NOP, pencarian via nama, tagihan 0 = lunas, dan tukar pajak antar penarik tetap.

## v10.6.8 - 2026-12-27: Pengaman sinkron Bapenda (server)

- **Verifikasi NOP kepala halaman**: sinkron hanya melunaskan bila NOP utuh di kepala halaman Bapenda cocok dengan NOP yang dicek. Baris tahun ada tetapi NOP tidak cocok (halaman orang lain/layout berubah) -> sinkron dibatalkan dengan pesan jelas, tidak ada data berubah.
- **Tagihan 0 harus eksplisit**: aturan tetap tagihan total 0 = lunas, tetapi sel kosong/"-"/teks tak terbaca tidak lagi terbaca 0. Tanggal pembayaran divalidasi sebagai tanggal kalender sah (00-00-0000 ditolak); pembayaran sebagian bertanggal dengan sisa tagihan > 0 tetap BELUM lunas dan pesannya menyebut sisa tagihan.
- **Bayar total termasuk denda dicatat**: `pembayaran` diisi dari kolom bayar total Bapenda (termasuk denda) bila terbaca, bukan lagi selalu sebesar ketetapan lokal; rincian denda masuk audit log. Ketetapan Bapenda dicocokkan dengan ketetapan lokal — selisih dicatat di audit untuk diperiksa admin, ketetapan lokal tidak ditimpa diam-diam.
- Parser dipisah ke `src/lib/bapenda-parse.ts` + 11 tes (`bapenda-parse.test.ts`). Bentuk respons endpoint dan endpoint petugas/APK tidak berubah; PIN turunan NOP, pencarian via nama, dan tukar pajak antar penarik tetap seperti keputusan sebelumnya.

## v10.6.7 - 2026-12-21: Android sinkron otomatis + disiplin OTA + UI lapangan (JS/OTA)

- **Sinkron otomatis**: selama ada antrean pending dan aplikasi di depan, kiriman dicoba berkala (15 detik naik sampai 2 menit) — sinyal kembali, antrean terkirim sendiri tanpa tombol/buka ulang. Sengaja JS murni tanpa NetInfo (library native) agar tetap bisa OTA; NetInfo asli menunggu build native berikutnya bila diinginkan.
- **Indikator antrean selalu terlihat** di dashboard petugas: jumlah belum terkirim / perlu keputusan + tombol "Kirim sekarang". Konflik dijelaskan bahasa petugas ("kemungkinan sudah dibayar lewat Bapenda...") dengan tombol **Terima data server** / **Tetap pakai perubahan saya**.
- **Disiplin OTA**: versi + kanal update tampil di dashboard petugas untuk laporan masalah; `version` app.json TIDAK naik (tetap 10.6.2/versionCode 108) karena perubahan JS saja — kirim lewat OTA, uji preview dulu baru production.
- **UI lapangan**: teks minimum 12px (label/badge tema dan semua layar, sebelumnya 9-11px), target sentuh tombol minimum 44px + hitSlop, dashboard menampilkan data terakhir tersimpan seketika lalu memperbarui di latar.
- Server tidak berubah, APK lama kompatibel. Uji HP: mode pesawat tandai lunas -> online tanpa menekan apa pun antrean terkirim; indikator dashboard hilang; konflik Bapenda terbaca jelas.

## v10.6.6 - 2026-12-21: Data wilayah offline + token SecureStore (pbb-mobile v10.6.2)

- **Data wilayah offline**: daftar WP petugas diunduh utuh ke HP (tombol "Unduh data wilayah", otomatis saat daftar dibuka/di-refresh; endpoint lama yang sama, PENARIK tetap dibatasi wilayahnya di server). Setelah itu daftar, pencarian nama/NOP/dusun, filter belum lunas, detail, dan tandai lunas jalan tanpa sinyal — perubahan masuk antrean offline yang sudah ada. Header daftar menampilkan stempel "Data wilayah per HH.MM • N WP tersimpan di HP" (peringatan bila lebih dari 24 jam) agar petugas tidak menagih dari data basi. Cache hanya berlaku untuk server+petugas+tahun yang sama, diperbarui per WP setelah tandai lunas/sinkron, dan **dihapus saat logout maupun login petugas lain**.
- **Token di SecureStore**: token petugas pindah dari AsyncStorage biasa ke `expo-secure-store` (Keystore terenkripsi); token lama dari APK sebelumnya dipindah sekali lalu salinan lamanya dihapus, logout menghapus token dari SecureStore. Semua pemakai token (header API, peta GIS) lewat satu modul `auth-token.ts`.
- Perubahan native (`expo-secure-store` + plugin): wajib build APK sekali (pbb-mobile v10.6.2, versionCode 108), setelah itu update JS kembali lewat OTA. Server tidak berubah, APK lama tetap kompatibel. Uji HP wajib: unduh wilayah -> mode pesawat -> cari + tandai lunas -> online terkirim; logout -> cache hilang; login ulang tetap masuk.

## v10.6.5 - 2026-12-21: Perbaiki Turnstile cek status tidak tampil

- Penyebab: sitekey dibaca client dari `NEXT_PUBLIC_TURNSTILE_SITE_KEY` yang dibekukan saat build. Artefak hasil build di luar server (copy `.next`/standalone) bisa tidak membawanya, sementara `TURNSTILE_SECRET_KEY` di server tetap menuntut token — widget tidak tampil dan pencarian warga selalu ditolak "Verifikasi Turnstile diperlukan".
- Sitekey kini dibaca server saat runtime (`TURNSTILE_SITE_KEY`, cadangan `NEXT_PUBLIC_TURNSTILE_SITE_KEY`) dan diteruskan ke provider; widget selalu tampil (`appearance: always`, sebelumnya interaction-only/gaib), gagal muat/timeout 20 detik menampilkan tombol coba lagi.
- Pencarian tanpa token kini memberi pesan jelas di halaman (bukan penolakan server), dan pencarian otomatis dari tautan `?q=` menunggu token dulu. Warga tetap bisa cek NOP setelah verifikasi tampil.

## v10.6.4 - 2026-12-21: Paket jadi standalone + workflow rilis

- `better-sqlite3` disamakan ke `^12.11.1` (tuntutan `@prisma/adapter-better-sqlite3` `^12.6.0`): satu salinan ter-hoist, salinan bersarang hilang, binding native ikut ter-trace ke paket standalone. Sebelumnya app di v13 membuat adapter memasang salinan bersarang yang binding-nya bisa hilang dan `/api/health` 500 di folder bersih.
- `next.config.ts`: `output: "standalone"` + `outputFileTracingIncludes` binding better-sqlite3, agar hasil build mandiri bisa diinstall/update tanpa `npm ci`/build di server tujuan (cukup Node.js).
- Workflow `.github/workflows/release.yml`: tag `v*` (atau manual) -> build di GitHub -> rakit `pbb-standalone-v<versi>.tar.gz` -> **smoke test wajib** ekstrak bersih, `node server.js`, curl portal `/` dan `/api/health` harus 200 -> baru dilampirkan ke Release.
- Update berikutnya: ekstrak paket baru di folder sebelah, data/pengaturan tetap, arahkan proses ke `server.js` baru; rollback tinggal arahkan balik. Deploy live belum berubah.

## v10.6.3 - 2026-12-20: Bersihkan advisory keamanan perkakas pbb-mobile

- Seluruh advisory OSV di lockfile `pbb-mobile` dibersihkan (40 temuan di 15 paket perkakas Expo/EAS -> 0): override `tar` 8.0.2, `ws` 7.5.14/8.23.0, `semver` 6.3.2/7.8.6, `diff` 8.0.3 (khusus eas-cli), `ts-deepmerge` 8.0.0, `glob` 14.0.6, `minimatch` 11.0.10, `node-forge` 1.4.4. Tanpa upgrade SDK Expo.
- Ini perkakas build/dev saja, tidak mengubah kode aplikasi petugas maupun server; tidak perlu build APK ulang dan tidak perlu deploy. Terverifikasi typecheck, `eas --version`, dan export bundle Android (4,1 MB).
## v10.6.2 - 2026-12-20: Optimasi aplikasi petugas (pbb-mobile v10.6.1)

- Gambar latar `village-bg.png` diperkecil 3168x1344/7,2 MB -> 1280x543/383 KB (tampilan sama di layar HP), mengurangi ukuran APK dan memori saat membuka dashboard/onboarding.
- Dependensi mati/tooling dibuang dari `pbb-mobile` (`@expo/ngrok`, `jimp-compact`, `resolve-workspace-root`, `tr46`, `xcode`, `react-dom`, `react-native-web`, `@expo/metro-runtime`); `tailwindcss` pindah ke devDependencies. Paket lock 1011 -> 958 entri, install/build lebih cepat.
- Dependensi yang benar-benar diimpor kini tercatat langsung: `@expo/vector-icons` (sebelumnya numpang transitif) dan `expo-print` (sebelumnya tidak ada di lockfile sama sekali).
- Generator DOCX mutasi dan `expo-print` dimuat saat tombol ekspor ditekan, bukan saat aplikasi dibuka.
- Render daftar wajib pajak/riwayat/notifikasi distabilkan (`useCallback` + `extraData` antrean offline + `windowSize`/`maxToRenderPerBatch`), cek kesehatan server di-cache 30 detik antar-layar.
- Catatan: perubahan dependensi native, jadi perlu build APK sekali (v10.6.1, versionCode 107); setelah itu update JS kembali lewat OTA. Target web Expo tidak lagi didukung (dependensi web dibuang), aplikasi petugas Android saja.

## v10.6.1 - 2026-12-20: Pembaruan OTA aplikasi petugas (Expo Updates)

- Aplikasi petugas (`pbb-mobile` v10.6.0, `versionCode` 106) kini mengecek pembaruan OTA saat dibuka/kembali ke depan, mengunduhnya, dan menawarkan restart (`src/utils/useOtaUpdates.ts`); antrean offline tetap tersimpan, tanpa internet aplikasi tetap jalan versi lama. Konfigurasi `expo-updates` + `runtimeVersion` policy `appVersion` + channel `production`/`preview` ditegaskan di `app.json`/`eas.json`, script `update:production`/`update:preview` ditambah.
- Perubahan JS/tampilan/logika berikutnya cukup dikirim `eas update --channel production`, tanpa build APK ulang. Wajib build ulang hanya untuk perubahan native (library/plugin, konfigurasi `app.json`, upgrade SDK) atau naik versi native — panduan lengkap di `pbb-mobile/README.md` bagian "Pembaruan OTA". Jangan naikkan `version` di `app.json` untuk update JS.
- Syarat awal: APK petugas harus dibangun + diinstal sekali dari v10.6.0 profil `production` agar OTA berikutnya sampai. Web/server tidak berubah, tidak perlu deploy ulang.

## v10.6.0 - 2026-12-20: Backup/restore utuh + ledger pembayaran, antrean offline petugas, optimasi lanjutan

### Backup, restore, dan catatan pembayaran

- **Backup Utuh** (Pengaturan > Backup & Restore, khusus ADMIN): database (snapshot SQLite konsisten), `public/uploads`, arsip digital, peta, manifest checksum SHA-256, dan `env.template` tanpa rahasia — `.env` asli tidak pernah ikut backup.
- Restore (web maupun CLI `scripts/restore-database-from-backup.mjs`) memvalidasi checksum + database di staging, membuat backup pengaman `backups/pre-restore-*.zip`, mengganti tiap bagian secara utuh (swap + rollback otomatis bila gagal di tengah), dan tetap menerima backup format lama. Restore backup lama otomatis dibuatkan tabel `PaymentLedger` dan `MobileSyncOperation` bila belum ada.
- **Ledger pembayaran** (tabel `PaymentLedger`): satu baris per perubahan status/nominal bayar — manual web, massal, petugas Android (termasuk sinkron antrean offline), sinkron Bapenda, impor Excel/DHKP, tambah/edit manual — ditulis dalam transaksi yang sama dengan perubahan datanya. Riwayat pembayaran tampil di detail WP.

### Antrean offline petugas Android

- Aplikasi petugas (Expo) menyimpan perubahan status pembayaran ke antrean di HP (AsyncStorage) saat offline dan menyinkronkannya otomatis saat aplikasi dibuka/kembali ke depan, daftar WP difokuskan/di-refresh, atau tombol sinkron ditekan. Banner antrean + badge "Menunggu sinkron" tampil di daftar dan detail WP.
- Endpoint `POST /api/mobile/officer/taxpayers/status` kini idempoten untuk antrean offline: `clientOpId` unik (tabel `MobileSyncOperation`) membuat kirim ulang tidak menerapkan perubahan/notifikasi dua kali; `baseStatus`/`baseUpdatedAt` membuat antrean basi ditolak `409 SYNC_CONFLICT` bila data server sudah berubah (mis. LUNAS dari sinkron Bapenda tidak diturunkan antrean lama) dan petugas memutuskan kirim paksa/buang dari banner detail WP. Tanggal bayar memakai waktu petugas menandai di lapangan bila masuk akal. Tanpa field baru, perilaku APK lama tetap sama.
- Daftar WP petugas kini mengirim `updatedAt`/`tahun`/pembayaran sebagai basis deteksi konflik.
- Cek warga NOP, sinkron Bapenda, dan SPOP/LSPOP tidak berubah.

### Optimasi lanjutan

- Library berat khusus server (cheerio, axios, docx, pdf-lib/pdf-parse/pdfjs-dist, adm-zip, busboy, expo-server-sdk, web-push, bcryptjs, ghostscript-wasm, togeojson, xmldom) ditandai `serverExternalPackages` agar tidak dibundel — build/output lebih ringan.
- Ikon aplikasi/favicon/push-icon diperkecil (favicon 122 KB -> 4 KB, icon 122 KB -> 23 KB, push-icon 104 KB -> 14 KB); dependensi animasi tak terpakai (`tailwindcss-animate`, `tw-animate-css`) dibuang.
- Halaman dashboard/data-pajak dan komponen tabel/grafik/kwitansi dirapikan pemuatannya.

### Catatan deploy

- **Migrasi DB wajib bersama kode**: dua tabel baru `PaymentLedger` dan `MobileSyncOperation` (`prisma migrate deploy`/`db push`) harus dibuat sebelum/seiring kode v10.6.0 jalan; tanpa itu pencatatan pembayaran dan sinkron offline gagal.
- APK petugas **belum dibangun ulang** untuk antrean offline; perlu build EAS/lokal dan uji di HP petugas (mode pesawat -> tandai lunas -> online -> terkirim; konflik Bapenda) sebelum fitur offline dipakai. APK lama tetap kompatibel.
- Dependensi `pbb-mobile` diperbarui (cross-spawn, terser, joi/eas-cli dari PR #132/#133/#136).
- Cek warga NOP, sinkron Bapenda, dan SPOP/LSPOP tidak berubah.

## v10.5.5 - 2026-12-20: Optimasi performa Next.js

- Halaman publik lebih ringan: dialog SPOP/LSPOP, mutasi SPPT, SPPT baru, tagihan, dan kwitansi (termasuk `html-to-image`) dimuat terpisah saat dibuka, bukan di bundle awal cek warga. Notifikasi sosial (`framer-motion`) juga dimuat terpisah.
- Dialog kwitansi di detail data pajak petugas dimuat terpisah saat dibuka.
- `optimizePackageImports` untuk lucide-react/recharts/date-fns/framer-motion, gambar AVIF/WebP dengan cache 1 hari, header `X-Powered-By` dimatikan, aset publik statis di-cache 1 hari.
- Akses file peta WP ditandai `turbopackIgnore` agar build tidak men-trace seluruh proyek ke output server (deploy lebih kecil/cepat).
- Perilaku tidak berubah: cek warga NOP, sinkron Bapenda, SPOP/LSPOP, dan API Android petugas sama.

## v10.5.4 - 2026-12-20: Update dependensi produksi, library Excel diganti

- Impor DHKP/penugasan tidak lagi memakai `xlsx` (SheetJS, 2 advisory HIGH tanpa fix); diganti ExcelJS yang sudah dipakai ekspor. CSV tetap didukung; format `.xls` lama ditolak dengan pesan jelas agar disimpan ulang sebagai `.xlsx`/`.csv`.
- Impor ulang tidak menurunkan status yang sudah LUNAS (mis. dari sinkron Bapenda).
- Dependensi produksi diperbarui (Next, DOMPurify, Axios, Undici, Web Push v4) dan override keamanan transitif termasuk `glob` 14.0.6.

## v10.5.3 - 2026-12-20: Instalasi tanpa password bawaan, postinstall tidak memutasi DB

- `postinstall` hanya `prisma generate`; setup database+seed kini manual via `npm run setup` setelah `.env` diisi, sehingga `npm install` tidak lagi mengubah database.
- Seed mewajibkan `ADMIN_PASSWORD` kuat minimal 12 karakter (placeholder ditolak) dan tidak menimpa password admin yang sudah ada; mutasi data RT/RW dari seed dihapus. `DEFAULT_USER_PASSWORD` juga wajib minimal 12 karakter.
- Script reset admin tidak lagi memakai password bawaan; memakai `ADMIN_PASSWORD` dari `.env`/environment.
- Wajib ganti password ditegakkan di server: `requireAuth` (web) dan `requireMobileAuth` (Android) menolak semua aksi sebelum password diganti; aksi ganti password sendiri tetap bisa.
- README/SECURITY/panduan instalasi diperbarui: tidak ada password bawaan.

## v10.5.2 - 2026-12-20: PENGGUNA view-only ditegakkan, hash password tidak bocor

- Mutasi pembayaran/status/region dan pemicu sinkron Bapenda per filter (`updatePaymentStatus`, bulk, `updateWpRegion*`, `syncBapendaByFilter`) kini wajib role ADMIN/PENARIK; PENGGUNA benar-benar hanya membaca. Sinkron Bapenda publik per NOP (`/api/check-bapenda`) tidak berubah: warga/petugas cek NOP, bila Bapenda menyatakan lunas data desa otomatis LUNAS.
- Halaman Manajemen Pengguna wajib ADMIN di server dan query memakai `select` field aman — hash password, tanda tangan, dan flag wajib-ganti-password tidak lagi terkirim ke browser.
- Permintaan alih tugas tertunda hanya mengirim nama/avatar pengirim, bukan objek user penuh.

## v10.5.1 - 2026-12-20: Tutup Bocor Publik PBB (cek warga tetap jalan)

- Peta bidang WP (NOP lengkap + nama) tidak lagi disajikan dari `public/maps/wp.json`; disimpan di storage privat dan hanya disajikan ke petugas login (web ADMIN/PENARIK atau Android ber-token) lewat `/api/peta/wp`. Digitasi, laporan GIS, dan sinkron GIS membaca dari storage privat.
- `/api/region-unpaid` publik: menghormati toggle `enablePublicGis`, rate-limit 30/menit/IP, limit maks 20, nama disamarkan, alamat hanya dusun/RT/RW, nominal mengikuti toggle `showNominalPajak`. Petugas login tidak berubah.
- Pencarian publik warga tetap pakai NOP yang dipegang: pageSize maks 20, nama disamarkan sebagian, alamat dusun/RT/RW, nominal mengikuti toggle, nomor HP petugas tidak dikirim.
- Kwitansi `/api/cetak-kwitansi/[id]` wajib petugas login atau warga dengan PIN NOP; enumerasi id urut tanpa login ditolak 401. Aplikasi Android kini mengirim token login saat mengunduh kwitansi (APK lama perlu diperbarui untuk fitur kwitansi).

## v10.5.0 (Web & PBB Mobile APK) - 2026-11-07: Security Hardening, Audit Fixes, Mobile Alih Tugas Sync & Performance Optimization

Pembaruan komprehensif ini menyeragamkan versi aplikasi Web Dashboard & PBB Mobile (APK) ke **v10.5.0** secara terintegrasi. Fokus rilis meliputi penguatan keamanan (Security Hardening) berbasis audit kode mendalam, integritas sinkronisasi data spasial pada modul alih tugas Android PBB Mobile, ketahanan backup basis data SQLite, optimasi performa *first-load* landing page via code-splitting, serta perapian dependensi dan stabilitas sistem. Akses publik bagi warga desa untuk mengecek status pajak PBB melalui website portal desa maupun aplikasi Android tetap dipertahankan cepat dan mudah tanpa memerlukan login.

### Security Hardening & Audit Fixes
- **Proteksi Otorisasi Server Actions**: Mengamankan server actions `getWpByRegion`, `getWpByPenarik`, `getCurrentUserSignature`, `getArchiveList`, dan `checkArchiveByNop` menggunakan middleware pengaman `requireAuth()`, menutup potensi kebocoran data wajib pajak dari panggilan aksi yang tidak terautentikasi.
- **Pembersihan Celah Rate-Limit & Turnstile**: Menghapus celah bypass `skipTurnstile` dan user-agent bypass `Lighthouse` pada `searchPublicTaxData`. Pencarian publik bagi warga tetap berjalan lancar dan aman dengan proteksi rate limiting berbasis IP yang diperketat.
- **Parameterisasi Kueri SQL Massal**: Memperbaiki kueri raw SQL pada `bulkUpdatePaymentStatus` dengan skema validasi `zod` ketat dan parameterized placeholder (`?`), mengeliminasi risiko injeksi SQL saat pembaruan massal status pembayaran.
- **Proteksi Dump Data Wajib Pajak (`/api/region-unpaid`)**: Membatasi parameter kueri `allStatus=true` pada `/api/region-unpaid` khusus untuk petugas terautentikasi (`isOfficer`), mencegah pihak anonim mengunduh seluruh basis data NOP desa.
- **Pengamanan Cetak Kwitansi (`/api/cetak-kwitansi/[id]`)**: Membatasi pencetakan kwitansi hanya untuk NOP berstatus `LUNAS`, menambahkan rate-limit IP anti-brute force, serta memvalidasi sesi dan PIN petugas sebelum menempelkan tanda tangan resmi.
- **Anti-Spoofing IP Client**: Memperbaiki fungsi pembacaan IP `getClientIp()` agar tidak mudah dimanipulasi melalui header palsu `X-Forwarded-For`.
- **Validasi Status Akun Mobile JWT**: Memperketat middleware `requireMobileAuth` dengan pengecekan status akun aktif langsung ke basis data pengguna untuk setiap permintaan token JWT.

### Mobile API & Data Synchronization (Alih Tugas & PBB Mobile)
- **Sinkronisasi Otomatis `TaxMapping` pada Alih Tugas**: Menambahkan transaksi database `tx.taxMapping.upsert` pada endpoint persetujuan alih tugas (`/api/mobile/officer/transfer-response` dan `/api/mobile/officer/taxpayers/transfer`), menjamin peta bidang tanah di GIS langsung berpindah kepemilikan petugas secara instan saat alih tugas disetujui.
- **Pembersihan Simulator Mobile**: Menghapus rute tiruan `POST /api/mobile/tax` (dead simulator code) untuk menjaga kebersihan dan keamanan API produksi.

### PBB Mobile Build & Native Toolchain Stabilization
- **Penyelarasan Versi React Native & Expo SDK 55**: Menyelaraskan dependensi `react-native` ke versi `0.83.10` dan memperbarui modul Expo (`expo@~55.0.32`, `expo-blur@~55.0.18`, `expo-device@~55.0.21`, dll), mengatasi kegagalan kompilasi assertion version check pada `react-native-reanimated` 4.2.1.
- **Pembersihan & Pemulihan Paket `node_modules` Mobile**: Memulihkan 992 dependensi pada direktori `pbb-mobile` yang sebelumnya corrupt atau kehilangan file `.js` (`commander`, `jimp-compact`, `xcode`, `tr46`, `resolve-workspace-root`), sehingga perintah `expo-modules-autolinking` dan `expo prebuild` dapat berjalan lancar.
- **Penyelesaian Isu Native Access OpenJDK 25 (CMake Prefab)**: Mengatasi peringatan restricted method Java 25 pada AGP Prefab CMake dengan mengonfigurasi wrapper `--enable-native-access=ALL-UNNAMED`, memungkinkan kompilasi native C++ untuk 4 arsitektur prosesor Android (`arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`) selesai 100% tanpa error.
- **Inisialisasi Toolchain Android Native & NDK**: Menyiapkan konfigurasi `android/local.properties`, auto-accept lisensi Android SDK, serta pengunduhan NDK 27.1 dan CMake 3.22.1.
- **Distribusi File APK Release**: Menghasilkan file instalasi final `pbb-mobile-v10.5.0.apk` (87.2 MB, signed & optimized) yang dapat diunduh via web atau diinstal langsung di HP Android petugas lapangan.
- **Pengaturan `.gitignore` File Build**: Menambahkan `*.apk` dan `pbb-mobile/android/` ke dalam `.gitignore` agar file biner besar dan cache native tidak membebani repository git.

### Database Integrity & Atomic Backup
- **Pencadangan SQLite Atomik (`VACUUM INTO`)**: Mengubah alur backup database SQLite menjadi atomic snapshot menggunakan perintah `VACUUM INTO` dalam mode WAL (Write-Ahead Logging), mencegah risiko korupsi file saat backup dilakukan bersamaan dengan transaksi aktif.
- **Validasi Magic Header Restore**: Menambahkan verifikasi byte header SQLite (`SQLite format 3\0`) sebelum proses pemulihan (restore) database dijalankan untuk mencegah kerusakan akibat berkas non-database.

### Performance & Code Splitting
- **Dynamic Code-Splitting GIS Publik**: Menerapkan dynamic lazy-loading (`next/dynamic` dengan SSR disabled) pada komponen peta GIS publik (`PublicGis`) di [public-tabs.tsx](file:///f:/Projek%20Vibe%20Koding/pbb-app/src/components/public/public-tabs.tsx), memangkas bundle awal halaman portal depan secara drastis untuk akses warga yang lebih gesit.
- **In-Memory Caching Filter Opsi Data Pajak**: Menambahkan mekanisme cache memory 5 menit untuk query filter dropdown (dusun, rw, rt, blok) di [data-pajak/page.tsx](file:///f:/Projek%20Vibe%20Koding/pbb-app/src/app/(dashboard)/data-pajak/page.tsx), mengeliminasi query berulang ke database pada setiap render tabel.
- **Cache Konfigurasi Desa**: Mengintegrasikan `React.cache()` pada pembacaan profil desa `getVillageConfig()`.
- **Font Fallbacks**: Menambahkan fallback font lokal (`system-ui`, `-apple-system`, `sans-serif`) pada konfigurasi font Google di [layout.tsx](file:///f:/Projek%20Vibe%20Koding/pbb-app/src/app/layout.tsx) guna menjamin UI tetap tampil konsisten saat terjadi kendala jaringan eksternal.

### Maintenance, Cleanup & Testing
- **Pembersihan Dependensi Tak Terpakai**: Menghapus 187 dependensi usang yang tidak terpakai dari proyek untuk mempercepat proses instalasi dan build.
- **Pengujian Unit Lengkap**: Menambahkan pengujian otomatis komprehensif pada [audit-fixes.test.ts](file:///f:/Projek%20Vibe%20Koding/pbb-app/src/lib/__tests__/audit-fixes.test.ts) (53/53 pengujian unit berhasil lolos 100%).
- **Pelacakan Skrip Recovery Admin**: Menyimpan skrip [reset-admin-password.js](file:///f:/Projek%20Vibe%20Koding/pbb-app/scripts/reset-admin-password.js) ke dalam repositori git untuk kebutuhan pemulihan kredensial darurat.

## v10.4 - 2026-08-08: PDF Parse Compatibility, Dynamic WP Map Names, Archive Orphan Filters, Standardized Tax Year System & Turbopack Build Optimization

Pembaruan teknis berfokus pada resolusi kompatibilitas `pdf-parse@2.4.5` pada Windows/Turbopack, optimalisasi build Turbopack tanpa warning filesystem, sinkronisasi nama Wajib Pajak otomatis dari database ke popup Peta Wilayah, penambahan filter interaktif & penanda visual berkas arsip yatim/anonim, serta penyeragaman UI sistem Pemilih Tahun Pajak (Tax Year Selector) di seluruh halaman aplikasi.

### Turbopack Build Optimization & Dynamic FS Access Fix
- **Turbopack Ignore Annotations**: Menambahkan instruksi `/* turbopackIgnore: true */` pada semua panggilan fungsi `fs` dan `path.join` berparameter dinamis di [settings-actions.ts](file:///f:/Projek%20Vibe%20Koding/pbb-app/src/app/actions/settings-actions.ts#L54-L80), mengeliminasi 5 peringatan *dynamic filesystem tracing warning* saat kompilasi build produksi Next.js/Turbopack.

### PDF Worker Setup & `pdf-parse@2.4.5` Compatibility
- **Inisialisasi Worker Universal (`initPdfWorker`)**: Menambahkan helper `initPdfWorker()` di [archive-actions.ts](file:///f:/Projek%20Vibe%20Koding/pbb-app/src/app/actions/archive-actions.ts) dan [archive-smart-scan-job.ts](file:///f:/Projek%20Vibe%20Koding/pbb-app/src/lib/archive-smart-scan-job.ts) menggunakan `pathToFileURL()` untuk mengubah path lokal `pdf.worker.mjs` di Windows menjadi URL `file://` yang sah, menyelesaikan error `Setting up fake worker failed: Received protocol 'f:'`.
- **Refactoring Handler Class `PDFParse`**: Mengubah alur ekstraksi teks PDF dari fungsi bawaan lama ke konstruktor berbasis class `new PDFParse({ data: buffer })` sesuai standar `pdf-parse@2.4.5` terbaru tanpa melakukan downgrade versi.

### Dynamic WP Taxpayer Name (`namaWp`) Synchronization
- **Optimasi API `/api/region-unpaid`**: Memperbarui mode `allStatus=true` pada [route.ts](file:///f:/Projek%20Vibe%20Koding/pbb-app/src/app/api/region-unpaid/route.ts) untuk memilih dan mengembalikan field `namaWp` bersama dengan `paymentStatus` untuk setiap NOP.
- **Dynamic Popup Header di Peta Wilayah**: Mengubah fungsi `onEachFeatureWp` pada [region-map.tsx](file:///f:/Projek%20Vibe%20Koding/pbb-app/src/components/map/region-map.tsx) agar judul popup peta bidang secara dinamis mengutamakan `namaWp` dari database (`TaxData`) di atas properti GeoJSON statis `props.name` ("TIDAK DIKETAHUI").

### Filter Interaktif & Badge Arsip Yatim/Anonim (Kelola Arsip Digital)
- **Kartu Statistik Interaktif**: Mengubah kartu statistik pada [archive-manager.tsx](file:///f:/Projek%20Vibe%20Koding/pbb-app/src/components/settings/archive-manager.tsx) menjadi tombol interaktif yang memungkinkan admin memfilter daftar berkas arsip berdasarkan status **Total Arsip**, **Terkoneksi (Valid)**, dan **Yatim / Anonim (Perlu Cek)** hanya dengan 1 kali klik.
- **Navigasi Tab Filter & Penanda Visual**: Menambahkan bilah filter cepat (`Semua`, `Valid`, `Yatim / Anonim`) serta badge status visual **`VALID`** (hijau) dan **`YATIM`** (merah) pada setiap kartu berkas PDF untuk memudahkan identifikasi file arsip yang NOP-nya tidak terdaftar di database.

### Tax Year Design System Standardization
- **Unifikasi UI Pemilih Tahun Pajak**: Menyeragamkan bahasa desain kontrol Tahun Pajak di seluruh halaman aplikasi menggunakan kapsul rounded `rounded-2xl`, ikon `<Calendar />`, label berhuruf kapital tebal `TAHUN PAJAK:`, serta kontrol angka/select yang konsisten.
- **Peta Wilayah (`/peta`)**: Menambahkan pemilih tahun pajak di header halaman peta beserta mekanisme refetch asinkron otomatis yang memperbarui warna status bidang WP & statistik wilayah tanpa mengunduh ulang file spasial `wp.json`.
- **Data Pajak PBB (`/data-pajak`)**: Menambahkan pemilih tahun pajak berseragam di header tabel untuk memudahkan pemeriksaan data historis dan riwayat tunggakan PBB tahun-tahun sebelumnya.
- **Konsistensi Halaman Lain**: Menerapkan style pemilih tahun berseragam pada halaman **Dashboard**, **Laporan Realisasi**, **Laporan GIS**, **Kelola Arsip**, **Upload PBB**, dan **Pengaturan Desa**.



### GIS & Map Visuals Restoration
- **Batas Wilayah Blok Asli**: Mengembalikan berkas peta `public/maps/village.json` menggunakan versi cadangan asli dari `tmp/village.json`. Langkah ini memulihkan batas-batas wilayah Blok PBB 001 s.d. 017 menjadi rapi, kontigu, dan selaras sempurna dengan jalan raya serta pemukiman (menghilangkan garis bergerigi dan celah kosong di tengah pemukiman).

### Leaflet Rendering Lifecycle Fix
- **Dynamic Key Re-render**: Menambahkan jumlah key data statistik (`Object.keys(stats).length`) pada prop `key` di seluruh komponen `<GeoJSON />` di [region-map.tsx](file:///f:/Projek%20Vibe%20Koding/pbb-app/src/components/map/region-map.tsx). Ini memaksa Leaflet menghancurkan cache path lama dan menggambar ulang polygon dengan warna status pembayaran yang akurat secara real-time begitu data asinkron dari API server selesai dimuat, tanpa perlu memicu klik tombol toggle secara manual.

### WP Map Synchronization & Popup Navigation
- **Pewarnaan Abu-Abu Bidang Kosong**: Memodifikasi modul pembacaan peta bidang WP di [region-map.tsx](file:///f:/Projek%20Vibe%20Koding/pbb-app/src/components/map/region-map.tsx) agar menampilkan warna **Abu-Abu (`#94a3b8`)** untuk bidang tanah yang NOP-nya **tidak terdaftar/ditemukan di database**. Warna Merah tetap mewakili Belum Lunas dan Hijau mewakili Lunas.
- **Tautan Popup Detail Pajak**: Menambahkan tombol tautan interaktif **"Detail Data Pajak ➔"** di bagian bawah popup bidang tanah (mengarah ke `/data-pajak?q=[NOP]&tahun=[tahun]` dengan target `_blank`). Warga/admin kini dapat berpindah ke baris tabel data pajak yang terfilter secara instan langsung dari peta.
- **Optimasi API `allStatus`**: Menambahkan parameter kueri `allStatus=true` pada endpoint `/api/region-unpaid` di [route.ts](file:///f:/Projek%20Vibe%20Koding/pbb-app/src/app/api/region-unpaid/route.ts) untuk mengembalikan pemetaan langsung seluruh NOP terhadap status pembayarannya secara efisien.

### Fitur Edit & Hapus Batas Bidang Tanah
- **Tombol Edit Batas Peta**: Menambahkan tombol **"Edit Batas Peta"** di popup bidang WP yang mengaktifkan mode drag vertex polygon menggunakan Leaflet-Geoman (`layer.pm.enable()`). Admin dapat menyeret titik-titik sudut bidang tanah secara langsung di atas peta untuk memperbarui batas spasialnya.
- **REST API PUT Digitasi**: Menambahkan handler `PUT` pada `/api/peta/wp-digitize` yang mencari bidang berdasarkan `fullNop` dan mengganti properti `geometry` (koordinat baru) di `public/maps/wp.json`. Data batas yang diperbarui tersimpan langsung ke berkas GeoJSON tanpa reload halaman.
- **Panel Floating Mode Edit**: Menampilkan panel kontrol melayang premium di bagian bawah peta saat mode edit aktif, memuat nama wajib pajak, NOP, serta tombol **"Simpan"** (indigo) dan **"Batal"** dengan transisi animasi `fade-in slide-in-from-bottom`.
- **Perbaikan Urutan Inisialisasi Geoman**: Mengubah alur pemuatan data WP di `region-map.tsx` agar menunggu `ensureGeoman()` selesai (async import Leaflet Geoman) sebelum merender layer `<GeoJSON>`, menjamin prototype `layer.pm` telah teraugmentasi sebelum layer dibuat di peta.

### Perbaikan Event Delegation Popup Peta
- **Selector `.closest()` untuk Tombol Popup**: Memperbaiki bug di mana klik pada ikon SVG atau teks di dalam tombol popup peta (`edit-wp-btn`, `delete-wp-btn`, `detail-wp-btn`) tidak terdeteksi. Penyebabnya adalah `e.target` menunjuk ke elemen anak (SVG/text), bukan tombol itu sendiri. Solusinya mengganti `classList.contains()` dengan `target.closest('.class-name')` yang traverses ke atas DOM, sehingga klik di mana saja pada tombol selalu terdeteksi dengan benar.

### GIS Synchronization Laporan & Mode Digitasi (Admin)
- **Laporan Sinkronisasi GIS (`/laporan-gis`)**: Membuat halaman laporan komprehensif bagi admin untuk membandingkan NOP di database aktif dengan NOP di berkas peta `wp.json`. Laporan ini menampilkan daftar lengkap 48 NOP yang belum terpetakan beserta detail wajib pajak, dan counter jumlah bidang di peta yang tidak memiliki kecocokan data pajak di database (warna abu-abu).
- **Floating Panel Info Peta**: Menyediakan widget overlay dinamis di bawah peta saat layer WP diaktifkan, berisi statistik sinkronisasi real-time dan akses cepat ke laporan GIS.
- **Mode Digitasi Bidang Baru**: Mengintegrasikan alat gambar Leaflet-Geoman (polygon & rectangle) ke dalam peta wilayah. Admin dapat memilih NOP yang belum terpetakan dari panel pencarian, menggambarkan bidang tanahnya di atas peta satelit secara presisi, lalu menyimpannya langsung ke berkas `public/maps/wp.json` melalui API `/api/peta/wp-digitize` yang baru.

### Perbaikan Panel Overlay di Mode Fullscreen
- **Overlay Masuk ke Dalam Fullscreen Container**: Memindahkan semua panel overlay peta (panel Mode Edit Batas, panel Loading WP, panel Info Sinkronisasi GIS, panel Digitasi) ke **dalam** elemen `#map-container-root` yang menjadi target `requestFullscreen()`. Sebelumnya panel berada di luar container sehingga tertutup layar hitam saat mode fullscreen diaktifkan. Sekarang seluruh UI peta — termasuk panel edit, panel notifikasi, dan kontrol — tampil penuh di atas layar penuh.

### Dependency Security Upgrades
- **Upgraded Packages (Main App)**: Memperbarui beberapa dependensi utama ke versi terbaru untuk menutup celah keamanan (Security Patches) dari Dependabot:
  - `next`: `16.2.9` ➔ `16.3.0`
  - `next-auth`: `4.24.14` ➔ `4.24.15` (Resolusi konflik dengan Next.js 16.3.0)
  - `hono`: `4.12.26` ➔ `4.13.0`
  - `undici`: `7.28.0` ➔ `7.29.0`
  - `fast-uri`: `3.1.2` ➔ `3.1.5`
  - `dompurify`: `3.4.11` ➔ `3.4.13` (Resolusi celah keamanan bypass di 3.4.12)
  - `pdfjs-dist`: `6.0.227` ➔ `6.2.108` (Mencegah eksekusi JavaScript arbitrer)
  - `js-yaml`: `4.2.0` ➔ `4.3.1` (Resolusi kerentanan CPU consumption)
  - `adm-zip`: `0.5.17` ➔ `0.6.0` (Lolos verifikasi CI penuh)
  - `nanoid`: Diperbarui ke versi aman untuk mencegah infinite loop DoS.
- **Manual Security Overrides (Main App)**: Menambahkan `overrides` pada `package.json` untuk memaksa penggunaan sub-dependensi aman guna membersihkan kerentanan tersisa:
  - `ip-address`: Dipaksa ke `10.4.0` untuk mencegah SSRF (sebelumnya `10.2.0` / `<=10.3.0`).
  - `@hono/node-server`: Dipaksa ke `2.0.10` untuk mencegah DoS kebocoran memori (sebelumnya `1.19.13` / `<2.0.5`).
  - `brace-expansion`: Dipaksa ke `1.1.18` untuk mencegah DoS.
- **Upgraded Packages & Overrides (Mobile App)**: Memperbarui pustaka pendukung pada folder `pbb-mobile` untuk menambal kerentanan keamanan:
  - `postcss`: `8.5.12` ➔ `8.5.25`
  - `shell-quote`: `1.8.4` ➔ `1.10.0`
  - `js-yaml`: `4.2.0` ➔ `4.3.1` (Resolusi kerentanan CPU consumption)
  - `brace-expansion`: Dipaksa ke `2.1.4` via override (Resolusi kerentanan DoS).
  - `nanoid`: Dipaksa ke `3.3.18` via override (Resolusi kerentanan infinite loop).


## v10.3 - 2026-07-13: Performance Optimization, DB Integrity Restoration, and CI/CD Fixes

Pembaruan teknis berfokus pada optimalisasi pemindaian PDF pintar (Smart Scan), peningkatan efisiensi transaksi basis data bulk tax mapping, pengindeksan komposit SQLite, penerapan Next.js Streaming & Suspense untuk dashboard yang instan, pemulihan integritas database, serta perbaikan pipeline CI di GitHub Actions dan pembaruan keamanan pustaka.

### PDF Smart Scan & Smart Archive
- **Single-Pass Text Parsing**: Memodifikasi pemrosesan pindaian cerdas PDF (`archive-smart-scan-job.ts` & `archive-actions.ts`) agar menggunakan parameter `pagerender` sekali jalan untuk mengekstrak teks, menghindari pemecahan buffer per halaman yang berulang. Mengurangi waktu pemrosesan PDF 176 halaman dari beberapa menit menjadi hanya 46,1 detik (peningkatan efisiensi ~10x lipat).

### GIS & GeoJSON Optimization
- **Coordinate Precision Truncation**: Menambahkan fungsi pembulatan koordinat `truncateCoordinate` dan optimasi geometri `optimizeGeometry` pada rute API unggah peta (`peta/upload/route.ts`). Memotong presisi koordinat desimal dari 15 digit desimal menjadi maksimal 6 digit desimal (~10 cm akurasi), mereduksi ukuran penyimpanan berkas `village.json` hingga ~42% secara teoretis serta melancarkan render Leaflet di client-side.

### Database Bulk Mapping & Indexing
- **Chunked Delete & Insert Transaction**: Mengganti kueri upsert sekuensial yang lambat pada alokasi petugas penarik (`tax-assign-actions.ts`) dengan transaksi bulk `deleteMany` dan `createMany` dalam batch berisi 500 item untuk mencegah penguncian SQLite berkepanjangan.
- **Composite Indexing**: Menambahkan indeks komposit baru `[tahun, rt, rw]` dan `[tahun, paymentStatus, rt, rw]` pada model `TaxData` untuk mempercepat pemrosesan query statistik pembagian wilayah.
- **Connection String Parameters**: Membersihkan parameter `DATABASE_URL` ke SQLite untuk kompatibilitas native driver `@prisma/adapter-better-sqlite3` pada lingkungan Windows.

### Dashboard Performance (Streaming & Suspense)
- **Next.js Suspense Containers**: Memecah query monolitik `getDashboardStats()` pada `page.tsx` menjadi Server Component asinkron mandiri (`StatsHeroGridContainer`, `RWBarChartContainer`, `TrendAnalysisChartContainer`, `StatusPieChartContainer`, `TopPenariksContainer`, `PhysicalStatsGridContainer`) yang dibungkus batas `<Suspense>` dengan *skeleton loader* yang halus. Dashboard Shell kini termuat instan dalam < 50ms.
- **Client-Side Lazy Loading**: Memodifikasi impor komponen grafik Recharts (`RWBarChart`, `StatusPieChart`, `TrendAnalysisChart`) dengan memindahkannya ke dalam wrapper Client Component (`dashboard-charts-lazy.tsx`) menggunakan `next/dynamic` dengan opsi `{ ssr: false }` untuk memotong ukuran bundel awal JavaScript di sisi klien sebesar **~200KB** sekaligus meloloskan proses kompilasi build produksi Next.js.


### Database Repair & Maintenance
- **Database Restoration**: Memulihkan database lokal `dev.db` yang sempat mengalami korupsi data (`SQLITE_CORRUPT`) dari cadangan otomatis terakhir yang sehat (`backups/pre-restore-1783930072240.db`) untuk menjaga kontinuitas data 11 user terdaftar.
- **Asynchronous Defragmentation**: Menyisipkan perintah `VACUUM` secara asinkron di latar belakang pada rute API cron backup (`cron/backup/route.ts`) setelah pencadangan sukses, guna mengembalikan sisa ruang penyimpanan kosong yang terfragmentasi ke disk server secara berkala.


### CI/CD & GitHub Actions
- **Node.js 24 Migration**: Memperbarui matriks pengujian di GitHub Actions (`verify.yml`) untuk secara eksklusif menggunakan Node.js versi 24, menghapus versi 20 yang sudah usang (*deprecated*).
- **ESLint Compatibility Fix**: Melakukan *downgrade* `eslint` dari `10.5.0` kembali ke `9.39.0` untuk mengatasi error `getFilename is not a function` dari `eslint-plugin-react` yang menyebabkan pipeline CI selalu gagal.
- **VAPID Keys Warning Suppression**: Memodifikasi kode inisialisasi agar otomatis mengabaikan log peringatan Web Push VAPID saat berjalan di lingkungan CI (`process.env.CI`) atau saat menggunakan *dummy keys* pendek, untuk membersihkan log CI dari peringatan usang.

### Security & Dependencies
- **Security Updates (pbb-app)**: Menyelesaikan peringatan keamanan Dependabot dengan memperbarui versi pustaka `dompurify` (3.4.11), `form-data` (4.0.6), `undici` (7.28.0), dan `hono` (4.12.25) di aplikasi utama.
- **Mobile App Security & Peer Dependencies (pbb-mobile)**: Memperbarui pustaka `@babel/core`, `js-yaml`, dan `react-native` (melalui Dependabot) di aplikasi mobile. Menyesuaikan versi pustaka `react` dan `react-dom` ke `^19.2.3` untuk mengatasi konflik *peer dependency* dengan `react-native@0.86.0`.
- **Role-Based Update Restriction**: Mengamankan rute API mobile (`/api/mobile/tax`) dengan membatasi kueri `updateMany` agar petugas `PENARIK` hanya dapat memperbarui data wajib pajak yang ditugaskan ke `userId` mereka sendiri, sedangkan role `ADMIN` tetap memiliki hak akses update global.


## v10.2 - 2026-06-06: Code Refactoring, CI/CD Hardening, Testing Setup & Performance Optimizations

Pemberuan teknis (Technical Debt, DX & Performance) yang berfokus pada kualitas kode, kestabilan pipeline CI, keamanan package, serta efisiensi database. Total 20 perbaikan telah diselesaikan.

### Performance & Database Optimizations
- **Background Job Disk Write Throttling**: Mengurangi frekuensi penulisan status progress ke disk pada proses smart scan, restore arsip, dan restore peta dengan menerapkan mekanisme *throttling* (hanya menulis status ke file JSON per jeda 1 detik atau kelipatan file/halaman tertentu) untuk menghemat I/O disk di server STB/eMMC.
- **Auto-Cleanup Temporary Files**: Menambahkan fungsi pembersihan otomatis folder `tmp/` untuk menghapus file temporer dan folder staging usang yang berumur lebih dari 24 jam setiap kali backup database dijalankan.
- **Rate Limiter Disk I/O Throttling**: Mengoptimalkan fungsi pembersihan bucket rate limiter di SQLite agar hanya berjalan berkala maksimal sekali setiap 5 menit (throttling), memangkas transaksi write (`DELETE` query) berlebih pada setiap hit API.
- **Bapenda Sync Bypass Write**: Menghilangkan I/O tulis (`updateMany` pada `updatedAt`) dan pembuatan audit log `PUBLIC_BAPENDA_CHECK` ketika pengecekan status tagihan warga masih menghasilkan status belum lunas (read-only), menghemat ruang disk dan mencegah database lock.
- **Single-Query Bulk Payment Update**: Menggantikan perulangan update individual di dalam transaksi Prisma dengan kueri SQL Native tunggal (`$executeRawUnsafe`) menggunakan ekspresi `CASE WHEN`, memangkas waktu eksekusi perubahan status massal dari beberapa detik menjadi milidetik.
- **Memory Caching for GIS APIs**: Mengimplementasikan Map caching memori backend pada rute `/api/region-stats` (TTL 5 menit) dan `/api/region-unpaid` (TTL 2 menit) untuk mempercepat loading peta heatmap GIS dan pencarian publik warga.
- **Safe Database Backup (VACUUM INTO)**: Menggantikan fungsi penyalinan file langsung `fs.copyFileSync` pada pencadangan basis data dengan kueri native SQLite `VACUUM INTO` untuk menjamin berkas cadangan database yang dihasilkan selalu bersih, konsisten, dan terhindar dari kerusakan berkas (*WAL hot journal corruption*).
- **Asynchronous Auto-Vacuum**: Memicu perintah pembersihan basis data `VACUUM` secara otomatis dan asinkron di latar belakang setelah proses impor Excel data pajak berskala besar selesai dilakukan, guna menjaga efisiensi ruang penyimpanan disk server.
- **Health Check Endpoint (/api/health)**: Membuat rute API baru untuk pemantauan server mandiri desa secara real-time, menampilkan status basis data SQLite beserta latensinya, sisa ruang penyimpanan kosong disk (disk space), serta status keterhubungan jaringan ke server Bapenda.
- **Audit Log Retention Policy**: Mengintegrasikan pembersihan otomatis berkala log audit aktivitas yang berumur lebih dari 180 hari (6 bulan) setiap kali backup database sukses dibuat untuk mencegah database bloatware.
- **Automated Cron Backup API (/api/cron/backup)**: Menyediakan rute API baru terproteksi token keamanan `CRON_SECRET` untuk memicu backup database mandiri desa secara otomatis lewat penjadwalan eksternal (cron-job).
- **Disable Standalone Mode**: Menonaktifkan output mode `standalone` pada `next.config.ts` untuk mengembalikan kompilasi build produksi Next.js ke mode standar menggunakan server Next.js bawaan.

### Security & CI/CD
- **Turnstile Secret Key Logging Fix**: Mengamankan console log dengan menyembunyikan panjang dan isi Secret Key Cloudflare Turnstile saat verifikasi token, guna mencegah kebocoran secret di log production.
- **NPM Audit Registry Bypass**: Menambahkan berkas `.npmrc` agar npm dapat menggunakan registry mirror secara stabil, dan memperbarui alur GitHub Actions CI (`verify.yml`) agar memaksa penggunaan registry resmi `https://registry.npmjs.org` khusus untuk perintah `npm audit` guna bypass kelemahan API pada mirror.
- **Node.js CI Matrix**: Menambahkan matriks pengujian Node.js versi 20 dan 22 pada GitHub Actions CI Pipeline.
- **CI Verification Steps**: Menambahkan langkah `typecheck`, `build`, dan `test` ke dalam pipeline CI untuk mencegah kode bermasalah masuk ke *main branch*.
- **Dependabot Integration**: Menambahkan konfigurasi `.github/dependabot.yml` untuk memantau dependensi secara berkala (mingguan), memisahkan *production* dan *dev-dependencies*, serta mengabaikan bump versi mayor yang berpotensi memutus kompabilitas.
- **VAPID Key Build Fix**: Menambahkan `try-catch` pada inisialisasi `webpush.setVapidDetails` untuk mencegah kegagalan kompilasi statis (static build) Next.js di lingkungan CI/CD yang menggunakan kunci rahasia VAPID *dummy*.
- **TypeScript CI Fix**: Mengecualikan direktori `tmp/` pada `tsconfig.json` untuk menjamin proses pengecekan tipe (`npm run typecheck`) tidak gagal di lingkungan CI/CD akibat berkas modul sementara.
- **ESLint Compatibility**: Mempertahankan versi stabil `eslint` pada `v9` dan menolak bump Dependabot ke `v10` untuk mencegah konflik kompabilitas *peer dependency* dengan *ecosystem* `eslint-config-next` bawaan Next.js.
### Code Quality & Refactoring
- **PIN Verification Helper**: Mengekstraksi logika validasi 4-digit PIN NOP dan sensor NOP publik (`maskNop`) ke dalam utilitas terpusat di `src/lib/pin-verification.ts`, menghilangkan 60 baris kode duplikat pada `public-actions.ts`.
- **SPOP Print Module Split**: Memecah file cetak `src/lib/spop-print.ts` yang tadinya sangat besar menjadi tiga modul independen: `spop-print-helpers.ts` (fungsi format teks, tanggal, dan escape XSS), `spop-print-styles.ts` (konstanta CSS cetak), dan file utama khusus untuk merender komponen HTML cetak, guna meningkatkan keterbacaan (readability) kode.
- **Dead Code Cleanup**: Menghapus `ioredis` dari `package.json` dan memangkas semua inisialisasi / fungsi Redis pembatas kecepatan (Rate Limiter) usang pada `src/lib/rate-limit.ts` yang sudah digantikan dengan fallback SQLite/Memory yang lebih tangguh dan efisien untuk skenario PBB.
- **Dependency Cleanups**: Memindahkan `lucide-react` dari `devDependencies` ke `dependencies` agar icon *render* secara aman saat proses build production di Next.js.
- **Lucide Icon Migration**: Mengganti ikon GitHub dari `lucide-react` dengan SVG *inline* kustom secara mandiri. Ini bertujuan untuk menambal *error typecheck* (`has no exported member 'Github'`) yang disebabkan oleh penghapusan logo *brand* secara permanen oleh pengembang paket pada versi v1.17.
- **TypeScript Narrowing Fix**: Menambal celah *type checking* TypeScript pada return object multi-state dari aksi `getUnmaskedTaxData` yang sebelumnya menyebabkan union type tidak terbaca di komponen dialog interaktif (`region-unpaid-dialog.tsx` dan `public-search.tsx`).

### Testing & Verification
- **Vitest Integration**: Menambahkan framework pengujian modern `vitest` sebagai pondasi *unit test*.
- **Automated Test Suites**: Menambahkan 46 unit test komprehensif yang meng-cover fungsi-fungsi keamanan krusial: proteksi *Path Traversal* (File Security), mekanisme sensor PIN (PIN Verification), dan perlindungan XSS Injection pada helper percetakan SPOP.

---
## v10.1 & PBB Mobile v2.1 - 2026-05-26: Sinkronisasi Identitas Kwitansi & Perombakan Profil

Pembaruan ganda untuk platform web (v10.1) dan aplikasi seluler (v2.1) yang berfokus pada kelengkapan administrasi bukti pembayaran dan pemolesan pengalaman pengguna.

### Kelengkapan Administrasi Kwitansi
- **Format Kwitansi BUMDes Global**: Menambahkan opsi pengaturan global "Gunakan Format Kwitansi BUMDes" pada panel pengaturan umum, memungkinkan sistem secara otomatis menyesuaikan tampilan header kwitansi menggunakan profil BUMDes secara permanen tanpa perlu diatur berulang kali pada saat pencetakan.
- **Integrasi Tanda Tangan Kasir**: Kwitansi digital dan cetak kini secara otomatis menyematkan nama lengkap petugas (kasir) yang memproses pembayaran beserta dengan gambar tanda tangannya secara langsung di bagian bawah kwitansi.
- **Dukungan Unduhan next/og Resolusi Tinggi**: Mengatasi limitasi pembacaan _URL edge runtime_ pada generator gambar `next/og`, sehingga logo wilayah dan tanda tangan petugas kini ter-render dengan mulus dan tajam saat wajib pajak maupun petugas mengunduh gambar bukti pelunasan.
- **Koreksi Tata Letak Layout Unduhan**: Menyelesaikan _bug_ pemotongan piksel bawah pada _preview_ cetak dan hasil konversi HTML ke PNG (`html-to-image`) menggunakan teknik _absolute positioning_ yang menjaga keutuhan struktur batas kwitansi.

#### Penyempurnaan Pengalaman Pengguna (Web)
- **Perombakan Layout Dashboard Profil (`/settings/profile`)**: Merombak struktur halaman profil dari tumpukan panel vertikal menjadi desain **Grid Glassmorphism 2 Kolom** yang seimbang dan elegan layaknya dashboard premium modern. Kolom kiri difokuskan penuh untuk identitas visual (Foto & Tanda Tangan), sementara kolom kanan didedikasikan untuk pengaturan informasi personal dan keamanan kata sandi.
- **Panduan Cerdas Upload Gambar**: Menambahkan kotak informasi panduan *(Tips and Tricks)* yang ramah pengguna, menyarankan penggunaan format PNG transparan, crop rapat, dan rasio proporsional, guna menghasilkan cetakan tanda tangan pada kuitansi yang sempurna.
- **Pengelompokan Konfigurasi Pajak (Tabbed Dashboard)**: Mengelompokkan seluruh kolom konfigurasi sistem PBB yang kompleks ke dalam dashboard navigasi **4-Tab Premium** (*Umum & Biaya*, *Integrasi Bapenda*, *Portal & GIS Publik*, dan *Akses Mobile*) untuk estetika visual yang teratur dan rapi.
- **Skala Tipografi Responsif & Aksesibilitas WCAG AA (Dashboard)**: Mengoptimalkan ukuran teks di seluruh widget dan kartu statistik utama. Mengubah ukuran currency nominal dari kaku `text-2xl` menjadi skala responsif fluid (`text-xl sm:text-2xl lg:text-xl xl:text-2xl`) guna mencegah teks terpotong atau turun baris (*wrapping*) pada monitor laptop. Menyesuaikan teks label super kecil dari 9px/10px menjadi **10px/11px** yang semi-tebal agar memenuhi standar kenyamanan mata perangkat desa senior.
- **Visual Efek Hover Mewah**: Menambahkan transisi angkat kartu interaktif (`hover:-translate-y-1`), pelebaran bayangan tebal (`hover:shadow-lg dark:hover:shadow-black/40`), serta pendaran cahaya ambient dynamic glow border (`hover:border-primary/30`) pada seluruh kartu indikator utama dasbor.
- **Social Proof Notification (FOMO)**: Menambahkan popup notifikasi publik melayang di pojok layar secara *real-time* yang memberitahukan pengunjung bahwa warga lain di desa baru saja melunasi PBB-nya. Bertujuan untuk memberikan dorongan psikologis positif dan memotivasi kepatuhan bayar pajak tanpa mengekspos data sensitif wajib pajak.

### Perbaikan Bug & Stabilitas Sistem (v10.1 & v2.1)
- **Akses Pengguna & Arsip Digital**: Memperbaiki pemblokiran akses yang tidak disengaja pada role `PENGGUNA` menuju halaman Dashboard dan Data Pajak. Selain itu, membuka akses bagi role `PENGGUNA` dan `PENARIK` agar dapat melihat, mencetak, dan mengunduh Arsip Digital PBB (PDF) langsung dari popup detail objek pajak yang sebelumnya terbatas pada Admin.
- **Perbaikan Tautan Kedaluwarsa & Lockout PIN E-SPPT (v10.1)**: Menyelesaikan *bug* pratinjau PDF di dalam `<iframe>` yang langsung kedaluwarsa di lingkungan VPS (akibat isolasi memori *Next.js bundles* dan **PM2 Cluster Mode multi-process**) dengan memigrasikan penyimpanan token ke **database SQLite khusus (`archive-tokens.db`)** berbasis `better-sqlite3`. Menyetel masa berlaku token menjadi **5 menit** bersifat *reusable* dan **terikat erat dengan IP Address** peramban pembuat token (mencegah pembukaan tautan dari luar perangkat), serta mengembalikan fungsionalitas cetak/unduh agar menggunakan satu token statis yang digenerate saat submit PIN. Langkah ini terbukti andal melewati *double request* peramban dan menghilangkan celah *lockout rate-limiter* PIN sepenuhnya.
- **Stabilitas Dialog SPOP & Mutasi**: Menyelesaikan _bug_ _infinite re-render_ (loop reset terus menerus) pada form E-SPOP yang memicu kehilangan isian secara tiba-tiba, serta memperbaiki _bug_ tampilan data usang pada dialog Mutasi E-SPPT dengan memaksa pembaruan data (_reset_) ketika jendela dibuka.
- **Tampilan Push Notification Sempurna**: Memperbaiki logo PBB (_Push Icon_) yang terpotong pada _Push Notification_ (baik di web maupun PBB Mobile) dengan menyiapkan gambar berukuran presisi serta _padding_ yang sesuai pedoman antarmuka.
- **Deduplikasi Notifikasi Ganda**: Memperbaiki masalah sistem pengiriman _push notification_ yang mengirimkan dua pesan identik apabila petugas _login_ menggunakan dua akun berbeda (misalnya Super Admin dan Penarik) di perangkat HP yang sama. Sistem kini menyaring token duplikat melalui logika _Set deduplication_.
- **Visibilitas Super Admin di PBB Mobile**: Mengatasi _bug_ di mana Super Admin tidak bisa menerima notifikasi Permintaan Pengalihan (Transfer) WP karena disembunyikan dari daftar pilihan tujuan transfer. Akun berstatus `ADMIN` kini dapat dipilih secara normal di aplikasi penagih.
- **Riwayat Notifikasi & Aktivitas Akurat**: Menambahkan `force-dynamic` pada _API Route_ Next.js untuk mencegah mekanisme _caching_ statis yang membuat daftar notifikasi PBB Mobile menjadi kosong/kadaluarsa, serta memperbaiki sistem filter _Audit Log_ agar pelunasan dari HP petugas tercatat rapi di Riwayat Aktivitas Super Admin.
- **Kesiapan Open-Source (Pembersihan Hardcode)**: Menghapus seluruh _hardcode_ bawaan yang masih menyematkan nama wilayah spesifik ("Balongbesuk", "Diwek", "Jombang", "pbb.galaxynet.my.id") pada Form Publik, Fallback Kwitansi, Peta GIS, serta Aplikasi Mobile. Semua data statis telah diganti menjadi _placeholder_ dinamis (`"NAMA DESA"`, dll) agar aplikasi ini sepenuhnya siap dirilis secara *open-source* untuk seluruh desa di Indonesia.
- **Jalur Push Notification Mandiri & Toleran Gateway**: Merekayasa ulang pengiriman push notification dengan membuat validasi `EXPO_ACCESS_TOKEN` menjadi **opsional**. Hal ini memungkinkan ribuan desa yang ingin meng-host server PBB mereka sendiri (*self-hosted*) untuk tetap menggunakan gerbang notifikasi bersama (*shared gateway*) via APK bawaan tanpa terhambat validasi kredensial.
- **Pembersihan Token Kedaluwarsa Otomatis**: Menyempurnakan alur pengiriman push di server dengan mendeteksi kesalahan pengiriman (`DeviceNotRegistered`) dari server Expo secara *real-time* dan menghapus token-token usang tersebut dari SQLite secara masal guna meningkatkan performa.
- **Pengesampingan Doze Mode Android**: Menambahkan parameter `"priority": "high"` secara terprogram pada pengiriman payload notifikasi untuk memastikan system tray perangkat Android petugas kolektor segera berbunyi seketika meskipun HP sedang dalam mode hemat baterai Doze.
- **Stabilitas Kompilasi & Perbaikan Border Tabs**: Mengatasi bug visual di mana active tab trigger meluap keluar dari kontainer latar belakang abu-abu pada pengaturan. Memperbaiki `tabsListVariants` dengan mengubah batasan tinggi kaku `h-8` menjadi elastis `h-fit` agar dapat membungkus seluruh trigger tab secara rapi dan proporsional.
- **Ketahanan Startup Simulator & Deep-Linking PBB Mobile (v2.1)**:
  - **Ketahanan Crash Simulator**: Membungkus logika inisialisasi token perangkat PBB Mobile di dalam blok penanganan kesalahan berlapis (*nested try-catch*). Menghentikan total kegagalan startup (*app crash*) ketika aplikasi dijalankan pada emulator Android atau perangkat tanpa Google Play Services terpasang.
  - **Navigasi Langsung Notifikasi (Deep-Linking)**: Mengimplementasikan sistem navigasi global bebas ketergantungan melingkar (*circular dependency*) berbasis `navigationRef` untuk aplikasi seluler React Native. Mengetuk *push notification* kini secara otomatis mengarahkan petugas langsung menuju halaman detail Wajib Pajak bersangkutan secara instan.

---

## PBB Mobile v2.0 - 2026-05-24: Kemitraan Digital & Sinkronisasi Bapenda Lanjutan

Pembaruan besar-besaran untuk mengukuhkan **PBB Mobile** (sebelumnya berada di versi setara portal publik) menjadi entitas tersendiri di versi 2.0. Pembaruan ini menitikberatkan pada kemudahan bagi petugas penagih dan penyelarasan fitur keamanan dengan portal publik v10.0.

### Integrasi Sinkronisasi & Keamanan
- **Sinkronisasi Tagihan Bapenda Otomatis**: Fitur "Bayar Online / Cek Bapenda" dari versi web kini tersedia langsung di layar cek tagihan aplikasi seluler. Status pembayaran diselaraskan secara *real-time*.
- **Peta GIS Seluler yang Terproteksi**: Modul `WebView` Peta GIS telah ditingkatkan untuk mengenali profil autentikasi aplikasi. Warga umum wajib menggunakan **PIN 4-Digit NOP** sebelum mengakses detail Bapenda, sedangkan petugas memiliki akses instan.
- **Saringan Data Penagihan Presisi**: Modul "Data Wajib Pajak" di Panel Petugas kini dibekali *toggle switch* pintar yang bisa langsung memfilter *"Hanya tampilkan yang Belum Lunas"*. Sangat mempermudah pengejaran target lapangan.
- **Penyempurnaan Stabilitas Lintas Platform**: *Bug* rendering layar putih (Blank Screen) pada fitur filter `Switch` serta anomali komponen `WebView` yang *stuck loading* (*infinite spinner*) telah diperbaiki tuntas untuk pengalaman navigasi yang mulus.
- **Pemisahan Versi Mandiri**: Proyek seluler `pbb-mobile` kini memiliki alur versi pelacakannya sendiri (v2.0.0) di `package.json` dan `app.json`, menegaskan independensinya dari versi inti dasbor web.

---

## v10.0 - 2026-05-23: Deep Security Hardening, NOP PIN Protection, GIS Map Security & Cloudflare Turnstile Lifecycle Refactoring

Pembaruan keamanan skala besar menyeluruh untuk mengamankan seluruh platform PBB App. Mengimplementasikan pembatasan akses data wajib pajak menggunakan Kunci 4-Digit NOP, proteksi brute-force PIN dengan penguncian sesi, perlindungan peta GIS publik, penyelarasan Cloudflare Turnstile, penambalan celah kritis autentikasi API Mobile dan Zip Slip cadangan, serta penyelarasan detail verifikasi pada pengajuan LSPOP/Mutasi, peta publik, dan alur pembayaran online Bapenda.

### Sistem Notifikasi & Real-time UI
- **Pemberitahuan Instan Lintas Halaman**: Memodifikasi komponen `NotificationBell` untuk memicu pembaruan instan (*immediate fetch*) saat perpindahan halaman terdeteksi via hook `usePathname`. Mengatasi kelambatan notifikasi yang sebelumnya tertunda akibat siklus polling 60 detik.
- **Sinkronisasi Notifikasi Otomatis**: Memastikan notifikasi penarikan/pembatalan antara Admin dan Penarik muncul secara seketika saat aksi dilakukan pada browser yang sama maupun berbeda.
- **Web Push Notifications Asli (Desktop/Browser)**: Mengimplementasikan teknologi Service Worker dan VAPID (Web-Push) murni. Kini setiap petugas yang masuk melalui browser PC/Laptop (Chrome/Edge) akan menerima *pop-up* notifikasi OS Windows/Mac layaknya aplikasi native, meskipun tab PBB sedang berada di *background*.
- **Double-Strike Push Notification**: Mengintegrasikan pengiriman notifikasi ganda pada fungsi *backend* (`notifyUser`). Setiap pendelegasian atau pemindahan Wajib Pajak kini secara serentak memicu Push Notification ke aplikasi seluler Android (Firebase/Expo) **dan** Web Push Notification ke layar komputer desktop.
- **Penyelarasan Channel & Payload Android**: Menambahkan parameter `"channelId": "default"` secara eksplisit pada payload push notification backend untuk menjamin sistem operasi Android (8.0+) berhasil merender notifikasi di system tray secara andal.
- **Sinkronisasi Otomatis Token pada Dashboard Mobile**: Mengintegrasikan `usePushNotifications` di `AdminDashboardScreen.tsx` untuk menyinkronkan token perangkat petugas ke database backend secara otomatis pada saat membuka dasbor, memecahkan masalah token hilang/tidak terdaftar akibat bypass halaman Login (saved session).
- **Log Diagnostik Pengiriman Expo**: Menambahkan pencatatan detail tiket pengiriman Expo (`status: error` dengan kode kesalahan seperti `InvalidCredentials` atau `DeviceNotRegistered`) langsung pada konsol backend Next.js untuk mempermudah diagnosa.
- **Perbaikan Celah Notifikasi Transfer WP**: Menambal *blind-spot* pada alur pemindahan Wajib Pajak oleh Admin. Kini, baik petugas penerima tugas baru (Penarik B) maupun petugas lama yang datanya dicabut (Penarik A) akan sama-sama menerima notifikasi penugasan dan pembatalan secara instan untuk mencegah miskomunikasi di lapangan.

### Pengamanan Session & Anti-Loop (Self-Healing Session)
- **Mekanisme Self-Healing Session**: Mengintegrasikan sistem pemulihan otomatis pada callback NextAuth JWT (`src/lib/auth.ts`). Jika database di-seed/reset ulang, sistem akan secara otomatis melacak kecocokan user via `username` yang unik dan mengupdate `userId` yang basi pada JWT token secara senyap tanpa mengganggu kenyamanan pengguna.
- **Proteksi Detoksifikasi Session & Anti-Loop**: Menyempurnakan layout dasbor utama (`src/app/(dashboard)/layout.tsx`) dengan memverifikasi keberadaan user di database aktif. Jika session basi dan tidak dapat dipulihkan (misal karena tidak ada username di cookie lama), session akan dinonaktifkan secara total (`session.user = null` di NextAuth) untuk memutus rantai *infinite redirect loop* (`/login` ↔ `/dashboard`) dan mengarahkan pengguna secara aman ke halaman login bersih.
- **Koreksi Exception NEXT_REDIRECT**: Memindahkan fungsi `redirect()` keluar dari blok penanganan error (`try-catch`) pada `DashboardLayout`. Mengatasi masalah error internal Next.js yang menangkap error pengalihan sebagai kegagalan kueri database.

### Pengamanan Akses Data Wajib Pajak & Kunci 4-Digit NOP (SEC-04 & SEC-05)
- **NOP Masking di Seluruh Portal Publik**: Sensor otomatis Nomor Objek Pajak (NOP) menjadi format disensor (`35.17.XXX.XXX-XXXX.X`) di hasil pencarian publik warga dan popup Peta GIS wilayah, melindungi akun wajib pajak dari pemindaian massal (*mass data scraping*). Nama dan alamat tetap dibiarkan utuh demi kemudahan pencarian warga desa.
- **Verifikasi PIN 4-Digit Warga**: Akses salin NOP asli, pembayaran online, unduh/pratinjau E-SPPT PDF secara server-side, serta pencetakan kuitansi modern kini diwajibkan melewati dialog **Verifikasi PIN NOP** yang meminta 4 digit nomor urut atau 4 digit absolut terakhir NOP dari lembar SPPT fisik warga.
- **Proteksi Anti Brute-Force PIN**: Server Actions `getSecureArsipUrl` and `getUnmaskedTaxData` dilengkapi pembatasan IP persisten menggunakan `checkRateLimit`. Warga hanya diberikan **maksimal 5 kali kesempatan salah PIN** (dikurangi dari batas sebelumnya demi pengamanan tinggi), setelah itu sesi akses akan langsung **dikunci secara total selama 15 menit** untuk mencegah serangan tebakan kamus (*dictionary attack*).
- **Integrasi Verifikasi PIN pada Pengajuan LSPOP & Mutasi PBB**: Menambahkan alur verifikasi PIN NOP 4-digit wajib sebelum tombol pengajuan baru LSPOP maupun Mutasi/Pemecahan PBB dapat diakses di portal publik. Setelah verifikasi berhasil, sensor pada NOP untuk baris tersebut akan dibuka secara otomatis dan aman sehingga data pengajuan tidak tersensor lagi.
- **Verifikasi PIN Penyimpanan NOP (Mobile)**: Melengkapi fitur *Bookmark* (Simpan SPPT) di aplikasi seluler dengan kewajiban verifikasi PIN 4-digit bagi pengguna umum (warga) sebelum data NOP yang disensor dapat disimpan dan dibuka sensornya (*unmasked*) di dalam perangkat secara aman.
- **Integrasi Peta GIS Publik**:
  - **Sensor NOP Publik**: Detail WP Belum Bayar pada peta GIS publik disensor sepenuhnya menggunakan sistem mask NOP agar data warga terlindung dari publikasi tidak sah.
  - **Verifikasi PIN di Peta GIS**: Menambahkan verifikasi PIN NOP 4-digit saat warga mengakses opsi bayar online atau cek Bapenda dari detail WP Belum Bayar di Peta GIS publik.
- **Pemisahan Hak Akses Admin (Peta GIS)**: Menambahkan deteksi halaman dinamis (`isPublicPortal`) pada komponen peta wilayah. Di area publik warga, NOP dan aksi disensor ketat dengan prompt verifikasi PIN, sedangkan di sisi dashboard admin (/peta internal admin), NOP ditampilkan utuh sepenuhnya tanpa sensor, NOP asli dapat disalin langsung, dan bisa diakses bebas tanpa prompt PIN.

### Sinkronisasi & Perbaikan Alur Pembayaran Bapenda
- **Perbaikan Sinkronisasi Status Lunas Warga**: Menyelesaikan masalah di mana NOP yang disimpan oleh pengguna umum (warga) tidak secara otomatis memperbarui status menjadi "LUNAS" di daftar simpanan mereka setelah pengecekan ke Bapenda berhasil, serta mencegah pembuatan entri ganda akibat perbedaan format NOP bersensor (masked) dan asli.
- **Perbaikan Push Notification Warga**: Memperbaiki kegagalan pengiriman Push Notification ke perangkat seluler warga saat tagihan dilunaskan dari Bapenda pusat. Backend kini otomatis mencocokkan berbagai format penulisan NOP (dengan atau tanpa tanda baca) pada database langganan notifikasi.
- **Perbaikan Link & NOP Terpotong pada Cek Bapenda**: Memperbaiki masalah nilai NOP yang terkirim terpotong atau kosong ke portal Bapenda Jombang saat melakukan "Bayar Online" tepat setelah verifikasi PIN berhasil. Kode disinkronkan untuk menggunakan nilai NOP yang baru dikembalikan dari server secara langsung alih-alih menunggu *asynchronous state update* React yang terlambat.
- **Pemicu Popup Tagihan Belum Lunas**: Memperbaiki pemicu otomatis munculnya popup informasi tagihan belum lunas untuk diarahkan ke Bapenda. Ketika validasi status bayar ke Bapenda mengembalikan status "Belum Terbayar/Belum Lunas", popup instruksi bayar ke Bapenda akan muncul secara instan dengan link rujukan NOP lengkap yang aman dan akurat.
- **Validasi NOP pada Tombol Cek Bapenda**: Menerapkan validasi PIN NOP secara ketat saat tombol "Cek Bapenda" ditekan pada status belum bayar, memastikan NOP asli yang lengkap dikirim ke website Bapenda hanya setelah pengguna terverifikasi secara sah memiliki akses ke properti tersebut.

### Tambal Celah Keamanan Kritis (SEC-01 & SEC-02 & SEC-03)
- **Broken Authentication Patch pada Mobile API (SEC-01)**: Penegakan ketat validasi JWT token petugas via `requireMobileAuth` pada seluruh method `GET` dan `POST` di endpoint [tax/route.ts](src/app/api/mobile/tax/route.ts), menghentikan total celah fraud pengubahan status `LUNAS` ilegal tanpa bayar dan kebocoran data mobile.
- **Zip Slip Path Traversal Patch (SEC-02)**: Menggantikan fungsi rawan `path.join` dengan fungsi pengaman tangguh `resolveSafeChildPath` pada proses ekstraksi arsip cadangan ZIP di modul database restore [restore.ts](src/lib/restore.ts), mengamankan server dari ancaman overwriting file biner sistem/ webshell (Remote Code Execution).
- **Rekomendasi Rotasi Kredensial (SEC-03)**: Penyusunan saran rotasi kunci rahasia NextAuth (`NEXTAUTH_SECRET`), password admin default, dan pengalihan ke mode `production` di berkas `.env.example` dan Laporan Audit Keamanan resmi.

### Refaktorisasi Turnstile & Lifecycle SPA
- **Arsitektur Cloudflare Turnstile Global & Persistent**: Memindahkan widget Turnstile dari komponen pencarian lokal (`PublicSearch`) ke level layout wrapper global (`PublicTurnstileProvider`). Hal ini menjamin widget tetap persisten dan tidak pernah di-*unmount* saat perpindahan tab (Cek Status ↔ Peta GIS), menghilangkan jeda waktu muat ulang, dan secara dramatis mempercepat interaksi pencarian warga.
- **Auto-Reset Token Asinkron**: Menambahkan pemanggilan `resetTurnstile()` otomatis di latar belakang secara asinkron segera setelah pencarian awal, pencarian riwayat, atau pagination (*load more*) dieksekusi, memecahkan masalah token sekali-pakai (*single-use*) yang kedaluwarsa secara otomatis secara transparan.
- **Integrasi Visual Status Keamanan pada Ikon GitHub**: Merekayasa ulang tombol repositori GitHub di footer portal publik untuk bertindak sebagai indikator visual status keamanan Turnstile secara real-time di seluruh halaman publik (`/`, `/spop`, `/pengajuan`):
  - **Memverifikasi (Pulsing Blue Ring 🔵)**: Indikator ring biru berdenyut lembut saat inisialisasi handshake keamanan di latar belakang.
  - **Lolos Verifikasi (Glowing Emerald Circle 🟢)**: Menampilkan pendaran hijau zamrud premium dengan badge vektor lingkaran hijau solid dan centang putih tebal di pojok kanan atas, dirancang presisi berbasis referensi visual modern.
  - **Terdeteksi Bot (Rose Red Alert Circle 🔴)**: Memberikan pendaran merah neon, badge lingkaran merah tanda silang putih, serta efek getaran (*shake animation*) dan tameng yang memantul jika terdeteksi bot otomatisasi.
  - **Sesi Kedaluwarsa (Amber Reload Circle 🟡)**: Memunculkan pendaran kuning/oranye dengan badge lingkaran berisi panah melingkar searah jarum jam (`RotateCw`) yang berputar perlahan untuk menyarankan warga melakukan refresh.
- **Penempatan Container Invisible Efisien**: Mengatur Turnstile ke mode invisible (`appearance: "interaction-only"`) di latar belakang, dan memosisikan kontainer keluar dari alur dokumen utama (absolute bottom-right), meniadakan total ruang kosong atau pergeseran margin visual.
- **Penyelarasan Request siteverify**: Refaktor penulisan body fetch Turnstile `siteverify` di server action menggunakan standar `URLSearchParams`. Mengatasi tuntas respons error `invalid-input-secret` dari Cloudflare.
- **Koreksi Kunci Pengujian Lokal**: Menyelaraskan kunci rahasia Turnstile di berkas `.env` dan `.env.example` ke kunci dummy resmi Cloudflare ending `AA` (`1x0000000000000000000000000000000AA`), mempermudah testing lokal yang selalu sukses secara out-of-the-box.

### UI/UX Polish & Stabilitas Build
- **Peningkatan Kapasitas Upload Arsip Masal**: Menaikkan batas ukuran file untuk unggah arsip PDF masal manual dari 50MB menjadi 200MB, dilengkapi dengan deskripsi panduan yang lebih jelas pada halaman pengaturan arsip.
- **Integrasi Indikator Turnstile Interaktif**: Memindahkan indikator status Cloudflare Turnstile langsung ke *border* lencana "Portal Pajak Bumi dan Bangunan" (ikon diposisikan di sebelah kanan teks) untuk visibilitas keamanan *real-time* tanpa perlu mengecek ikon footer.
- **Optimalisasi Tombol Aksi Mobile**: Menyembunyikan teks "Lunas" pada barisan tombol aksi di hasil pencarian publik khusus untuk layar *mobile*, menyisakan ikon centang hijau agar antarmuka lebih ringkas dan responsif.
- **Koreksi Overflow Dialog Button**: Menghapus penggunaan `<DialogFooter>` di dalam tag `<form>` modal PIN dan menggantinya dengan pembungkus flex `div` vertikal yang rapi. Mengatasi masalah tombol submit "Verifikasi & Buka Berkas" yang terlempar keluar modal dan melayang di sisi kiri layar.
- **TypeScript 100% Compile Pass**: Menambahkan deklarasi properti `hasArsip: boolean` ke antarmuka tipe data `PublicSearchResultItem` pada halaman pencarian, menyelesaikan error typecheck pada `next build` dan `npm run typecheck` sehingga build produksi lulus sukses dengan nol kesalahan.

## v9.2 - 2026-05-06: Security, Resilience, Dashboard Analytics & Modern Receipts

Pembaruan pada keamanan backend, penguatan upload/restore, optimasi performa, perbaikan akurasi perhitungan statistik pada dashboard, serta implementasi kwitansi landscape modern dengan konfigurasi biaya admin, visibilitas publik, dan perbaikan sinkronisasi schema database.

### Kwitansi Landscape Modern, Biaya Admin Dinamis & Kontrol Visibilitas Publik (2026-05-21)
- **PBB Receipt Number Block Formatting (2026-05-22)**: Pembaruan format nomor kwitansi pembayaran PBB agar menyertakan nomor blok NOP secara dinamis, bertransisi dari format lama `NO: PBB-00020-2026` menjadi format baru yang lebih informatif yaitu **`NO: PBB-001-0020-2026`** (menyisipkan nomor blok 3 digit di depan nomor urut objek 4 digit).
- **Synchronized Village Logo & Aspect Ratio (2026-05-22)**: Sinkronisasi visual logo desa dinamis antara hasil cetakan fisik dengan pratinjau (*onscreen preview*) modal kwitansi (sehingga file gambar PNG yang diunduh langsung via tombol "Unduh" memiliki tampilan identik). Ukuran logo desa diperbesar dari yang semula `26px x 32px` menjadi **`36px x 44px`** di kedua media (print CSS dan JSX preview) agar terlihat lebih proporsional, serta mengintegrasikan atribut `crossOrigin="anonymous"` pada elemen gambar untuk memastikan proses ekspor via `html-to-image` berjalan lancar tanpa hambatan CORS.
- **Premium A6 Landscape Receipt Migration**: Transisi total format visual kwitansi dari A5 landscape (`210mm x 148mm`) ke **A6 Landscape Modern (`148mm x 105mm`)** untuk efisiensi kertas yang lebih baik dan tampilan ultra-premium. Layout dirancang responsif menggunakan Google Fonts "Outfit", garis aksen hijau emerald, stempel "LUNAS" semi-transparan, tabel kalkulasi, tanda tangan kasir, serta QR Code verifikasi, yang diskalakan secara presisi agar tidak terjadi overflow teks pada ruang cetak yang lebih kompak.
- **Synchronized & Enlarged Print Preview Styles**: Menyinkronkan seluruh elemen visual cetak kwitansi (HTML) dengan pratinjau di layar (*onscreen preview*), termasuk membesarkan watermark **"LUNAS"** menjadi **`48px`** dengan border double **`8px`** dan letter spacing **`6px`** menggunakan Google Fonts "Outfit" (beban weight `900`), memperbaiki rendering kotak hijau ejaan (*spelled box*) "Uang Sejumlah" lewat selektor CSS presisi, mempercantik lengkungan kotak perhitungan (`12px` border-radius), mengubah garis pemisah putus-putus (*dashed border*) menjadi garis solid tipis yang elegan, serta mengosongkan nama kasir/penerima agar siap ditandatangani dan ditulis manual (tanda tangan basah).
- **Dynamic Configurable Admin Fee**: Menambahkan kolom `adminFee` pada database (`VillageConfig`) dan antarmuka pengaturan dashboard admin untuk menyesuaikan besaran default biaya admin tambahan (misal: Rp 2.000, Rp 0, atau kustom). Nilai ini disinkronkan ke seluruh sistem cetak web, portal publik, serta API mobile.
- **Public Receipt Visibility Toggle**: Menyediakan kontrol penuh bagi administrator melalui pengaturan "Tampilkan Cetak Kwitansi di Portal Publik" (`showReceiptPublic` di database). Pilihan ini menyembunyikan atau memunculkan tombol cetak bukti lunas secara dinamis pada portal pencarian warga.
- **Original PBB Tax Amount (`ketetapan`) Display**: Memperbaiki logika tampilan kwitansi agar selalu menampilkan nominal ketetapan PBB awal secara utuh dan menjumlahkannya secara akurat dengan biaya admin, meskipun nominal tagihan di portal publik bernilai 0 setelah pembayaran berhasil.
- **Reactive Public Tax Nominal Visibility**: Sinkronisasi dinamis preferensi "Tampilkan Nominal Pajak di Publik" (`showNominalPajak`) secara real-time pada saat pencarian warga. Modifikasi server action `searchPublicTaxData` dan komponen `PublicSearch` agar menyelaraskan status visibilitas nominal dari server secara instan dan reaktif tanpa menunggu revalidasi cache halaman utama.
- **Prisma Schema Sync & Hot-Reload Fix**: Menyelesaikan error crash `Unknown argument adminFee` saat menyimpan pengaturan dengan melakukan regenerasi penuh Prisma Client (`npx prisma generate`) dan memicu proses pemuatan ulang (*hot-reload*) server pengembangan Next.js untuk membaca skema database terbaru secara stabil.
- **Expo Mobile PDF & Print Integration**: Sinkronisasi penuh visual kwitansi landscape A6 ke dalam aplikasi PBB Mobile. Memperbarui `TaxpayerDetailScreen.tsx` untuk memuat default biaya admin dari API, mengonversi struktur menjadi PDF berorientasi landscape A6 (`148mm x 105mm`) dengan font Google Fonts "Outfit", serta mengintegrasikan fitur print bluetooth dan berbagi PDF langsung ke WhatsApp warga secara presisi tanpa pemotongan margin.
- **PBB Mobile Receipt Feature Cleanup**: Menghapus seluruh fungsionalitas pencetakan struk dan pembagian kwitansi di sisi HP. Kode pada `TaxpayerDetailScreen.tsx` dibersihkan dari pustaka `expo-print` & `expo-sharing`, fungsi helper ejaan `terbilang`, variabel state modal, tombol shortcut "Cetak & Bagi Kwitansi" pada Action Sheet, serta form dialog modal "Buat Struk Kwitansi" untuk memusatkan cetak resmi lewat portal website.
- **Penyempurnaan Pesan Cek Tagihan Kosong (404)**: Memperbaiki logika penanganan respons HTTP non-ok pada pencarian tagihan di `PaymentCheckScreen.tsx`. Aplikasi kini melakukan parsing body JSON ketika data tidak ditemukan (status 404), sehingga dapat menampilkan pesan ramah dari server (*"Data Wajib Pajak atau NOP tidak ditemukan"*) daripada pesan teknis mentah (*"Gagal mengambil data (Status: 404)"*).

### Database, Rate Limiter & Import Optimizations (2026-05-21)
- **Anti-Scraping & Total Anti-Indexing Protection (2026-05-22)**: Menambahkan konfigurasi anti-scraping dan larangan indeks mesin pencari secara mutlak untuk mencegah seluruh crawler, bot, dan mesin pencari (Google, Bing, Yandex, Baidu, GPTBot, dll.) merayapi, mengindeks, menyimpan cache, atau menampilkan data sensitif wajib pajak dari aplikasi ini. Proteksi diimplementasikan lapis tiga (Triple Shield): melalui berkas `public/robots.txt` (`Disallow: /`), injeksi tag meta `robots` (`noindex, nofollow, nocache`) secara global via Next.js Metadata Engine (`layout.tsx`), serta penegakan HTTP response header `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` secara server-side pada seluruh aset, halaman, dan API routes di `next.config.ts`.
- **SQLite WAL Mode Integration**: Mengaktifkan mode Write-Ahead Logging (WAL), `PRAGMA synchronous = NORMAL`, dan `PRAGMA busy_timeout = 5000` secara dinamis pada saat inisialisasi Prisma Client untuk mempercepat operasi baca-tulis paralel dan menghilangkan error *database locked*.
- **Scalable Rate Limiter with Redis Fallback**: Refaktor mesin pembatas akses (`checkRateLimit`) menjadi asinkron dengan integrasi Redis (`ioredis`) untuk mendukung beban multi-instance, lengkap dengan mekanisme *graceful fallback* bertingkat (Redis -> SQLite -> Memori).
- **High-Speed Excel Import Tuning**: Peningkatan `BATCH_SIZE` (untuk `createMany`) dan `UPDATE_BATCH_SIZE` (untuk transaksi pembaruan) menjadi **200** baris, meningkatkan performa impor massal hingga 3-5x lebih cepat.
- **SQLite Query Parameter Limit Safeguard**: Implementasi metode *chunking* berukuran maksimal **500 item** untuk seluruh pencarian `IN` massal (pada preview impor data pajak, penugasan kolektor, dan mapping data), mencegah crash "parameter limit exceeded" saat mengunggah ribuan baris data CSV/Excel.

### Dashboard & Analytics Fixes
- **Transaction Counting Accuracy**: Perbaikan bug kritis pada grafik analisis tren di mana sistem menghitung jumlah stempel waktu (timestamp) unik alih-alih jumlah total record. Hal ini memastikan impor massal dari Excel (yang memiliki waktu sama) menampilkan volume transaksi yang akurat.
- **Enhanced Summary Cards**: Memperbarui kartu "Sudah Realisasi" dan "Total Ketetapan" untuk menampilkan jumlah Wajib Pajak (WP) asli dalam keterangan sebagai konteks tambahan.
- **Participation Rate Analytics**: Mengganti kartu "Populasi WP" yang redundan dengan "Partisipasi Warga" yang menampilkan persentase jumlah WP yang telah melunasi kewajibannya.
- **Optimized Dashboard Queries**: Memperbarui backend untuk menyertakan hitungan record dalam data transaksi terkelompok guna mendukung penjumlahan yang akurat di sisi tampilan.
- **TaxDataTable Type Fix**: Memperbaiki error TypeScript pada komponen `TaxDataTable` di mana properti `blok` tidak terdefinisi pada nilai default filters, mencegah kegagalan proses build/type-check.

### Security Hardening
- **Mobile Bearer Authentication**: Seluruh endpoint operasional mobile petugas kini mewajibkan `Authorization: Bearer` dan tidak lagi mempercayai `userId` dari body/query.
- **Dashboard Role Guard**: Halaman internal `/dashboard` dan `/data-pajak` kini menolak role `PENGGUNA` di server-side dan mengarahkan warga kembali ke portal publik.
- **Mobile Login Rate Limit**: Endpoint login PBB Mobile sekarang memakai rate-limit persisten berbasis IP + username untuk menahan brute-force dan beban bcrypt berlebih.
- **Strict Mobile Token Secret**: Fallback `NEXTAUTH_SECRET` hardcoded pada token mobile dihapus; server kini gagal aman jika secret produksi belum dikonfigurasi.
- **Mobile Role Restriction**: Login PBB Mobile dibatasi hanya untuk `ADMIN` dan `PENARIK`, sehingga akun warga tidak dapat memperoleh token operasional mobile.
- **Role Ownership Enforcement**: Akses petugas `PENARIK` diperketat agar hanya bisa melihat dan memodifikasi data yang memang menjadi alokasinya.
- **Archive & Report Sanitization**: Penambahan helper sanitasi untuk mencegah HTML injection pada laporan cetak dan formula injection pada ekspor/impor Excel.
- **Safer Production Defaults**: `.env.example` diperbarui agar tidak lagi mencontohkan secret dan password lemah, serta menambahkan flag `TRUST_PROXY`.
- **Dependency Security Patch**: Perbaikan kerentanan keamanan tinggi pada paket `basic-ftp` melalui sistem `overrides` di `package.json`.
- **CodeQL Integration**: Penghapusan workflow manual CodeQL untuk menghindari konflik dengan sistem *Default Setup* otomatis dari GitHub.

### Backup, Restore & Operational Safety
- **Database Path Consistency Fix**: Mekanisme backup kini membaca path SQLite dari `DATABASE_URL` secara konsisten, bukan hardcoded ke lokasi lama.
- **Manual Maintenance Restore Tool**: Penambahan script `scripts/restore-database-from-backup.mjs` untuk proses restore database dalam mode maintenance/manual.
- **Web Database Restore Re-enabled**: Fitur restore database penuh dari antarmuka web dikembalikan dengan sistem keamanan baru (Safety Backup otomatis sebelum restore).
- **Background Archive Restore**: Restore arsip digital dipindah ke sistem job background dengan polling status.
- **Background Map Restore**: Restore data peta juga dipindah ke model background job untuk menghindari request panjang yang rapuh.

### Performance & Scalability
- **Dashboard Aggregate Query Consolidation**: Statistik utama dashboard digabung ke satu raw SQL conditional aggregation untuk mengurangi banyak query `count`/`aggregate` terpisah saat runtime.
- **Mobile Login Config Query Optimization**: Endpoint login mobile kini membaca `VillageConfig` satu kali dan memakai ulang hasilnya untuk seluruh payload konfigurasi Bapenda/mobile.
- **Shared Tax Filter Builder**: Logika filter data pajak dipusatkan di `src/lib/tax-query.ts` dan dipakai ulang oleh halaman data pajak, API `/api/tax`, bulk assign, bulk region update, dan sync Bapenda-by-filter.
- **Background Smart Scan**: Pemecahan PDF bundle arsip kini berjalan sebagai background job, sehingga UI tidak lagi tergantung koneksi streaming panjang.
- **Region Stats Aggregate Optimization**: Endpoint statistik wilayah tidak lagi menarik seluruh data ke memory Node, tetapi menghitung agregat langsung di database.
- **Cached Public Archive Index**: Pencarian publik tidak lagi melakukan scan folder arsip mentah di setiap request; indeks arsip sekarang dicache per tahun/folder.
- **Fuzzy Matching Optimization**: Refaktor logika `detectDusun` dengan reuse instance `Fuse.js` untuk menghindari CPU spike dan timeout pada pemrosesan data massal (1700+ baris).
- **Transaction-based Batch Updates**: Implementasi `prisma.$transaction` untuk proses update data pajak secara massal, mempercepat penulisan ke database SQLite secara signifikan.
- **Persistent Rate Limit Backend**: Rate limiter kini memakai backend SQLite persisten dengan fallback memory, jauh lebih stabil dibanding limiter in-memory murni.
- **Trusted Proxy IP Handling**: Pengambilan IP klien disatukan melalui helper khusus dan hanya mempercayai `x-forwarded-for`/`x-real-ip` saat `TRUST_PROXY=true`.

### Upload & File Validation
- **Global Request Limit Tightening**: `serverActions.bodySizeLimit` diturunkan dari `500mb` menjadi `25mb`.
- **Route-Specific Upload Guards**: Validasi ketat ditambahkan untuk PDF/ZIP/GPX berdasarkan ukuran, jumlah file, MIME type, ekstensi, dan jumlah entry ZIP.
- **Archive Restore ZIP Validation**: Restore arsip sekarang menolak ZIP yang kosong, terlalu besar, terlalu banyak file, atau berisi file non-PDF.
- **Map Restore ZIP Validation**: Restore peta kini membatasi ukuran ZIP, jumlah entry, dan jenis file yang boleh diekstrak.
- **SQLite Parameter Limit Adjustment**: Penurunan `BATCH_SIZE` impor menjadi 40 baris untuk menjamin kompatibilitas dengan batasan parameter SQLite (`SQLITE_MAX_VARIABLE_NUMBER`) di Windows.
- **Expo Dependency Alignment**: Perbaikan ketidaksesuaian versi paket `expo` dan `expo-file-system` melalui `expo install --fix` untuk stabilitas SDK 54.
- **Indonesian Date Parsing Support**: Mesin impor Excel kini mendukung format tanggal khusus Indonesia (contoh: `04-MEI-26`) dengan pengenalan nama bulan teks dan tahun 2 digit.
- **Import Payment Date Fallback**: Penambahan logika pengamanan yang otomatis menetapkan tanggal hari ini jika data berstatus `LUNAS` namun tidak memiliki tanggal bayar yang valid di file Excel, memastikan data realisasi tetap muncul di dashboard bulanan.


### GIS & Map Analytics Enhancement
- **Blok PBB Layer Integration**: Implementasi layer peta baru khusus untuk visualisasi "Blok PBB" yang memungkinkan pemantauan progres penagihan berdasarkan blok pajak di NOP.
- **Dynamic Block Statistics Extraction**: Penambahan logika backend untuk mengekstraksi data blok otomatis dari NOP (segmen sebelum tanda hubung) untuk agregasi statistik real-time pada peta.
- **Mutually Exclusive Map Controls**: Navigasi peta diperbarui dengan pemisahan antara kontrol wilayah administratif (Desa/Dusun/RW/RT) dan layer Blok PBB untuk menjaga kejernihan visual.
- **Mobile Map Premium Layer Control**: Menambahkan kontrol toggle layer (BK, DS, DN, RW, RT) interaktif dengan desain *floating pill* modern yang estetis pada antarmuka peta publik mobile, memberikan pengalaman interaksi visual yang seragam dengan dashboard admin desktop.
- **Custom Floating Zoom Integration**: Menggantikan tombol navigasi zoom (`+` / `-`) bawaan Leaflet yang kaku dengan desain kontrol kustom berbentuk tombol bulat yang diintegrasikan langsung secara harmonis dengan wadah *layer control*, menciptakan tampilan UI seluler yang super mulus, rapi, dan konsisten.
- **Enhanced GPX Processor Support**: Backend pemroses GPX kini mendukung format file `blokxxx.gpx` dengan deteksi tipe wilayah otomatis dan mekanisme "tanam data" ke dalam file GeoJSON utama.
- **Block-specific Unpaid WP Details**: Fitur detail Wajib Pajak kini mendukung filter per blok, memungkinkan admin melihat daftar tunggakan yang spesifik hanya untuk blok yang dipilih di peta.
- **Interactive GPX Naming Tutorial**: Penambahan section panduan tutorial penamaan file GPX pada halaman pengaturan peta untuk meminimalisir kesalahan pemetaan data wilayah.
- **Dashboard Leaderboard Optimization**: Leaderboard "Top Kolektor" kini diurutkan berdasarkan persentase capaian (%) alih-alih nilai nominal, memberikan penilaian performa yang lebih adil bagi petugas.

### Build & Production Readiness
- **Production Script Optimization**: `prisma generate` dipindahkan ke script `build`, sementara `start` kini langsung menjalankan `next start` agar startup produksi lebih cepat dan stabil.
- **Verification Scripts**: Penambahan script `typecheck` dan `verify` untuk menjalankan lint, TypeScript check, dan production build dalam satu alur verifikasi.
- **Lint Cleanup**: Seluruh warning lint yang tersisa dibersihkan, termasuk unused imports, `any` ringan, dependency `tahun` pada chart dashboard, dan preview gambar berbasis data URL.
- **Production Build Fix**: Error `useSearchParams()` nullable pada formulir publik diperbaiki sehingga `next build` kembali sukses.
- **Production Checklist**: Penambahan `docs/CHECKLIST_PRODUCTION.md` untuk panduan environment, proxy, upload, backup, dan verifikasi sebelum go-live.
- **README Ops Update**: README diperbarui agar checklist produksi ikut terdokumentasi resmi.
- **GIS Popup Layering Fix**: Perbaikan bug visual di mana popup detail wilayah pada peta tertutupi oleh kontrol navigasi dan legenda. Solusi melibatkan sinkronisasi *stacking context* dan optimasi `z-index`.
- **Blok Filter Feature**: Implementasi filter "Blok" yang diekstrak otomatis dari NOP. Pencarian menggunakan pola presisi (segment 5) untuk menghindari pencampuran data dengan nomor objek. Blok juga kini ditampilkan pada kolom Wilayah di tabel desktop dan mobile card.
- **Mobile Detail UI Polish**: Optimalisasi tampilan daftar Wajib Pajak pada perangkat mobile dengan penambahan *safe-area padding* dan *spacer* ekstra di akhir daftar agar data terakhir tidak terpotong.
- **Enhanced Mobile Filter Targets**: Peningkatan ukuran tombol filter, chip status, dan dropdown pada perangkat mobile untuk memenuhi standar aksesibilitas *touch target* yang lebih ergonomis.
- **WP Card Layout Fix**: Perbaikan bug visual pada kartu WP di mana data wilayah (Dusun/RT/RW) terpotong. Penyesuaian melibatkan sistem *wrapping* cerdas dan penghapusan teks redundan.
- **Pagination UI Streamlining**: Penyelarasan kontrol paginasi agar selalu tampil dalam satu baris horisontal di layar HP, meningkatkan efisiensi ruang dan kemudahan navigasi.
- **Hook Syntax Fix**: Perbaikan bug *syntax error* pada `useTaxFilters` hook yang menyebabkan aplikasi crash setelah pembaruan parameter filter.
- **Infrastructure Modernization (2026-05-14)**:
    - **Next.js 16 Upgrade**: Migrasi core dashboard ke Next.js 16 untuk optimasi performa Turbopack.
    - **React 19 & Compiler**: Update ke React 19.2.6 dengan dukungan awal React Compiler untuk otomatisasi memoization.
    - **TypeScript 6.0**: Peningkatan codebase ke TypeScript 6.0.3 untuk keamanan tipe data yang lebih baik.
    - **Prisma 7.8**: Update Prisma ke 7.8.0 untuk performa query SQLite yang lebih stabil.
    - **ESLint & Lucide Fix**: Penyesuaian versi ESLint dan Lucide-React untuk menjamin kompatibilitas plugin Next.js dan ketersediaan icon brand (Github).
    - **Expo SDK 55 (Mobile)**: Migrasi penuh PBB Mobile ke Expo SDK 55 dan React Native 0.85.3 untuk stabilitas aplikasi mobile jangka panjang.

### Bapenda Sync & Connectivity Resilience (2026-05-15)
- **Enhanced Request Headers**: Implementasi header browser lengkap (User-Agent, Accept-Language, etc) pada sinkronisasi Bapenda untuk meminimalisir deteksi bot dan pemblokiran akses.
- **SSL/TLS Compatibility**: Penambahan opsi bypass verifikasi sertifikat (`rejectUnauthorized: false`) untuk menjamin konektivitas ke server pemerintah yang mungkin memiliki konfigurasi SSL lama atau bermasalah.
- **Extended Connection Timeout**: Peningkatan timeout menjadi 20 detik guna mengakomodasi respon server pusat yang sering mengalami latensi tinggi di jam kerja.
- **Detailed Connectivity Diagnostics**: Pembaruan sistem pelaporan error yang kini mampu membedakan antara *Timeout*, *DNS Error*, *HTTP Status Error*, dan *Suspected IP Blocking* untuk mempermudah diagnosa teknis oleh admin.
- **Sync Request Logging**: Penambahan log server-side untuk setiap percobaan sinkronisasi guna meningkatkan transparansi aktivitas integrasi data luar.
- **Node.js Type Consistency**: Perbaikan `TSError` pada script `prisma/seed.ts` dengan penambahan referensi tipe Node.js global (`/// <reference types="node" />`) dan migrasi ke ESM imports untuk menjamin keberhasilan proses `postinstall` pada environment Linux/Armbian.
- **Global Type Definitions**: Pembaruan `tsconfig.json` dengan penyertaan tipe `"node"` secara eksplisit untuk menjamin pengenalan variabel global Node.js (`process`, `require`) di seluruh codebase.
- **Mobile Filter Resilience**: Perbaikan bug visual pada perangkat mobile di mana panel filter (Status Bayar, Kelengkapan) terpotong. Peningkatan `max-height` panel dari 600px ke 1000px dan penambahan sistem *truncation* serta *padding* ekstra memastikan seluruh kontrol filter tetap dapat diakses dan terlihat dengan jelas.

---

## v9.1 - 2026-04-27: Portal Publik & SPOP Standalone

Pembaruan besar pada portal publik dengan fokus pada kemandirian warga dalam pengajuan data melalui sistem formulir mandiri dan standarisasi desain antarmuka.

### Portal Publik & Layanan Mandiri
- **SPOP Sketch Insertion**: Implementasi fitur unggah gambar denah lokasi/peta pada formulir SPOP (Maks. 2MB). Gambar secara otomatis disisipkan ke dalam bingkai "SKET / DENAH" pada pratinjau dan dokumen cetak.
- **Popup Layout Fix**: Optimalisasi grid pada SPOP Dialog untuk memperbaiki tampilan baris RT/RW dan penempatan kotak denah agar lebih proporsional pada layar dialog.
- **Contextual Defaults**: Penyesuaian cerdas jenis transaksi; Default **Pemutakhiran** untuk versi Popup (basis NOP ada) dan **Perekaman** untuk versi Standalone (pendaftaran baru).
- **Branding Refinement**: Perubahan label layanan menjadi **SPOP / LSPOP** pada kartu beranda untuk kejelasan terminologi teknis bagi warga.
- **Search Results UI Consistency**: Penyelarasan warna tombol pada hasil pencarian (SPOP: Amber, Mutasi: Sky Blue) agar selaras dengan identitas visual di seluruh portal.
- **Form Cleanup**: Penghapusan *placeholder* yang tidak perlu pada isian No. Surat Keterangan untuk tampilan formulir yang lebih bersih.
- **Navbar Streamlining**: Penghapusan tautan "Pengajuan Baru" dari navigasi atas untuk menyederhanakan antarmuka dan memfokuskan navigasi melalui beranda.
- **Standalone SPOP/LSPOP Page**: Implementasi halaman mandiri `/spop` dengan sistem tanya jawab interaktif untuk pengajuan Mutasi, Koreksi, dan Perekaman data baru.
- **Standalone Pengajuan Baru**: Halaman mandiri `/pengajuan` untuk pendaftaran SPPT PBB Baru dengan formulir yang lebih lega dan fokus.
- **Dynamic NOP Validation**: Sistem validasi NOP cerdas yang bersifat opsional untuk Perekaman baru, namun wajib (minimal 13 digit) untuk Pemutakhiran dan Penghapusan.
- **Strict Form Sanitization**: Pengetatan batas karakter isian formulir (Nama: 21, Alamat: 21, Desa: 11, Kab: 8) sesuai standar fisik dokumen SPOP/LSPOP untuk akurasi cetak.
- **Unified Squircle UI**: Standarisasi seluruh elemen tombol publik menggunakan desain *Squircle* (`rounded-2xl`) untuk identitas visual yang lebih konsisten dan modern.
- **Mobile Navigation Polish**: Optimasi navbar mobile dengan ikon login minimalis dan logo desa yang terintegrasi dengan tautan beranda.
- **Hybrid Search Results**: Pengembalian fitur popup pada hasil pencarian NOP sementara tetap menyediakan akses ke halaman mandiri, memberikan fleksibilitas akses bagi warga.
- **Auto-fill Applicant Identity**: Sinkronisasi otomatis antara Nama Pemohon (Tahap 1) dan Nama Wajib Pajak (Tahap 2) pada form pengajuan SPPT baru untuk mempercepat input data.
- **Smart Vacant Land Flow**: Jalur navigasi cerdas pada form SPOP yang secara otomatis menyembunyikan tahap isian bangunan jika jenis tanah adalah "Tanah Kosong", lengkap dengan penyesuaian label tombol pratinjau.
- **Enhanced Form Guidance**: Penambahan *placeholder* informatif pada kolom Alamat/Jalan untuk memandu warga memberikan data lokasi yang lebih presisi.
- **Default Perekaman Transaction**: Penentuan "Perekaman Data Baru" sebagai opsi standar pada formulir SPOP untuk mempercepat proses pengisian bagi mayoritas warga.
- **Unified Brand Footer**: Integrasi ikon GitHub dan tautan repositori pada seluruh halaman layanan mandiri (`/spop` & `/pengajuan`) untuk konsistensi identitas digital proyek.

### PBB Mobile (Fitur Operasional)
- **Dynamic Action Footer**: Implementasi barisan tombol aksi di Detail WP (Sengketa, Tdk Terbit, Tandai Lunas, Batal Lunas) yang menyederhanakan pembaruan status data langsung dari lapangan.
- **EPAY Jombang Integration**: Fitur "Bayar Online" yang secara otomatis mengecek status ke Bapenda pusat dan mengarahkan petugas/WP ke portal EPAY Jombang dengan NOP terisi otomatis.
- **Interactive Notifications**: Penarikan notifikasi pemindahan alokasi kini dilengkapi tombol aksi (Terima/Tolak) yang memicu pembaruan status alokasi secara instan.
- **Premium Feedback Modals**: Penggantian alert sistem dengan *Custom Status Modal* (High-Fidelity) untuk memberikan umpan balik sukses/gagal yang lebih seragam dan modern.
- **Logout Protection**: Penambahan dialog konfirmasi keluar sesi untuk menghindari penghentian sesi petugas secara tidak sengaja.
- **Village Dynamic Branding**: Penampilan nama desa secara dinamis pada footer halaman login (Contoh: PBB Mobile Desa Balongbesuk).

### Core Backend & Logics
- **Taxpayer Status API**: Endpoint baru `/api/mobile/officer/taxpayers/status` dengan penambahan logika *Audit Log* otomatis untuk setiap pembaruan status data.
- **Transfer Response API**: Pembaruan sistem penanganan transfer data dengan sinkronisasi status alokasi real-time.
- **Advanced Activity Tracking**: Perbaikan algoritma penarikan log pada Dashboard API yang kini mencakup seluruh spektrum aktivitas petugas (Update Status, Transfer, Sinkronisasi).
- **Server Session Fix**: Pembaruan parameter `userId` pada pemanggilan *logging* server-side untuk mencegah *hang* saat pengiriman data dari platform mobile.

### UI/UX Polish
- **Rebranding Update**: Pembaruan teks label login dan identitas utama menjadi **PBB Mobile** untuk kejelasan fungsi sebagai alat operasional lapangan.
- **Layout Overlap Fix**: Optimalisasi *bottom padding* dan *safe area* pada layar detail untuk memastikan semua elemen interaktif dapat diakses dengan nyaman.

### Security Hardening & Maintenance
- **XSS Protection (DOMPurify)**: Implementasi pembersihan HTML (*HTML Sanitization*) menyeluruh menggunakan library `dompurify` pada seluruh fitur cetak dokumen publik (SPPT Baru, SPOP/LSPOP, dan Mutasi).
- **GitHub Security Alignment**: Penyinkronan kode dengan rekomendasi keamanan *GitHub Advanced Security (CodeQL)* untuk mencegah celah injeksi kode melalui input formulir warga.
- **Build Optimization**: Perbaikan kesalahan deklarasi variabel ganda dan inkonsistensi tipe data (*TypeScript Type Mismatch*) pada formulir publik untuk menjamin kelancaran proses *production build*.
- **Robust Dependency Management**: Penambahan library keamanan industri (`dompurify`) ke dalam dependensi inti proyek.

---


## v9.0 - 2026-04-16: PBB Mobile Excellence

Pembaruan besar pada ekosistem mobile yang mentransformasi PBB Manager menjadi alat operasional lapangan yang tangguh, cepat, dan modern.

### PBB Manager Mobile (Petugas)
- **Modern UI Redesign**: Redesain total antarmuka petugas dan halaman login menggunakan tema *Premium Light Mode* yang bersih, profesional, dan seragam dengan dashboard utama.
- **Taxpayer Lazy Load (Paging)**: Implementasi sistem pemuatan bertahap (pagination) pada daftar Wajib Pajak untuk memastikan aplikasi tetap responsif saat menangani ribuan data.
- **Billing History Timeline**: Fitur baru untuk melihat seluruh riwayat aktivitas penagihan petugas dalam format garis waktu (*timeline*) yang informatif.
- **Smart Notification System**: Penambahan ikon lonceng dengan *badge* notifikasi real-time untuk memantau pengumuman sistem dan permintaan transfer data.
- **Enhanced Search Experience**: Integrasi mekanisme *debounce* pada pencarian daftar WP untuk pencarian yang lebih instan tanpa membebani server.
- **Performance Card Update**: Visualisasi progres realisasi penagihan per petugas dengan progress bar dan statistik nominal (Rupiah) yang presisi.

### Backend & API Integration
- **Officer Analytics API**: Endpoint baru `/api/mobile/officer/dashboard` yang menyediakan statistik performa individu petugas (Target vs Terkumpul).
- **Paginated Taxpayers API**: Endpoint baru `/api/mobile/officer/taxpayers` dengan dukungan parameter `page` dan `limit` untuk optimasi bandwidth.
- **Activity Logs API**: Endpoint `/api/mobile/officer/logs` untuk penarikan riwayat transaksi digital yang tersaring khusus per petugas.
- **Notification Engine**: Infrastruktur backend untuk pengelolaan status baca (*mark as read*) dan distribusi notifikasi sistem.

### Infrastruktur & Branding
- **Project Rebranding**: Sinkronisasi identitas proyek menjadi **PBB Manager** dengan fokus keunggulan pada platform **PBB Mobile**.
- **EAS Build Ready**: Penambahan konfigurasi `eas.json` dan `app.json` (Android Package) untuk mendukung pembuatan file APK secara instan melalui Expo Application Services.
- **Documentation Audit**: Pembaruan menyeluruh pada `README.md` untuk merefleksikan fitur-fitur baru v9.0 dan panduan build aplikasi.

---

## v8.2 - 2026-04-06: Experience & Archive Polish

### Pencarian & Akurasi Data
- **Smart NOP Search Engine**: Optimasi mesin pencari NOP yang kini otomatis mengenali variasi format (angka polos, titik, maupun strip) di seluruh platform Admin dan Portal Publik.
- **Sanitized Search Input**: Pembatasan input pencarian maksimal 30 karakter dan pembersihan otomatis karakter spesial untuk menjaga integritas query database.
- **Riwayat Pencarian (Recent Searches)**: Implementasi penyimpanan 3 riwayat pencarian terakhir di perangkat warga untuk akses cepat data SPPT (Local Storage).
- **Debounce Optimization**: Peningkatan responsivitas pencarian pada popup peta dengan sistem *debounce* yang lebih halus.

### Manajemen Arsip Digital v2.1
- **Advanced PDF Viewer**: Penambahan fitur **Cetak (Print)** dan **Download** langsung dari jendela pratinjau arsip digital, baik di Detail Pajak maupun Kelola Arsip.
- **Real-time Restoration Progress**: Pembaruan fitur *Restore Backup* yang kini menampilkan jumlah file yang sedang diekstrak dan disusun secara riil (streaming), bukan sekadar persentase simulasi.
- **Upload Feedback**: Penambahan indikator jumlah file yang sedang diproses saat melakukan *Manual Upload* massal.
- *   **Z-Index Correction**: Perbaikan bug visual di mana viewer PDF tampil di belakang dialog detail pada dashboard admin.

... (sisanya tetap sama)
