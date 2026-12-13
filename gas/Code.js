'use strict';

/**
 * SIPERU · Backend Google Apps Script
 * Database : sheet "Pemakaian" pada spreadsheet tempat script ini terikat.
 * Gambar   : folder Google Drive privat "SIPERU - Surat Bukti".
 * Akses    : Web App; setiap permintaan (kecuali login) wajib membawa token sesi.
 *
 * Akun    : sheet "Akun" (username | nama | password | salt | hash | peran).
 *           Dikelola admin dari menu "Akun" di aplikasi. Bisa juga langsung di sheet: ketik sandi di kolom
 *           "password"; saat login pertama kali script menggantinya dengan salt + hash (SHA-256).
 *           peran: "admin" (boleh kelola akun) atau "pengguna". Menghapus baris = mencabut akses.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * PANDUAN · gas/Code.js — BACKEND (sisi server)
 * ═══════════════════════════════════════════════════════════════════════════
 * Apa itu Google Apps Script? JavaScript yang berjalan di server Google, dengan
 * akses bawaan ke Sheets (SpreadsheetApp), Drive (DriveApp), dll. Gratis, tanpa
 * menyewa server. Kode ini "terikat" (bound) ke spreadsheet "SIPERU Database".
 *
 * Apa itu Web App? Script yang di-"deploy" sehingga punya alamat URL. Setiap
 * kali frontend mengirim POST ke URL itu, Google menjalankan fungsi doPost(e).
 * Pengaturan deploy (lihat appsscript.json):
 *   executeAs USER_DEPLOYING → script berjalan atas nama pemilik spreadsheet,
 *                               jadi pengguna aplikasi tidak perlu akun Google.
 *   access ANYONE_ANONYMOUS  → siapa pun boleh memanggil URL, karena itu
 *                               SEMUA pemeriksaan keamanan ada di kode ini.
 *
 * Spreadsheet sebagai database:
 *   sheet "Pemakaian" = tabel data (1 baris = 1 pemakaian, baris 1 = judul kolom)
 *   sheet "Akun"      = tabel pengguna
 *   kolom `id`        = "primary key": penanda unik tiap baris, dipakai untuk
 *                       mencari baris yang akan diedit/dihapus.
 *
 * Alur setiap permintaan:
 *   doPost → baca JSON → (bukan login?) cekSesi_ → cek peran bila perlu →
 *   jalankan aksi → kirim balik JSON { ok, ... }
 *
 * Konvensi: fungsi yang namanya diakhiri "_" (misal login_) adalah fungsi
 * "privat" Apps Script: tidak muncul di menu Run editor dan tidak bisa
 * dipanggil langsung dari luar.
 *
 * Mengubah kode ini: edit di VS Code → `clasp push` (unggah ke Google) →
 * `clasp deploy -i <id>` (terbitkan versi baru di URL yang sama). Lihat README.md.
 */

const NAMA_SHEET = 'Pemakaian';
const SHEET_AKUN = 'Akun';
const KOLOM_AKUN = ['username', 'nama', 'password', 'salt', 'hash', 'peran'];
const PERAN = ['admin', 'pengguna'];
const MIN_SANDI = 8;
const KOLOM = ['id', 'ruangan', 'tanggal', 'instansi', 'telepon', 'suratId', 'thumb', 'dibuat', 'diubah'];
const RUANGAN = ['Auditorium', 'Sonokeling', 'Rimbawan 1', 'Rimbawan 2'];
const NAMA_FOLDER = 'SIPERU - Surat Bukti';
const UMUR_SESI = 6 * 60 * 60;          // detik (batas CacheService: 6 jam)
const BATAS_GAGAL_LOGIN = 10;           // per 15 menit
const MAKS_GAMBAR = 4 * 1024 * 1024;    // byte setelah diperkecil di browser
const MAKS_THUMB = 45000;               // karakter (batas sel Sheets 50.000)

// PANDUAN: konstanta di atas = "angka ajaib" yang diberi nama. Lebih mudah dibaca
// (UMUR_SESI daripada 21600) dan cukup diubah di satu tempat.

// ---------------- Pintu masuk Web App ----------------

