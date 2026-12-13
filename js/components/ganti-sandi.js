'use strict';

// <ganti-sandi>: dialog untuk mengganti kata sandi akun yang sedang login.
/*
 * PANDUAN · components/ganti-sandi.js — ganti kata sandi sendiri
 * ---------------------------------------------------------------
 * Kenapa harus memasukkan kata sandi LAMA? Agar orang lain yang kebetulan
 * memakai komputer yang masih login tidak bisa mengambil alih akun.
 * Kenapa kata sandi baru diketik DUA KALI? Mencegah salah ketik yang membuat
 * pemilik akun sendiri tidak bisa masuk.
 *
 * Setelah sandi diganti, backend memperbarui "versi" sesi: tab ini tetap
 * login, tetapi sesi lain akun ini (misalnya di HP lain) otomatis keluar.
 *
 * Komponen ini muncul dengan v-if di index.html: setiap dibuka, ia dibuat baru
 * (kolom kosong); saat ditutup, ia dihancurkan (beforeDestroy melepas listener Esc).
 */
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
