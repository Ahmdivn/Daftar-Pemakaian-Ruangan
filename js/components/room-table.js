'use strict';

// <room-table>: daftar pemakaian ruangan + filter, cari, urutkan, tambah, edit, hapus, dan unggah surat bukti.
// Data berasal dari induk (props); perubahan dikirim balik lewat event.
Vue.component('room-table', {
  template: '#tpl-room-table',
  props: {
    daftar: { type: Array, required: true },
    ruanganList: { type: Array, required: true }
  },
  data() {
    return {
      filterRuangan: '',
      cari: '',
      urutan: 'ruangan',
      formTerbuka: false,
      itemEdit: null,
      kunciForm: 0,          // berubah tiap form dibuka agar formulir dibuat baru
      itemHapus: null,       // bukan null = modal hapus tampil
      suratLihat: null,      // bukan null = modal pratinjau gambar tampil
      galatUnggah: ''
    };
  },
  computed: {
    // Jumlah pemakaian per ruangan (dari seluruh data, tidak terpengaruh filter).
    hitungRuangan() {
      const hasil = {};
      this.ruanganList.forEach(r => { hasil[r] = 0; });
      this.daftar.forEach(item => { if (hasil[item.ruangan] !== undefined) hasil[item.ruangan]++; });
      return hasil;
    },
    tanpaSurat() {
      return this.daftar.filter(item => !item.surat).length;
    },
    tersaring() {
      const kata = this.cari.trim().toLowerCase();
      return this.daftar.filter(item => {
        if (this.filterRuangan && item.ruangan !== this.filterRuangan) return false;
        if (!kata) return true;
        return item.instansi.toLowerCase().includes(kata) || SiperuApi.tanggalIndo(item.tanggal).toLowerCase().includes(kata) || item.telepon.replace(/[\s\-]/g, '').includes(kata.replace(/[\s\-]/g, ''));
      });
    },
    tampil() {
      const urutRuangan = r => this.ruanganList.indexOf(r);
      return this.tersaring.slice().sort((a, b) => {
        if (this.urutan === 'instansi') return a.instansi.localeCompare(b.instansi, 'id');
        if (this.urutan === 'tanggal') return (a.tanggal || '9999').localeCompare(b.tanggal || '9999');
        return urutRuangan(a.ruangan) - urutRuangan(b.ruangan) || a.instansi.localeCompare(b.instansi, 'id');
      });
    }
  },
  methods: {
    tanggalIndo(teks) {
      return SiperuApi.tanggalIndo(teks);
    },
    resetFilter() {
      this.filterRuangan = '';
      this.cari = '';
      this.urutan = 'ruangan';
    },
    bukaTambah() {
      this.itemEdit = null;
      this.kunciForm++;
      this.formTerbuka = true;
    },
    bukaEdit(item) {
      this.itemEdit = item;
      this.kunciForm++;
      this.formTerbuka = true;
    },
    tutupForm() {
      this.formTerbuka = false;
      this.itemEdit = null;
    },
    simpan(data) {
      if (this.itemEdit) this.$emit('ubah', data);
      else this.$emit('tambah', data);
      this.tutupForm();
      this.resetFilter();   // agar data yang baru disimpan tidak tersembunyi oleh filter
    },
    mintaHapus(item) {
      this.itemHapus = item;
    },
    konfirmasiHapus() {
      this.$emit('hapus', this.itemHapus);
      this.itemHapus = null;
    },
    // Unggah langsung dari kolom "Surat Bukti" pada tabel.
    async unggahBaris(event, item) {
      const berkas = event.target.files[0];
      if (!berkas) return;
      this.galatUnggah = '';
      try {
        const surat = await SiperuApi.bacaGambar(berkas);
        this.$emit('ubah-surat', { id: item.id, surat: surat });
      } catch (error) {
        this.galatUnggah = item.instansi + ': ' + error.message;
      } finally {
        event.target.value = '';
      }
    },
    hapusSuratBaris(item) {
      this.$emit('ubah-surat', { id: item.id, surat: '' });
    }
  }
});