// PANDUAN: doGet dijalankan bila URL dibuka di browser (permintaan GET).
// Di sini hanya untuk mengecek "server hidup?". Data tidak pernah dikirim lewat GET.
function doGet() {
  return jsonKeluar({ ok: true, layanan: 'SIPERU API', pesan: 'Backend aktif. Gunakan aplikasi SIPERU untuk mengakses data.' });
}

// PANDUAN: doPost = "router". Semua permintaan masuk lewat sini; `aksi`
// menentukan fungsi mana yang dijalankan (switch-case).
// Perhatikan urutannya: login boleh tanpa token; SEMUA aksi lain melewati
// cekSesi_ lebih dulu. Aksi akun* juga melewati wajibAdmin_.
// try/catch membungkus semuanya: error apa pun diubah menjadi jawaban
// { ok: false, pesan } yang rapi, jadi frontend tidak menerima halaman error mentah.
function doPost(e) {
  try {
    const masukan = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const aksi = String(masukan.aksi || '');
    if (aksi === 'login') return jsonKeluar(login_(masukan));

    const sesi = cekSesi_(masukan.token);
    switch (aksi) {
      case 'sesi':   return jsonKeluar({ ok: true, pengguna: sesi });
      case 'daftar': return jsonKeluar({ ok: true, data: daftar_() });
      case 'simpan': return jsonKeluar({ ok: true, data: denganKunci_(() => simpan_(masukan)) });
      case 'hapus':  return jsonKeluar({ ok: true, data: denganKunci_(() => hapus_(masukan.id)) });
      case 'gambar': return jsonKeluar({ ok: true, data: gambar_(masukan.id) });
      case 'gantiSandi': return jsonKeluar({ ok: true, data: denganKunci_(() => gantiSandi_(sesi, masukan)) });
      case 'akunDaftar': wajibAdmin_(sesi); return jsonKeluar({ ok: true, data: akunDaftar_() });
      case 'akunSimpan': wajibAdmin_(sesi); return jsonKeluar({ ok: true, data: denganKunci_(() => akunSimpan_(sesi, masukan)) });
      case 'akunHapus':  wajibAdmin_(sesi); return jsonKeluar({ ok: true, data: denganKunci_(() => akunHapus_(sesi, masukan.username)) });
      case 'logout':
        CacheService.getScriptCache().remove('sesi_' + masukan.token);
        return jsonKeluar({ ok: true });
      default: throw galat_('AKSI', 'Aksi tidak dikenal.');
    }
  } catch (err) {
    return jsonKeluar({ ok: false, kode: err.kode || 'SERVER', pesan: err.kode ? err.message : 'Terjadi kesalahan di server: ' + err.message });
  }
}

// ---------------- Login & sesi ----------------

// PANDUAN: alur login di server
//  1. Batasi percobaan: maks. 10 kali gagal per 15 menit per username,
//     untuk menahan "brute force" (menebak sandi berulang-ulang secara otomatis).
//  2. Cari akun, lalu cocokkan sandi dengan HASH-nya (lihat hashSandi_).
//  3. Buat token acak, simpan di CacheService (memori sementara milik script,
//     otomatis hilang setelah UMUR_SESI), lalu kirim ke frontend.
// "versi" = hash sandi saat login. Bila sandi diganti/di-reset, hash berubah,
// sehingga token lama otomatis tidak berlaku lagi (lihat cekSesi_).
function login_(m) {
  const cache = CacheService.getScriptCache();
  const username = String(m.username || '').trim();
  const kunciGagal = 'gagal_login_' + username.toLowerCase().slice(0, 100);
  const gagal = Number(cache.get(kunciGagal) || 0);
  if (gagal >= BATAS_GAGAL_LOGIN) throw galat_('TERKUNCI', 'Terlalu banyak percobaan login untuk akun ini. Coba lagi 15 menit lagi.');

  const sandi = String(m.password || '');
  const akun = cariAkun_(username);
  let cocok = false;
  if (akun && sandi) {
    if (akun.password) {
      // Sandi baru / reset: cocokkan teks biasa, lalu ganti dengan hash.
      cocok = akun.password === sandi;
      if (cocok) {
        akun.hash = denganKunci_(() => simpanHashAkun_(akun.baris, sandi));
        akun.salt = 'baru';
      }
    } else if (akun.salt && akun.hash) {
      cocok = hashSandi_(akun.salt, sandi) === akun.hash;
    }
  }
  if (!cocok) {
    cache.put(kunciGagal, String(gagal + 1), 15 * 60);
    throw galat_('LOGIN', 'Nama pengguna atau kata sandi salah.');
  }
  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  const pengguna = { username: akun.username, nama: akun.nama || akun.username, peran: akun.peran };
  cache.put('sesi_' + token, JSON.stringify({ username: akun.username, versi: akun.hash }), UMUR_SESI);
  return { ok: true, token: token, pengguna: pengguna };
}

