# SIPERU · Sistem Pemakaian Ruangan

Aplikasi manajemen daftar pemakaian ruangan (Auditorium, Sonokeling, Rimbawan 1, Rimbawan 2)
dengan Vue.js 2 (Component dan Template). Data disimpan di **Google Sheets**, gambar surat bukti
di **Google Drive**, melalui backend **Google Apps Script** (folder `gas/`).

## Menjalankan
Buka `index.html` di browser, atau lewat GitHub Pages (branch `gh-pages`).
Perlu koneksi internet karena data diambil dari Google Sheets.

## Login & akun
Akun dikelola di sheet **Akun** pada spreadsheet "SIPERU Database"
(kolom `username | nama | password | salt | hash`), dan diperiksa di server (Apps Script).
- **Tambah akun:** isi `username`, `nama`, dan `password` pada baris baru.
- **Reset sandi:** ketik sandi baru di kolom `password` (sesi akun itu langsung berakhir).
- **Cabut akses:** hapus barisnya.

Saat sandi dari kolom `password` dipakai login pertama kali, script menggantinya dengan
`salt` + `hash` (SHA-256) dan mengosongkan kolom `password`. Jangan ubah kolom `salt`/`hash` manual.

## Fitur
- Login dengan sesi berbatas waktu (6 jam), tombol Keluar
- Tabel pemakaian: Ruangan, Tanggal, Nama Instansi, Nomor Telepon, Surat Bukti Pemakaian (gambar)
- Tambah, edit, hapus (dengan konfirmasi), cari, filter ruangan, urutkan, muat ulang
- Unggah gambar surat bukti dari formulir atau langsung dari tabel; klik gambar untuk melihat ukuran asli
- Data tersimpan di Google Sheets, dapat dibuka dan diekspor langsung dari spreadsheet

## Struktur
```
index.html            halaman + template komponen
assets/css/style.css  gaya
assets/img/           logo Manggala Wanabakti dan favicon
js/config.js          alamat Web App Apps Script
js/filters.js         filter tanggalIndo
js/services/api.js    komunikasi server, validasi, pemrosesan gambar
js/components/        app-modal, login-form, room-form, room-table
js/app.js             root Vue (status login dan data)
gas/Code.js           backend Apps Script (Sheets + Drive + sesi login)
gas/appsscript.json   manifest Apps Script (Web App, izin)
```

## Backend (Google Apps Script)
- Spreadsheet "SIPERU Database", sheet `Pemakaian`; gambar di folder Drive `SIPERU - Surat Bukti` (privat).
- Kode dikelola dengan [clasp](https://github.com/google/clasp) (`.clasp.json` lokal, tidak di Git).
- Mengubah backend: edit `gas/Code.js`, lalu
  ```
  clasp push
  clasp deploy -i <deploymentId>     # memperbarui Web App tanpa mengganti alamat
  ```
