'use strict';

// <app-modal>: dialog serbaguna (konfirmasi hapus dan pratinjau gambar). Isi lewat slot.
/*
 * PANDUAN · components/app-modal.js — komponen yang dipakai ulang
 * ----------------------------------------------------------------
 * Satu komponen dialog untuk banyak keperluan: konfirmasi hapus data,
 * pratinjau gambar, konfirmasi hapus akun. Inilah manfaat utama komponen:
 * tulis sekali, pakai di banyak tempat, tampilan dan perilaku konsisten.
 *
 * SLOT: <slot></slot> di template = "lubang" yang diisi oleh pemakai.
 *   <app-modal judul="Hapus?"> <p>Isi bebas di sini</p> </app-modal>
 *   Teks <p> itu yang muncul di tempat <slot>.
 *
 * Props membuat modal bisa diatur (judul, teks tombol, mode bahaya/merah, lebar).
 * Modal tidak menutup dirinya sendiri: ia hanya melapor ('ya' / 'batal') dan
 * induknya yang memutuskan. Pola yang sama lagi: props down, events up.
 *
 * watch: memantau perubahan `tampil`. Saat modal muncul, tombol Esc didaftarkan
 * (addEventListener); saat hilang, dilepas lagi (removeEventListener). Selalu
 * lepas event listener yang tidak dipakai agar tidak terjadi "kebocoran memori".
 */
Vue.component('app-modal', {
  template: '#tpl-modal',
  props: {
    tampil: { type: Boolean, default: false },
    judul: { type: String, default: 'Konfirmasi' },
    teksYa: { type: String, default: 'Ya' },
    teksBatal: { type: String, default: 'Batal' },
    bahaya: { type: Boolean, default: false },
    tombolYa: { type: Boolean, default: true },   // false = hanya tombol tutup (mode pratinjau)
    lebar: { type: Boolean, default: false }
  },
  watch: {
    tampil(nilai) {
      if (nilai) {
        document.addEventListener('keydown', this.tekanTombol);
        this.$nextTick(() => this.$refs.batal && this.$refs.batal.focus());
      } else {
        document.removeEventListener('keydown', this.tekanTombol);
      }
    }
  },
  beforeDestroy() {
    document.removeEventListener('keydown', this.tekanTombol);
  },
  methods: {
    tekanTombol(event) {
      if (event.key === 'Escape') this.$emit('batal');
    }
  }
});