function cekSesi_(token) {
  if (!token || typeof token !== 'string') throw galat_('SESI', 'Sesi berakhir. Silakan masuk kembali.');
  const isi = CacheService.getScriptCache().get('sesi_' + token);
  if (!isi) throw galat_('SESI', 'Sesi berakhir. Silakan masuk kembali.');
  const sesi = JSON.parse(isi);
  // Akun dihapus atau sandinya di-reset di sheet -> sesi lama tidak berlaku lagi.
  const akun = cariAkun_(sesi.username);
  if (!akun || akun.password || (sesi.versi && akun.hash !== sesi.versi)) {
    CacheService.getScriptCache().remove('sesi_' + token);
    throw galat_('SESI', 'Akses akun telah berubah. Silakan masuk kembali.');
  }
  return { username: akun.username, nama: akun.nama || akun.username, peran: akun.peran, token: token };
}

// PANDUAN: pemeriksaan OTORISASI di server. Walaupun tombol "Akun" disembunyikan
// dari non-admin di frontend, orang bisa saja mengirim permintaan langsung ke URL
// ini. Baris inilah yang benar-benar menolaknya.
function wajibAdmin_(sesi) {
  if (sesi.peran !== 'admin') throw galat_('AKSES', 'Hanya admin yang boleh mengelola akun.');
}

// ---------------- Kelola akun ----------------

function semuaAkun_() {
  const sheet = ambilSheetAkun_();
  const n = sheet.getLastRow() - 1;
  if (n < 1) return [];
  return sheet.getRange(2, 1, n, KOLOM_AKUN.length).getDisplayValues()
    .map((r, i) => ({
      baris: i + 2, username: r[0].trim(), nama: r[1].trim(), password: r[2], salt: r[3], hash: r[4],
      peran: r[5].trim().toLowerCase() === 'admin' ? 'admin' : 'pengguna'
    }))
    .filter(a => a.username);
}

function cariAkun_(username) {
  username = String(username || '').trim().toLowerCase();
  if (!username) return null;
  return semuaAkun_().find(a => a.username.toLowerCase() === username) || null;
}

function akunDaftar_() {
  return semuaAkun_().map(a => ({ username: a.username, nama: a.nama, peran: a.peran }));
}

// m: { baru: true|false, username, nama, peran, password? } (password wajib untuk akun baru)
function akunSimpan_(sesi, m) {
  const username = String(m.username || '').trim();
  const nama = String(m.nama || '').trim();
  const peran = PERAN.indexOf(m.peran) === -1 ? 'pengguna' : m.peran;
  const sandi = String(m.password || '');
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(username)) throw galat_('VALIDASI', 'Username 3–30 karakter: huruf, angka, titik, garis bawah, atau tanda minus.');
  if (!nama || nama.length > 80) throw galat_('VALIDASI', 'Nama wajib diisi (maks. 80 karakter).');
  if (sandi) validasiSandi_(sandi);

  const sheet = ambilSheetAkun_();
  const akun = cariAkun_(username);
  if (m.baru) {
    if (akun) throw galat_('VALIDASI', 'Username "' + username + '" sudah dipakai.');
    if (!sandi) throw galat_('VALIDASI', 'Kata sandi awal wajib diisi.');
    const salt = Utilities.getUuid().replace(/-/g, '');
    sheet.appendRow([teksAman_(username), teksAman_(nama), '', salt, hashSandi_(salt, sandi), peran]);
  } else {
    if (!akun) throw galat_('TIDAK_ADA', 'Akun tidak ditemukan.');
    if (akun.username.toLowerCase() === sesi.username.toLowerCase() && peran !== 'admin') {
      throw galat_('VALIDASI', 'Anda tidak bisa menurunkan peran akun Anda sendiri.');
    }
    sheet.getRange(akun.baris, 2).setValue(teksAman_(nama));
    sheet.getRange(akun.baris, 6).setValue(peran);
    if (sandi) {
      const salt = Utilities.getUuid().replace(/-/g, '');
      sheet.getRange(akun.baris, 3, 1, 3).setValues([['', salt, hashSandi_(salt, sandi)]]);
    }
  }
  return { username: username, nama: nama, peran: peran };
}

