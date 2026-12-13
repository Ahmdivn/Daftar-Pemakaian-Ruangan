'use strict';

// <ganti-sandi>: dialog untuk mengganti kata sandi akun yang sedang login.
Vue.component('ganti-sandi', {
  template: '#tpl-ganti-sandi',
  data() {
    return { lama: '', baru: '', ulang: '', lihat: false, errors: {}, galat: '', menyimpan: false };
  },
  mounted() {
    document.addEventListener('keydown', this.tekanTombol);
    this.$refs.lama.focus();
  },
  beforeDestroy() {
    document.removeEventListener('keydown', this.tekanTombol);
  },
  methods: {
    tekanTombol(event) {
      if (event.key === 'Escape') this.tutup();
    },
    tutup() {
      if (!this.menyimpan) this.$emit('tutup');
    },
    async simpan() {
      if (this.menyimpan) return;
      const salah = {};
      if (!this.lama) salah.lama = 'Isi kata sandi lama.';
      if (this.baru.length < 8) salah.baru = 'Kata sandi baru minimal 8 karakter.';
      else if (this.baru === this.lama) salah.baru = 'Kata sandi baru harus berbeda dari yang lama.';
      if (this.ulang !== this.baru) salah.ulang = 'Ulangi kata sandi baru dengan sama persis.';
      this.errors = salah;
      this.galat = '';
      if (Object.keys(salah).length) return;
      this.menyimpan = true;
      try {
        await SiperuApi.gantiSandi(this.lama, this.baru);
        this.menyimpan = false;
        this.$emit('selesai');
      } catch (error) {
        this.menyimpan = false;
        if (error.kode === 'SESI') this.$emit('galat', error);
        else this.galat = error.message;
      }
    }
  }
});
