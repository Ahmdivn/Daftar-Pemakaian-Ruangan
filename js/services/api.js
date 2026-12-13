'use strict';

/*
 * PANDUAN · services/api.js — "juru bicara" frontend ke backend
 * --------------------------------------------------------------
 * Untuk apa? Semua komunikasi dengan server lewat objek SiperuApi ini.
 * Komponen tampilan tidak pernah memanggil fetch() sendiri.
 *
 * Kenapa dipisah begini? (prinsip "separation of concerns" / pemisahan tugas)
 *  - Komponen cukup tahu "minta daftar data", tidak perlu tahu alamat server,
 *    format JSON, atau cara menangani error jaringan.
 *  - Dulu data disimpan di localStorage browser; saat pindah ke Google Sheets,
 *    yang banyak diubah hanya file ini. Bila nanti pindah ke database lain
 *    (Firebase, MySQL, dll.), cukup file ini yang ditulis ulang.
 *
 * Isi objek:
 *  1. panggil()            fungsi inti: kirim permintaan ke backend
 *  2. login/logout/sesi    autentikasi (siapa Anda?)
 *  3. daftar/simpan/hapus  operasi data (CRUD: Create, Read, Update, Delete)
 *  4. akun*                kelola akun (khusus admin)
 *  5. validasi & tanggal   fungsi bantu
 *  6. bacaGambar           memperkecil foto sebelum diunggah
 *
 * KONSEP ASYNC/AWAIT
 * Meminta data ke server butuh waktu (±1–3 detik). JavaScript tidak "membeku"
 * menunggu; fungsi yang menunggu ditandai `async`, dan di dalamnya `await`
 * berarti "tunggu hasilnya dulu, sementara itu halaman tetap bisa dipakai".
 * Fungsi async selalu mengembalikan Promise (janji hasil di masa depan).
 * Error ditangkap dengan try { ... } catch (error) { ... } seperti kode biasa.
 */
const SiperuApi = {
  KUNCI_SESI: 'siperuSesiLogin',

  RUANGAN: ['Auditorium', 'Sonokeling', 'Rimbawan 1', 'Rimbawan 2'],

  _cacheGambar: {},

  // ---------- Komunikasi server ----------
  // PANDUAN: semua permintaan memakai satu pola: POST ke satu alamat, dengan isi JSON
  //   { aksi: 'daftar', token: '...', ...data lain }
  // Backend (doPost di gas/Code.js) membaca "aksi" lalu memilih apa yang dikerjakan.
  // Jawaban selalu { ok: true, ... } atau { ok: false, kode: 'SESI', pesan: '...' }.
  //
  // CORS (Cross-Origin Resource Sharing): halaman di ahmdivn.github.io memanggil
  // server di script.google.com (beda "origin"). Browser membatasi hal ini demi
  // keamanan. Untuk permintaan "rumit" (misalnya Content-Type: application/json),
  // browser lebih dulu mengirim permintaan uji coba bernama "preflight" (OPTIONS),
  // dan Apps Script tidak melayani preflight. Trik-nya: kirim sebagai text/plain
  // (dianggap permintaan "sederhana", tanpa preflight), isinya tetap teks JSON.
  //
  // Kode error (error.kode) dipakai komponen untuk memutuskan reaksi, misalnya
  // 'SESI' → sesi habis, arahkan ke halaman login; 'JARINGAN' → internet putus.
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
  // PANDUAN: alur login berbasis TOKEN
  //  1. Kirim username + password ke backend (hanya sekali, saat login).
  //  2. Backend memeriksa, lalu memberi "token": kode acak panjang, semacam
  //     gelang tiket konser. Password tidak pernah disimpan di browser.
  //  3. Token disimpan di sessionStorage, lalu ikut dikirim di setiap permintaan
  //     (lihat panggil()). Backend mengenali kita dari token itu.
  //  4. Token kedaluwarsa setelah 6 jam, atau saat logout/sandi direset.
  //
  // sessionStorage vs localStorage: keduanya penyimpanan kecil di browser.
  // sessionStorage hilang saat tab ditutup (lebih aman untuk data login),
  // localStorage bertahan sampai dihapus.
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
  // PANDUAN: operasi CRUD. Satu fungsi simpan() dipakai untuk tambah DAN edit:
  // bila item.id kosong → backend membuat baris baru; bila ada → baris itu diubah.
  // Gambar surat dikirim bersama sebagai "perintah" kecil:
  //   { aksi: 'tetap' }  biarkan gambar lama
  //   { aksi: 'ganti', data, thumb }  ganti dengan gambar baru
  //   { aksi: 'hapus' }  buang gambar
  // _cacheGambar menyimpan gambar ukuran penuh yang sudah pernah diambil,
  // supaya membuka gambar yang sama kedua kalinya tidak perlu ke server lagi.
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
  // PANDUAN: Regular expression (regex) = pola pencocokan teks.
  //   /^(\+62|62|0)\d{8,13}$/  dibaca:
  //   ^            dari awal teks
  //   (\+62|62|0)  diawali "+62" atau "62" atau "0"
  //   \d{8,13}     lalu 8 sampai 13 angka
  //   $            sampai akhir teks (tidak boleh ada sisa)
  // Validasi dilakukan DUA KALI: di sini (agar pengguna langsung tahu salahnya)
  // dan di backend (karena frontend bisa diakali). Aturan emas: jangan pernah
  // percaya data dari browser.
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
  // PANDUAN: kenapa gambar diperkecil di browser?
  //  - Foto HP bisa 3–8 MB. Mengunggah file sebesar itu lambat dan memboroskan
  //    kuota. Diperkecil ke maks. 1600 px biasanya tinggal ±200–400 KB, tulisan
  //    di surat tetap terbaca.
  //  - Caranya: gambar digambar ulang di <canvas> dengan ukuran lebih kecil,
  //    lalu canvas diubah menjadi teks "data URL" (base64), yaitu gambar yang
  //    ditulis sebagai teks: "data:image/jpeg;base64,/9j/4AAQ...". Bentuk teks
  //    ini bisa dikirim di dalam JSON.
  //  - thumb (240 px, ±10 KB) disimpan langsung di sel spreadsheet untuk
  //    gambar kecil di tabel; gambar besar disimpan di Google Drive dan hanya
  //    diambil saat diklik. Tabel jadi cepat dimuat.
  // new Promise((selesai, gagal) => ...) membungkus proses berbasis "callback"
  // (FileReader.onload, Image.onload) agar bisa dipakai dengan await.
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