function akunHapus_(sesi, username) {
  const akun = cariAkun_(username);
  if (!akun) throw galat_('TIDAK_ADA', 'Akun tidak ditemukan.');
  if (akun.username.toLowerCase() === sesi.username.toLowerCase()) throw galat_('VALIDASI', 'Anda tidak bisa menghapus akun Anda sendiri.');
  ambilSheetAkun_().deleteRow(akun.baris);
  return { username: akun.username };
}

// Pengguna mengganti sandinya sendiri. Sesi saat ini tetap berlaku; sesi lain akun itu berakhir.
function gantiSandi_(sesi, m) {
  const akun = cariAkun_(sesi.username);
  const lama = String(m.lama || '');
  const baru = String(m.baru || '');
  const lamaCocok = akun.password ? akun.password === lama : hashSandi_(akun.salt, lama) === akun.hash;
  if (!lamaCocok) throw galat_('VALIDASI', 'Kata sandi lama salah.');
  validasiSandi_(baru);
  const hash = simpanHashAkun_(akun.baris, baru);
  CacheService.getScriptCache().put('sesi_' + sesi.token, JSON.stringify({ username: akun.username, versi: hash }), UMUR_SESI);
  return { ok: true };
}

function validasiSandi_(sandi) {
  if (sandi.length < MIN_SANDI || sandi.length > 100) throw galat_('VALIDASI', 'Kata sandi minimal ' + MIN_SANDI + ' karakter.');
}

// PANDUAN: "formula injection". Bila seseorang menulis nama instansi
// "=HYPERLINK(...)" dan disimpan apa adanya, Sheets akan MENJALANKANNYA sebagai
// rumus. Awalan tanda kutip satu (') memaksa Sheets menyimpannya sebagai teks
// biasa. Ini juga membuat "+62 812..." tidak dianggap angka/rumus.
function teksAman_(v) {
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

// ---------------- Sheet Akun ----------------

function simpanHashAkun_(baris, sandi) {
  const salt = Utilities.getUuid().replace(/-/g, '');
  const hash = hashSandi_(salt, sandi);
  ambilSheetAkun_().getRange(baris, 3, 1, 3).setValues([['', salt, hash]]);
  return hash;
}

function ambilSheetAkun_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_AKUN);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_AKUN);
    sheet.setFrozenRows(1);
    sheet.getRange('C1').setNote('Tambah akun / reset sandi: ketik sandi di kolom ini. Saat dipakai login pertama kali, ' +
      'sandi otomatis diganti dengan salt + hash dan kolom ini dikosongkan. Hapus baris untuk mencabut akses.');
  }
  // Pastikan semua kolom ada (migrasi: kolom "peran" ditambahkan belakangan).
  if (sheet.getRange(1, KOLOM_AKUN.length).getDisplayValue() !== KOLOM_AKUN[KOLOM_AKUN.length - 1]) {
    sheet.getRange(1, 1, sheet.getMaxRows(), KOLOM_AKUN.length).setNumberFormat('@');
    sheet.getRange(1, 1, 1, KOLOM_AKUN.length).setValues([KOLOM_AKUN]).setFontWeight('bold').setBackground('#1f3a5f').setFontColor('#ffffff');
    sheet.setColumnWidths(1, 3, 160);
    sheet.setColumnWidths(4, 2, 120);
    const n = sheet.getLastRow() - 1;
    if (n > 0) {
      // Akun yang sudah ada sebelum ada kolom peran: "admin" tetap admin, lainnya pengguna.
      const nama = sheet.getRange(2, 1, n, 1).getDisplayValues();
      sheet.getRange(2, KOLOM_AKUN.length, n, 1).setValues(nama.map(r => [r[0].trim().toLowerCase() === 'admin' ? 'admin' : 'pengguna']));
    }
  }
  return sheet;
}

