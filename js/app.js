'use strict';

// Akar aplikasi (root Vue). Root memegang semua data dan status login.
// Komponen anak menerima data lewat props dan melapor perubahan lewat event.
new Vue({
  el: '#app',
  data() {
    const sesi = SiperuApi.bacaSesi();
    return {
      masuk: Boolean(sesi),          // false = tampilkan halaman login
      pengguna: sesi,
      ruanganList: SiperuApi.RUANGAN,
      daftar: SiperuApi.bacaDaftar(),
      pesan: '',
      pesanSimpan: '',
      waktuPesan: null
    };
  },
  watch: {
    // Simpan otomatis ke browser setiap ada perubahan (termasuk gambar yang diunggah).
    daftar: {
      deep: true,
      handler(nilai) {
        this.pesanSimpan = SiperuApi.simpanDaftar(nilai);
      }
    }
  },
  methods: {
    info(teks) {
      this.pesan = teks;
      clearTimeout(this.waktuPesan);
      this.waktuPesan = setTimeout(() => { this.pesan = ''; }, 4000);
    },
    // ----- Login -----
    prosesMasuk(pengguna) {
      this.pengguna = pengguna;
      this.masuk = true;
      SiperuApi.simpanSesi(pengguna);
      this.info('Selamat datang, ' + pengguna.nama + '.');
    },
    keluar() {
      this.masuk = false;
      this.pengguna = null;
      SiperuApi.hapusSesi();
    },
    // ----- Data pemakaian -----
    tambah(item) {
      this.daftar.push(item);
      this.info('Pemakaian ' + item.ruangan + ' oleh ' + item.instansi + ' berhasil ditambahkan.');
    },
    ubah(item) {
      const index = this.daftar.findIndex(d => d.id === item.id);
      if (index !== -1) this.daftar.splice(index, 1, item);
      this.info('Perubahan data ' + item.instansi + ' berhasil disimpan.');
    },
    hapus(item) {
      const index = this.daftar.findIndex(d => d.id === item.id);
      if (index !== -1) this.daftar.splice(index, 1);
      this.info('Data ' + item.instansi + ' telah dihapus.');
    },
    ubahSurat(perubahan) {
      const item = this.daftar.find(d => d.id === perubahan.id);
      if (!item) return;
      item.surat = perubahan.surat;
      this.info(perubahan.surat ? 'Surat bukti ' + item.instansi + ' berhasil diunggah.' : 'Surat bukti ' + item.instansi + ' dihapus.');
    }
  }
});
