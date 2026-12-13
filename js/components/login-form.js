'use strict';

// <login-form>: halaman login. Akun diperiksa oleh server (Apps Script);
// bila cocok, hasilnya dikirim lewat event "masuk".
/*
 * PANDUAN · components/login-form.js — formulir masuk
 * ----------------------------------------------------
 * Komponen paling sederhana untuk mulai belajar pola komponen Vue:
 *   data()   → isi kolom (username, password) + status (memproses, galat)
 *   v-model  → di template, menghubungkan <input> dengan data dua arah
 *   method   → masuk(): validasi kecil → panggil server → $emit('masuk')
 *
 * Kenapa pesan error-nya umum ("Nama pengguna atau kata sandi salah") dan tidak
 * menyebut mana yang salah? Supaya orang iseng tidak bisa menebak username mana
 * yang benar-benar ada. Ini praktik keamanan standar.
 *
 * `memproses` mencegah tombol ditekan berkali-kali selama menunggu server
 * (double submit), dan tombolnya menampilkan "Memeriksa…".
 */
Vue.component('login-form', {
  template: '#tpl-login',
  data() {
    return { username: '', password: '', lihat: false, galat: '', errors: {}, memproses: false };
  },
  mounted() {
    this.$refs.username.focus();
  },
  methods: {
    async masuk() {
      if (this.memproses) return;
      const salah = {};
      if (!this.username.trim()) salah.username = 'Nama pengguna wajib diisi.';
      if (!this.password) salah.password = 'Kata sandi wajib diisi.';
      this.errors = salah;
      this.galat = '';
      if (Object.keys(salah).length) return;
      this.memproses = true;
      try {
        const pengguna = await SiperuApi.login(this.username, this.password);
        this.$emit('masuk', pengguna);
      } catch (error) {
        this.galat = error.message;
        this.password = '';
        this.$nextTick(() => this.$refs.password.focus());
      } finally {
        this.memproses = false;
      }
    }
  }
});
