'use strict';

// <room-form>: formulir tambah / edit pemakaian ruangan, termasuk unggah gambar surat bukti.
// Komponen tidak mengubah data induk; hasilnya dikirim lewat event "simpan".
Vue.component('room-form', {
  template: '#tpl-room-form',
  props: {
    item: { type: Object, default: null },            // null = tambah baru, objek = edit
    ruanganList: { type: Array, required: true }
  },
  data() {
    return {
      form: this.item ? SiperuApi.salin(this.item) : { ruangan: '', instansi: '', telepon: '', tanggal: SiperuApi.tanggalHariIni(), surat: '' },
      errors: {},
      memproses: false
    };
  },
  computed: {
    modeEdit() {
      return this.item !== null;
    }
  },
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
      if (this.memproses) return;
      if (!this.validasi()) return;
      this.$emit('simpan', {
        id: this.item ? this.item.id : SiperuApi.idBaru(),
        ruangan: this.form.ruangan,
        instansi: this.form.instansi.trim(),
        telepon: this.form.telepon.trim().replace(/\s+/g, ' '),
        tanggal: this.form.tanggal,
        surat: this.form.surat
      });
    },
    async pilihFile(event) {
      const berkas = event.target.files[0];
      if (!berkas) return;
      this.memproses = true;
      try {
        this.form.surat = await SiperuApi.bacaGambar(berkas);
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
      this.form.surat = '';
    },
    // Enter menyimpan, kecuali pada tombol dan kolom berkas.
    tekanEnter(event) {
      if (event.target.tagName === 'BUTTON' || event.target.type === 'file') return;
      event.preventDefault();
      this.simpan();
    }
  }
});
