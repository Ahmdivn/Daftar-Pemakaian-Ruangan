'use strict';

/*
 * PANDUAN · app.js — root Vue, "otak" aplikasi
 * ---------------------------------------------
 * Untuk apa? Membuat aplikasi Vue dan memegang STATE utama: siapa yang login,
 * halaman mana yang tampil, dan daftar pemakaian ruangan.
 *
 * Prinsip "single source of truth" (satu sumber kebenaran):
 * array `daftar` hanya ada di sini. Komponen anak (room-table, dll.) menerima
 * salinan bacanya lewat props dan TIDAK mengubahnya langsung; mereka meminta
 * root lewat event (@simpan, @hapus). Dengan begitu, bila ada bug data, tempat
 * mencarinya jelas: di file ini.
 *
 * Anatomi objek Vue:
 *   el        elemen HTML yang dikendalikan (#app di index.html)
 *   data()    state reaktif; ubah nilainya → tampilan ikut berubah
 *   computed  nilai turunan yang dihitung dari data (otomatis diperbarui)
 *   created() "lifecycle hook": dijalankan sekali saat aplikasi dibuat
 *   methods   fungsi yang dipanggil dari template (@click) atau kode lain
 *
 * `this` di dalam methods/computed menunjuk ke aplikasi Vue ini, jadi
 * this.daftar, this.muat(), dst. bisa diakses.
 */
new Vue({
  el: '#app',
  // PANDUAN: data() berupa FUNGSI yang mengembalikan objek baru. Wajib untuk
  // komponen (agar tiap salinan punya data sendiri); di root dipakai juga demi konsisten.
  // Saat halaman dimuat ulang, sesi dibaca dari sessionStorage sehingga
  // pengguna tidak perlu login lagi selama tab belum ditutup.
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
  // PANDUAN: computed vs methods. `admin` ditulis seperti fungsi, tetapi dipakai
  // seperti variabel (v-if="admin", bukan admin()). Vue menyimpan hasilnya dan
  // hanya menghitung ulang bila `pengguna` berubah: hemat dan rapi.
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
    // PANDUAN: penanganan error terpusat. Semua error dari server lewat fungsi ini,
    // jadi perilakunya seragam: pesan merah muncul, dan bila sesi habis pengguna
    // dikembalikan ke halaman login (bukan dibiarkan dengan layar yang rusak).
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
    // PANDUAN: pola "status memuat". Sebelum meminta data: memuat = true
    // (tampilan menulis "Memuat…"). Bagian `finally` SELALU dijalankan, baik
    // berhasil maupun gagal, sehingga indikator tidak pernah tersangkut.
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
    // PANDUAN: `selesai` adalah CALLBACK (fungsi yang dititipkan komponen).
    // Formulir baru ditutup SETELAH server menjawab "berhasil"; bila gagal,
    // isian pengguna tidak hilang. Tampilan juga baru diperbarui dengan data
    // balasan server (bukan tebakan), sehingga yang tampil = yang tersimpan.
    // this.daftar.splice(index, 1, hasil): mengganti satu isi array dengan cara
    // yang "terlihat" oleh Vue 2 (menulis this.daftar[index] = x tidak terdeteksi Vue 2).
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
