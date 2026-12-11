'use strict';

// Layanan data SIPERU: akun login, penyimpanan browser, dan pemrosesan gambar.
// Komponen tidak mengakses storage sendiri, sehingga sumber data mudah diganti (mis. ke API server).
const SiperuApi = {
  KUNCI_DATA: 'siperuPemakaianRuangan',
  KUNCI_SESI: 'siperuSesiLogin',

  RUANGAN: ['Auditorium', 'Sonokeling', 'Rimbawan 1', 'Rimbawan 2'],

  // Akun contoh untuk tugas (tanpa server, jadi hanya untuk simulasi login).
  AKUN: [{ username: 'admin', password: 'admin123', nama: 'Administrator' }],

  // Data awal: satu contoh pemakaian untuk tiap ruangan. Data bersifat contoh.
  dataAwal() {
    return [
      { id: 'r-1', ruangan: 'Auditorium', instansi: 'BEM Fakultas Teknologi Informasi', telepon: '0812-3456-7801', tanggal: '2026-12-15', surat: '' },
      { id: 'r-2', ruangan: 'Sonokeling', instansi: 'Dinas Pendidikan Kota Bogor', telepon: '0251-8321-045', tanggal: '2026-12-18', surat: '' },
      { id: 'r-3', ruangan: 'Rimbawan 1', instansi: 'Himpunan Mahasiswa Sistem Informasi', telepon: '0857-2210-4432', tanggal: '2026-12-20', surat: '' },
      { id: 'r-4', ruangan: 'Rimbawan 2', instansi: 'Koperasi Mahasiswa Mandiri', telepon: '0813-9087-6612', tanggal: '2027-01-05', surat: '' }
    ];
  },

  // ---------- Login ----------
  cekLogin(username, password) {
    const akun = this.AKUN.find(a => a.username === String(username).trim() && a.password === password);
    return akun ? { username: akun.username, nama: akun.nama } : null;
  },
  bacaSesi() {
    try {
      const sesi = JSON.parse(sessionStorage.getItem(this.KUNCI_SESI));
      return sesi && sesi.username ? sesi : null;
    } catch (error) {
      return null;
    }
  },
  simpanSesi(pengguna) {
    try { sessionStorage.setItem(this.KUNCI_SESI, JSON.stringify(pengguna)); } catch (error) { /* abaikan */ }
  },
  hapusSesi() {
    try { sessionStorage.removeItem(this.KUNCI_SESI); } catch (error) { /* abaikan */ }
  },

  // ---------- Data pemakaian ----------
  bacaDaftar() {
    try {
      const tersimpan = JSON.parse(localStorage.getItem(this.KUNCI_DATA));
      if (Array.isArray(tersimpan)) return tersimpan;
    } catch (error) {
      // Penyimpanan tidak tersedia: pakai data awal.
    }
    return this.dataAwal();
  },
  // Mengembalikan pesan galat (string) atau '' bila berhasil.
  simpanDaftar(daftar) {
    try {
      localStorage.setItem(this.KUNCI_DATA, JSON.stringify(daftar));
      return '';
    } catch (error) {
      return 'Penyimpanan browser penuh atau tidak tersedia. Perubahan hanya bertahan selama halaman ini terbuka.';
    }
  },
  idBaru() {
    return 'r-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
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
  // Membaca berkas gambar, lalu memperkecilnya (maks. 1200 px, JPEG) agar muat di penyimpanan browser.
  bacaGambar(berkas) {
    return new Promise((selesai, gagal) => {
      if (!berkas) return gagal(new Error('Tidak ada berkas yang dipilih.'));
      if (!/^image\/(png|jpe?g|webp|gif)$/i.test(berkas.type)) {
        return gagal(new Error('Berkas harus berupa gambar (JPG, PNG, WEBP, atau GIF).'));
      }
      if (berkas.size > 5 * 1024 * 1024) return gagal(new Error('Ukuran gambar maksimal 5 MB.'));
      const pembaca = new FileReader();
      pembaca.onerror = () => gagal(new Error('Berkas gagal dibaca.'));
      pembaca.onload = () => {
        const gambar = new Image();
        gambar.onerror = () => gagal(new Error('Gambar tidak dapat dibuka. Coba berkas lain.'));
        gambar.onload = () => {
          const skala = Math.min(1, 1200 / Math.max(gambar.width, gambar.height));
          const kanvas = document.createElement('canvas');
          kanvas.width = Math.max(1, Math.round(gambar.width * skala));
          kanvas.height = Math.max(1, Math.round(gambar.height * skala));
          const ctx = kanvas.getContext('2d');
          ctx.fillStyle = '#ffffff';   // latar putih untuk PNG transparan
          ctx.fillRect(0, 0, kanvas.width, kanvas.height);
          ctx.drawImage(gambar, 0, 0, kanvas.width, kanvas.height);
          selesai(kanvas.toDataURL('image/jpeg', 0.78));
        };
        gambar.src = pembaca.result;
      };
      pembaca.readAsDataURL(berkas);
    });
  }
};
