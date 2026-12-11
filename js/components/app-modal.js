'use strict';

// <app-modal>: dialog serbaguna (konfirmasi hapus dan pratinjau gambar). Isi lewat slot.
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
