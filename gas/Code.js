'use strict';

/**
 * SIPERU · Backend Google Apps Script
 * Database : sheet "Pemakaian" pada spreadsheet tempat script ini terikat.
 * Gambar   : folder Google Drive privat "SIPERU - Surat Bukti".
 * Akses    : Web App; setiap permintaan (kecuali login) wajib membawa token sesi.
 *
 * Akun login TIDAK disimpan di sini, melainkan di Rahasia.js (tidak ikut ke Git):
 *   const AKUN_SIPERU = [{ username, nama, salt, hash }]  // hash = SHA-256(salt + password), hex
 */

const NAMA_SHEET = 'Pemakaian';
const KOLOM = ['id', 'ruangan', 'tanggal', 'instansi', 'telepon', 'suratId', 'thumb', 'dibuat', 'diubah'];
const RUANGAN = ['Auditorium', 'Sonokeling', 'Rimbawan 1', 'Rimbawan 2'];
const NAMA_FOLDER = 'SIPERU - Surat Bukti';
const UMUR_SESI = 6 * 60 * 60;          // detik (batas CacheService: 6 jam)
const BATAS_GAGAL_LOGIN = 10;           // per 15 menit
const MAKS_GAMBAR = 4 * 1024 * 1024;    // byte setelah diperkecil di browser
const MAKS_THUMB = 45000;               // karakter (batas sel Sheets 50.000)

// ---------------- Pintu masuk Web App ----------------

function doGet() {
  return jsonKeluar({ ok: true, layanan: 'SIPERU API', pesan: 'Backend aktif. Gunakan aplikasi SIPERU untuk mengakses data.' });
}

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

function login_(m) {
  const cache = CacheService.getScriptCache();
  const gagal = Number(cache.get('gagal_login') || 0);
  if (gagal >= BATAS_GAGAL_LOGIN) throw galat_('TERKUNCI', 'Terlalu banyak percobaan login. Coba lagi 15 menit lagi.');

  const username = String(m.username || '').trim();
  const akun = AKUN_SIPERU.find(a => a.username === username);
  if (!akun || hashSandi_(akun.salt, String(m.password || '')) !== akun.hash) {
    cache.put('gagal_login', String(gagal + 1), 15 * 60);
    throw galat_('LOGIN', 'Nama pengguna atau kata sandi salah.');
  }
  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  const pengguna = { username: akun.username, nama: akun.nama };
  cache.put('sesi_' + token, JSON.stringify(pengguna), UMUR_SESI);
  return { ok: true, token: token, pengguna: pengguna };
}

function cekSesi_(token) {
  if (!token || typeof token !== 'string') throw galat_('SESI', 'Sesi berakhir. Silakan masuk kembali.');
  const isi = CacheService.getScriptCache().get('sesi_' + token);
  if (!isi) throw galat_('SESI', 'Sesi berakhir. Silakan masuk kembali.');
  return JSON.parse(isi);
}

function hashSandi_(salt, sandi) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + sandi, Utilities.Charset.UTF_8);
  return bytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

// ---------------- Data ----------------

function daftar_() {
  const sheet = ambilSheet_();
  const n = sheet.getLastRow() - 1;
  if (n < 1) return [];
  return sheet.getRange(2, 1, n, KOLOM.length).getDisplayValues()
    .filter(baris => baris[0])
    .map(barisKeObjek_);
}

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

function denganKunci_(fn) {
  const kunci = LockService.getScriptLock();
  if (!kunci.tryLock(20000)) throw galat_('SIBUK', 'Server sedang sibuk. Coba lagi sebentar.');
  try { return fn(); } finally { kunci.releaseLock(); }
}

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
  ambilFolder_();
}