// PANDUAN: HASH & SALT, cara menyimpan kata sandi dengan benar
//  - Kata sandi TIDAK PERNAH disimpan apa adanya. Yang disimpan adalah HASH:
//    hasil fungsi satu arah SHA-256. "rahasia123" → "a1f9...e4" (64 karakter).
//    Dari hash, sandi asli tidak bisa dikembalikan. Saat login, sandi yang
//    diketik di-hash lagi lalu dibandingkan dengan hash tersimpan.
//  - SALT = teks acak yang berbeda untuk setiap akun, digabung dengan sandi
//    sebelum di-hash. Tanpa salt, dua orang dengan sandi sama akan punya hash
//    sama, dan penyerang bisa memakai tabel hash siap pakai ("rainbow table").
//  - Akibatnya: bahkan pemilik spreadsheet pun tidak bisa melihat sandi
//    pengguna. Bila lupa, solusinya RESET (buat sandi baru), bukan "lihat".
// (Catatan lanjutan: untuk sistem besar, standar industri memakai algoritma
//  yang sengaja lambat seperti bcrypt/argon2; SHA-256 + salt sudah memadai
//  untuk aplikasi internal kecil dengan batas percobaan login.)
function hashSandi_(salt, sandi) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + sandi, Utilities.Charset.UTF_8);
  return bytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

// ---------------- Data ----------------

// PANDUAN: membaca Sheets secara efisien. Satu panggilan getRange(...).getDisplayValues()
// mengambil SELURUH tabel sekaligus sebagai array 2 dimensi [baris][kolom].
// Jauh lebih cepat daripada membaca sel satu per satu (setiap panggilan ke
// Sheets memakan waktu). getDisplayValues = nilai seperti yang terlihat di
// layar (teks), sehingga "0812..." tidak berubah jadi angka 812...
function daftar_() {
  const sheet = ambilSheet_();
  const n = sheet.getLastRow() - 1;
  if (n < 1) return [];
  return sheet.getRange(2, 1, n, KOLOM.length).getDisplayValues()
    .filter(baris => baris[0])
    .map(barisKeObjek_);
}

// PANDUAN: satu fungsi untuk tambah & edit ("upsert" = update or insert).
// Ada id → cari barisnya lalu timpa. Tidak ada → buat id baru (UUID, kode acak
// unik) lalu tambahkan baris (appendRow). Kolom dibuat/diubah dicatat otomatis
// sebagai jejak (audit trail) kapan data dibuat dan terakhir diubah.
// Gambar lama dibuang ke Sampah Drive saat diganti/dihapus agar Drive tidak penuh sampah.
function simpan_(m) {
  const item = validasi_(m.item || {});
  const sheet = ambilSheet_();
  const sekarang = new Date().toISOString();
  let nomorBaris = item.id ? cariBaris_(sheet, item.id) : 0;
  if (item.id && !nomorBaris) throw galat_('TIDAK_ADA', 'Data tidak ditemukan. Mungkin sudah dihapus oleh pengguna lain.');

  let lama = null;
  if (nomorBaris) lama = barisKeObjek_(sheet.getRange(nomorBaris, 1, 1, KOLOM.length).getDisplayValues()[0]);
  else item.id = 'r-' + Utilities.getUuid().slice(0, 13);

  let suratId = lama ? lama.suratId : '';
  let thumb = lama ? lama.thumb : '';
  const surat = m.surat || { aksi: 'tetap' };
  if (surat.aksi === 'ganti') {
    if (suratId) buangBerkas_(suratId);
    suratId = simpanGambar_(surat.data, item);
    thumb = validasiThumb_(surat.thumb);
  } else if (surat.aksi === 'hapus') {
    if (suratId) buangBerkas_(suratId);
    suratId = '';
    thumb = '';
  }

  const baris = [item.id, item.ruangan, item.tanggal, item.instansi, item.telepon, suratId, thumb,
    lama ? lama.dibuat : sekarang, sekarang];
  // Awalan ' membuat Sheets menyimpan teks apa adanya (mencegah formula injection, "+62..." tetap teks).
  const untukSheet = baris.map(v => (/^[=+\-@]/.test(v) ? "'" + v : v));
  if (nomorBaris) sheet.getRange(nomorBaris, 1, 1, KOLOM.length).setValues([untukSheet]);
  else sheet.appendRow(untukSheet);
  return barisKeObjek_(baris);
}

