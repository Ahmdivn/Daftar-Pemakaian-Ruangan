'use strict';

// <login-form>: halaman login. Hasil dikirim lewat event "masuk" bila akun cocok.
Vue.component('login-form', {
  template: '#tpl-login',
  data() {
    return { username: '', password: '', lihat: false, galat: '', errors: {} };
  },
  mounted() {
    this.$refs.username.focus();
  },
  methods: {
    masuk() {
      const salah = {};
      if (!this.username.trim()) salah.username = 'Nama pengguna wajib diisi.';
      if (!this.password) salah.password = 'Kata sandi wajib diisi.';
      this.errors = salah;
      this.galat = '';
      if (Object.keys(salah).length) return;
      const pengguna = SiperuApi.cekLogin(this.username, this.password);
      if (!pengguna) {
        this.galat = 'Nama pengguna atau kata sandi salah.';
        this.password = '';
        this.$refs.password.focus();
        return;
      }
      this.$emit('masuk', pengguna);
    }
  }
});
