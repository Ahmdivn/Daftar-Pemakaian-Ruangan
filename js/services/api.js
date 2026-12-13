'use strict';

// Layanan data SIPERU. Data disimpan di Google Sheets (gambar di Google Drive)
// lewat Web App Google Apps Script (lihat folder gas/). Komponen tidak memanggil server
// sendiri; semuanya lewat objek ini.
const SiperuApi = {
  KUNCI_SESI: 'siperuSesiLogin',

  RUANGAN: ['Auditorium', 'Sonokeling', 'Rimbawan 1', 'Rimbawan 2'],

  _cacheGambar: {},

  // ---------- Komunikasi server ----------
  // Content-Type text/plain agar browser tidak mengirim preflight CORS (Apps Script tidak melayaninya).
  async panggil(aksi, data) {
    if (!SIPERU_API_URL) throw this._galat('KONFIG', 'Alamat server belum diatur (js/config.js).');
    const sesi = this.bacaSesi();
    const isi = Object.assign({ aksi: aksi, token: sesi ? sesi.token : '' }, data || {});
    let respons;
    try {
      respons = await fetch(SIPERU_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(isi),
        redirect: 'follow'
      });
    } catch (error) {
      throw this._galat('JARINGAN', 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
    }
    let hasil;
    try {
      hasil = await respons.json();
    } catch (error) {
      throw this._galat('SERVER', 'Respons server tidak valid (HTTP ' + respons.status + ').');
    }
    if (!hasil.ok) throw this._galat(hasil.kode || 'SERVER', hasil.pesan || 'Terjadi kesalahan di server.');
    return hasil;
  },
  _galat(kode, pesan) {
    const e = new Error(pesan);
    e.kode = kode;
    return e;
  },

  // ---------- Login ----------
  async login(username, password) {
    const hasil = await this.panggil('login', { username: String(username).trim(), password: password });
    const sesi = { token: hasil.token, username: hasil.pengguna.username, nama: hasil.pengguna.nama, peran: hasil.pengguna.peran };
    this.simpanSesi(sesi);
    return sesi;
  },
  // Memeriksa sesi ke server (peran/nama terbaru); memperbarui sessionStorage.
  async cekSesi() {
    const hasil = await this.panggil('sesi');
    const sesi = Object.assign({}, this.bacaSesi(), { nama: hasil.pengguna.nama, peran: hasil.pengguna.peran });
    this.simpanSesi(sesi);
    return sesi;
  },
  async gantiSandi(lama, baru) {
    await this.panggil('gantiSandi', { lama: lama, baru: baru });
  },

  // ---------- Kelola akun (khusus admin) ----------
  async akunDaftar() {
    return (await this.panggil('akunDaftar')).data;
  },
  // akun: { baru, username, nama, peran, password? }
  async akunSimpan(akun) {
    return (await this.panggil('akunSimpan', akun)).data;
  },
  async akunHapus(username) {
    await this.panggil('akunHapus', { username: username });
  },
  async logout() {
    try { await this.panggil('logout'); } catch (error) { /* abaikan */ }
    this.hapusSesi();
    this._cacheGambar = {};
  },
  bacaSesi() {
    try {
      const sesi = JSON.parse(sessionStorage.getItem(this.KUNCI_SESI));
      return sesi && sesi.token ? sesi : null;
    } catch (error) {
      return null;
    }
  },
  simpanSesi(sesi) {
    try { sessionStorage.setItem(this.KUNCI_SESI, JSON.stringify(sesi)); } catch (error) { /* abaikan */ }
  },
  hapusSesi() {
    try { sessionStorage.removeItem(this.KUNCI_SESI); } catch (error) { /* abaikan */ }
  },

  // ---------- Data pemakaian ----------
  async daftar() {
    return (await this.panggil('daftar')).data;
  },
  // item: { id?, ruangan, tanggal, instansi, telepon }
  // surat: { aksi: 'tetap' } | { aksi: 'ganti', data, thumb } | { aksi: 'hapus' }
  async simpan(item, surat) {
    const hasil = await this.panggil('simpan', { item: item, surat: surat || { aksi: 'tetap' } });
    if (item.id) delete this._cacheGambar[item.id];
    if (surat && surat.aksi === 'ganti') this._cacheGambar[hasil.data.id] = surat.data;
    return hasil.data;
  },
  async hapus(id) {
    await this.panggil('hapus', { id: id });
    delete this._cacheGambar[id];
  },
  async ambilGambar(id) {
    if (!this._cacheGambar[id]) this._cacheGambar[id] = (await this.panggil('gambar', { id: id })).data;
    return this._cacheGambar[id];
  },
  salin(data) {
    return JSON.parse(JSON.stringify(data));
  },

  // ---------- Validasi ----------
  teleponValid(teks) {
    const bersih = String(teks || '').replace(/[\s\-().]/g, '');
    return /^(\+62|62|0)\d{8,13}$/.test(bersih);
  },

  // "2026-12-15" -> "15 Desember 2026" (tanggal, bulan, tahun dalam satu teks)
  tanggalIndo(teks) {
    const bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(teks || '');
    return m ? Number(m[3]) + ' ' + bulan[Number(m[2]) - 1] + ' ' + m[1] : '-';
  },
  tanggalValid(teks) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(teks || '');
    if (!m) return false;
    const t = new Date(teks + 'T00:00:00');
    return t.getFullYear() === Number(m[1]) && t.getMonth() + 1 === Number(m[2]) && t.getDate() === Number(m[3]);
  },
  // Tanggal lokal hari ini, format "YYYY-MM-DD" (format <input type="date">).
  tanggalHariIni() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  },

  // ---------- Gambar ----------
  // Membaca berkas gambar lalu menghasilkan { data, thumb }:
  // data  = gambar diperkecil (maks. 1600 px, JPEG) untuk disimpan di Google Drive,
  // thumb = gambar mini (maks. 240 px) untuk ditampilkan di tabel (disimpan di Sheets).
  bacaGambar(berkas) {
    return new Promise((selesai, gagal) => {
      if (!berkas) return gagal(new Error('Tidak ada berkas yang dipilih.'));
      if (!/^image\/(png|jpe?g|webp|gif)$/i.test(berkas.type)) {
        return gagal(new Error('Berkas harus berupa gambar (JPG, PNG, WEBP, atau GIF).'));
      }
      if (berkas.size > 10 * 1024 * 1024) return gagal(new Error('Ukuran gambar maksimal 10 MB.'));
      const pembaca = new FileReader();
      pembaca.onerror = () => gagal(new Error('Berkas gagal dibaca.'));
      pembaca.onload = () => {
        const gambar = new Image();
        gambar.onerror = () => gagal(new Error('Gambar tidak dapat dibuka. Coba berkas lain.'));
        gambar.onload = () => {
          selesai({
            data: this._perkecil(gambar, 1600, 0.82),
            thumb: this._perkecil(gambar, 240, 0.7)
          });
        };
        gambar.src = pembaca.result;
      };
      pembaca.readAsDataURL(berkas);
    });
  },
  _perkecil(gambar, maks, kualitas) {
    const skala = Math.min(1, maks / Math.max(gambar.width, gambar.height));
    const kanvas = document.createElement('canvas');
    kanvas.width = Math.max(1, Math.round(gambar.width * skala));
    kanvas.height = Math.max(1, Math.round(gambar.height * skala));
    const ctx = kanvas.getContext('2d');
    ctx.fillStyle = '#ffffff';   // latar putih untuk PNG transparan
    ctx.fillRect(0, 0, kanvas.width, kanvas.height);
    ctx.drawImage(gambar, 0, 0, kanvas.width, kanvas.height);
    return kanvas.toDataURL('image/jpeg', kualitas);
  }
};
