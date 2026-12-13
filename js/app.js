'use strict';

// Akar aplikasi (root Vue). Root memegang semua data dan status login,
// dan satu-satunya bagian yang meminta SiperuApi menyimpan ke server (Google Sheets).
// Komponen anak menerima data lewat props dan melapor perubahan lewat event.
new Vue({
  el: '#app',
  data() {
    const sesi = SiperuApi.bacaSesi();
    return {
      masuk: Boolean(sesi),          // false = tampilkan halaman login
      pengguna: sesi,
      ruanganList: SiperuApi.RUANGAN,
      daftar: [],
      halaman: 'data',               // 'data' | 'akun' (khusus admin)
      tampilGantiSandi: false,
      memuat: false,
      sibuk: 0,                      // jumlah permintaan simpan/hapus yang sedang berjalan
      galatMuat: '',
      pesan: '',
      pesanGalat: false,
      waktuPesan: null
    };
  },
  computed: {
    admin() {
      return Boolean(this.pengguna && this.pengguna.peran === 'admin');
    }
  },
  created() {
    if (this.masuk) {
      this.muat();
      // Perbarui nama & peran dari server (bisa berubah sejak login).
      SiperuApi.cekSesi().then(sesi => {
        this.pengguna = sesi;
        if (!this.admin && this.halaman === 'akun') this.halaman = 'data';
      }).catch(error => { if (error.kode === 'SESI') this.tanganiGalat(error); });
    }
  },
  methods: {
    info(teks, galat) {
      this.pesan = teks;
      this.pesanGalat = Boolean(galat);
      clearTimeout(this.waktuPesan);
      this.waktuPesan = setTimeout(() => { this.pesan = ''; }, galat ? 7000 : 4000);
    },
    // Galat dari server: sesi habis -> kembali ke halaman login.
    tanganiGalat(error) {
      if (error.kode === 'SESI') {
        this.keluar(true);
        this.info(error.message, true);
      } else {
        this.info(error.message, true);
      }
    },
    // ----- Login -----
    prosesMasuk(pengguna) {
      this.pengguna = pengguna;
      this.masuk = true;
      this.info('Selamat datang, ' + pengguna.nama + '.');
      this.muat();
    },
    keluar(sesiHabis) {
      if (sesiHabis !== true) SiperuApi.logout();
      else SiperuApi.hapusSesi();
      this.masuk = false;
      this.pengguna = null;
      this.daftar = [];
      this.halaman = 'data';
      this.tampilGantiSandi = false;
    },
    selesaiGantiSandi() {
      this.tampilGantiSandi = false;
      this.info('Kata sandi berhasil diganti.');
    },
    galatAkun(error) {
      // Peran dicabut saat sedang membuka halaman akun -> kembali ke data.
      if (error.kode === 'AKSES') {
        this.halaman = 'data';
        if (this.pengguna) this.pengguna = Object.assign({}, this.pengguna, { peran: 'pengguna' });
      }
      this.tanganiGalat(error);
    },
    // ----- Data pemakaian -----
    async muat() {
      this.memuat = true;
      this.galatMuat = '';
      try {
        this.daftar = await SiperuApi.daftar();
      } catch (error) {
        if (error.kode === 'SESI') this.tanganiGalat(error);
        else this.galatMuat = error.message;
      } finally {
        this.memuat = false;
      }
    },
    // Dipakai oleh tambah, ubah, dan unggah/hapus surat. selesai(true|false) memberi tahu komponen.
    async simpan(muatan, selesai) {
      const baru = !muatan.item.id;
      this.sibuk++;
      try {
        const hasil = await SiperuApi.simpan(muatan.item, muatan.surat);
        const index = this.daftar.findIndex(d => d.id === hasil.id);
        if (index === -1) this.daftar.push(hasil);
        else this.daftar.splice(index, 1, hasil);
        if (muatan.pesan) this.info(muatan.pesan(hasil));
        else this.info(baru ? 'Pemakaian ' + hasil.ruangan + ' oleh ' + hasil.instansi + ' berhasil ditambahkan.'
                            : 'Perubahan data ' + hasil.instansi + ' berhasil disimpan.');
        if (selesai) selesai(true);
      } catch (error) {
        this.tanganiGalat(error);
        if (selesai) selesai(false);
      } finally {
        this.sibuk--;
      }
    },
    async hapus(item) {
      this.sibuk++;
      try {
        await SiperuApi.hapus(item.id);
        const index = this.daftar.findIndex(d => d.id === item.id);
        if (index !== -1) this.daftar.splice(index, 1);
        this.info('Data ' + item.instansi + ' telah dihapus.');
      } catch (error) {
        this.tanganiGalat(error);
      } finally {
        this.sibuk--;
      }
    }
  }
});