function hapus_(id) {
  const sheet = ambilSheet_();
  const nomorBaris = cariBaris_(sheet, String(id || ''));
  if (!nomorBaris) throw galat_('TIDAK_ADA', 'Data tidak ditemukan. Mungkin sudah dihapus.');
  const suratId = sheet.getRange(nomorBaris, KOLOM.indexOf('suratId') + 1).getDisplayValue();
  if (suratId) buangBerkas_(suratId);
  sheet.deleteRow(nomorBaris);
  return { id: id };
}

function gambar_(id) {
  const sheet = ambilSheet_();
  const nomorBaris = cariBaris_(sheet, String(id || ''));
  if (!nomorBaris) throw galat_('TIDAK_ADA', 'Data tidak ditemukan.');
  const suratId = sheet.getRange(nomorBaris, KOLOM.indexOf('suratId') + 1).getDisplayValue();
  if (!suratId) throw galat_('TIDAK_ADA', 'Surat bukti belum diunggah.');
  const blob = DriveApp.getFileById(suratId).getBlob();
  return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
}

// ---------------- Validasi ----------------

// PANDUAN: validasi di SERVER, garis pertahanan terakhir. Aturannya sama dengan
// di frontend (room-form.js), tetapi di sini tidak bisa dilewati. Semua nilai
// dipaksa jadi String dan di-trim (buang spasi di ujung) sebelum diperiksa.
// Cek tanggal memakai trik: buat Date dari angkanya, lalu pastikan bulan & hari
// tidak "bergeser". 2026-02-31 akan menjadi 3 Maret, jadi ketahuan tidak valid.
function validasi_(i) {
  const item = {
    id: String(i.id || '').trim(),
    ruangan: String(i.ruangan || '').trim(),
    tanggal: String(i.tanggal || '').trim(),
    instansi: String(i.instansi || '').trim(),
    telepon: String(i.telepon || '').trim().replace(/\s+/g, ' ')
  };
  if (RUANGAN.indexOf(item.ruangan) === -1) throw galat_('VALIDASI', 'Ruangan tidak valid.');
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(item.tanggal);
  const d = t && new Date(Number(t[1]), Number(t[2]) - 1, Number(t[3]));
  if (!t || d.getMonth() + 1 !== Number(t[2]) || d.getDate() !== Number(t[3])) throw galat_('VALIDASI', 'Tanggal tidak valid.');
  if (!item.instansi || item.instansi.length > 100) throw galat_('VALIDASI', 'Nama instansi wajib diisi (maks. 100 karakter).');
  if (!/^(\+62|62|0)\d{8,13}$/.test(item.telepon.replace(/[\s\-().]/g, ''))) throw galat_('VALIDASI', 'Nomor telepon tidak valid.');
  return item;
}

function validasiThumb_(thumb) {
  thumb = String(thumb || '');
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(thumb) || thumb.length > MAKS_THUMB) return '';
  return thumb;
}

// ---------------- Drive ----------------

