'use strict';

// <room-form>: formulir tambah / edit pemakaian ruangan, termasuk unggah gambar surat bukti.
// Komponen tidak mengubah data induk; hasilnya dikirim lewat event "simpan".
/*
 * PANDUAN · components/room-form.js — formulir tambah / edit
 * -----------------------------------------------------------
 * Satu komponen untuk dua mode: prop `item` bernilai null → mode TAMBAH;
 * berisi objek → mode EDIT (kolom diisi data lama).
 *
 * Kenapa formulir bekerja pada SALINAN (SiperuApi.salin)?
 * Bila langsung mengubah `item` dari props, tabel di belakang ikut berubah saat
 * pengguna mengetik, padahal belum menekan Simpan (dan bisa saja Batal).
 * Dengan salinan, data asli baru berubah setelah server menyimpan.
 *
 * Alur validasi:
 *   pengguna menekan Simpan → validasi() memeriksa semua kolom →
 *   bila ada salah, pesan muncul di bawah kolomnya (errors.namaKolom) →
 *   bila benar, $emit('simpan', {...}) ke room-table → root → server.
 *
 * Aksesibilitas: :aria-invalid memberi tahu pembaca layar bahwa kolom itu salah.
 */
Vue.component('room-form', {
  template: '#tpl-room-form',
  props: {
    item: { type: Object, default: null },            // null = tambah baru, objek = edit
    ruanganList: { type: Array, required: true },
    menyimpan: { type: Boolean, default: false }      // true selama induk mengirim ke server
  },
  data() {
    const awal = this.item ? SiperuApi.salin(this.item) : { ruangan: '', instansi: '', telepon: '', tanggal: SiperuApi.tanggalHariIni() };
    return {
      form: { ruangan: awal.ruangan, instansi: awal.instansi, telepon: awal.telepon, tanggal: awal.tanggal },
      suratBaru: null,        // { data, thumb } bila memilih gambar baru
      hapusSuratLama: false,
      errors: {},
      memproses: false
    };
  },
  computed: {
    modeEdit() {
      return this.item !== null;
    },
    pratinjau() {
      if (this.suratBaru) return this.suratBaru.thumb;
      if (this.item && this.item.suratId && !this.hapusSuratLama) return this.item.thumb || '';
      return '';
    },
    adaSurat() {
      return Boolean(this.suratBaru) || Boolean(this.item && this.item.suratId && !this.hapusSuratLama);
    }
  },
  // PANDUAN: mounted() = lifecycle hook yang berjalan setelah komponen tampil di
  // halaman (elemen HTML-nya sudah ada). Cocok untuk fokus ke kolom pertama dan
  // menggulir layar ke formulir. this.$refs.ruangan = elemen ber-atribut ref="ruangan".
  mounted() {
    if (this.$el.scrollIntoView) this.$el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    this.$refs.ruangan.focus();
  },
  methods: {
    validasi() {
      const salah = {};
      if (!this.ruanganList.includes(this.form.ruangan)) salah.ruangan = 'Pilih ruangan dari daftar.';
      if (!this.form.instansi.trim()) salah.instansi = 'Nama instansi wajib diisi.';
      else if (this.form.instansi.trim().length > 100) salah.instansi = 'Nama instansi maksimal 100 karakter.';
      if (!this.form.telepon.trim()) salah.telepon = 'Nomor telepon wajib diisi.';
      else if (!SiperuApi.teleponValid(this.form.telepon)) salah.telepon = 'Nomor tidak valid. Contoh: 0812-3456-7890 atau +62 812 3456 7890.';
      if (!SiperuApi.tanggalValid(this.form.tanggal)) salah.tanggal = 'Isi tanggal pemakaian yang valid.';
      this.errors = Object.assign({}, salah, this.errors.surat ? { surat: this.errors.surat } : {});
      return Object.keys(salah).length === 0;
    },
    simpan() {
      if (this.memproses || this.menyimpan) return;
      if (!this.validasi()) return;
      let surat = { aksi: 'tetap' };
      if (this.suratBaru) surat = { aksi: 'ganti', data: this.suratBaru.data, thumb: this.suratBaru.thumb };
      else if (this.hapusSuratLama) surat = { aksi: 'hapus' };
      this.$emit('simpan', {
        item: {
          id: this.item ? this.item.id : '',
          ruangan: this.form.ruangan,
          instansi: this.form.instansi.trim(),
          telepon: this.form.telepon.trim().replace(/\s+/g, ' '),
          tanggal: this.form.tanggal
        },
        surat: surat
      });
    },
    async pilihFile(event) {
      const berkas = event.target.files[0];
      if (!berkas) return;
      this.memproses = true;
      try {
        this.suratBaru = await SiperuApi.bacaGambar(berkas);
        this.$delete(this.errors, 'surat');
      } catch (error) {
        this.$set(this.errors, 'surat', error.message);
      } finally {
        this.memproses = false;
        event.target.value = '';
      }
    },
    pakaiHariIni() {
      this.form.tanggal = SiperuApi.tanggalHariIni();
    },
    hapusSurat() {
      this.suratBaru = null;
      if (this.item && this.item.suratId) this.hapusSuratLama = true;
    },
    // Enter menyimpan, kecuali pada tombol dan kolom berkas.
    tekanEnter(event) {
      if (event.target.tagName === 'BUTTON' || event.target.type === 'file') return;
      event.preventDefault();
      this.simpan();
    }
  }
});
