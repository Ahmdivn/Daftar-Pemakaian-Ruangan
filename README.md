# SIPERU · Sistem Pemakaian Ruangan

Aplikasi manajemen daftar pemakaian ruangan (Auditorium, Sonokeling, Rimbawan 1, Rimbawan 2)
dengan Vue.js 2 (Component dan Template). Tampilan mengikuti proyek SITTA (tema kertas hangat, biru tua, aksen kunyit).

## Menjalankan
Buka `index.html` langsung di browser. Tidak perlu server karena template ditulis di dalam `index.html`.
(Font Google memerlukan internet; tanpa internet, font cadangan sistem dipakai.)

## Login
- Nama pengguna: `admin`
- Kata sandi: `admin123`

## Fitur
- Halaman login (sesi tersimpan selama tab terbuka; tombol Keluar tersedia)
- Tabel pemakaian: Ruangan, Tanggal (tanggal-bulan-tahun dalam satu kolom), Nama Instansi, Nomor Telepon, Surat Bukti Pemakaian (gambar)
- Tambah, edit, hapus (dengan konfirmasi), cari, filter ruangan, dan urutkan
- Unggah gambar surat bukti dari formulir atau langsung dari tabel; klik gambar untuk memperbesar
- Data dan gambar tersimpan di localStorage browser (gambar otomatis diperkecil)

## Struktur
```
index.html            halaman + template komponen
assets/css/style.css  gaya (dasar dari SITTA + tambahan login/unggah)
assets/img/           logo Manggala Wanabakti dan favicon
js/filters.js         filter tanggalIndo
js/services/api.js    akun, penyimpanan, validasi, pemrosesan gambar
js/components/        app-modal, login-form, room-form, room-table
js/app.js             root Vue (status login dan data)
```