// PANDUAN: kebalikan dari bacaGambar di frontend. Data URL base64 dipecah dengan
// regex: bagian jenis (image/jpeg) dan isi base64, lalu di-decode menjadi byte
// dan disimpan sebagai file di folder Drive. Yang dicatat di sheet hanya ID
// file-nya (suratId), bukan gambarnya, karena satu sel Sheets maks. 50.000 karakter.
// Folder Drive bersifat privat: gambar hanya bisa diambil lewat aksi "gambar"
// (yang wajib login), bukan lewat link publik.
function simpanGambar_(dataUrl, item) {
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw galat_('VALIDASI', 'Format gambar tidak valid.');
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > MAKS_GAMBAR) throw galat_('VALIDASI', 'Ukuran gambar terlalu besar.');
  const ext = m[1].split('/')[1].replace('jpeg', 'jpg');
  const nama = [item.tanggal, item.ruangan, item.instansi].join(' - ').replace(/[\\/:*?"<>|]/g, '') + '.' + ext;
  return ambilFolder_().createFile(Utilities.newBlob(bytes, m[1], nama)).getId();
}

function buangBerkas_(id) {
  try { DriveApp.getFileById(id).setTrashed(true); } catch (err) { /* berkas sudah tidak ada */ }
}

// PANDUAN: PropertiesService = penyimpanan kecil "kunci → nilai" milik script
// (seperti pengaturan). ID folder disimpan di sana setelah folder dibuat pertama
// kali, jadi script tidak membuat folder baru setiap dipanggil.
function ambilFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FOLDER_ID');
  if (id) {
    try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (err) { /* buat baru */ }
  }
  const folder = DriveApp.createFolder(NAMA_FOLDER);
  props.setProperty('FOLDER_ID', folder.getId());
  return folder;
}

// ---------------- Sheet ----------------

// PANDUAN: pola "ambil atau buat" (get-or-create). Bila sheet belum ada (pertama
// kali, atau terhapus), dibuat otomatis lengkap dengan judul kolom. Format '@' =
// "teks biasa", supaya Sheets tidak "membantu" mengubah 0812... jadi angka atau
// "2026-12-15" jadi format tanggal lokal.
function ambilSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(NAMA_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(NAMA_SHEET, 0);
    sheet.getRange(1, 1, 1, KOLOM.length).setValues([KOLOM]).setFontWeight('bold').setBackground('#1f3a5f').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    // Semua kolom teks: nomor telepon tetap diawali 0 dan tanggal tidak diubah otomatis.
    sheet.getRange(1, 1, sheet.getMaxRows(), KOLOM.length).setNumberFormat('@');
    sheet.setColumnWidth(KOLOM.indexOf('thumb') + 1, 120);
    const bawaan = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1');
    if (bawaan && bawaan.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(bawaan);
  }
  return sheet;
}

function cariBaris_(sheet, id) {
  if (!id || sheet.getLastRow() < 2) return 0;
  const hasil = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
  return hasil ? hasil.getRow() : 0;
}

function barisKeObjek_(baris) {
  const o = {};
  KOLOM.forEach((k, i) => { o[k] = String(baris[i] == null ? '' : baris[i]); });
  return o;
}

// ---------------- Utilitas ----------------

// PANDUAN: LockService = "kunci pintu" (mutex). Bayangkan dua admin menekan
// Simpan pada detik yang sama: tanpa kunci, keduanya bisa menulis ke baris yang
// sama atau saling menimpa (race condition). Dengan kunci, permintaan kedua
// menunggu sampai yang pertama selesai. `finally` memastikan kunci selalu
// dilepas walau terjadi error. Dipakai untuk semua operasi yang MENULIS data.
function denganKunci_(fn) {
  const kunci = LockService.getScriptLock();
  if (!kunci.tryLock(20000)) throw galat_('SIBUK', 'Server sedang sibuk. Coba lagi sebentar.');
  try { return fn(); } finally { kunci.releaseLock(); }
}

// PANDUAN: error "terencana" diberi kode (LOGIN, SESI, VALIDASI, AKSES, ...),
// supaya frontend bisa bereaksi berbeda per jenis. Error tanpa kode = bug tak
// terduga, ditampilkan sebagai "Terjadi kesalahan di server".
function galat_(kode, pesan) {
  const e = new Error(pesan);
  e.kode = kode;
  return e;
}

function jsonKeluar(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Jalankan sekali dari editor bila ingin membuat sheet & folder lebih awal (opsional). */
function siapkan() {
  ambilSheet_();
  ambilSheetAkun_();
  ambilFolder_();
}
