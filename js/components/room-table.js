'use strict';

// <room-table>: daftar pemakaian ruangan + filter, cari, urutkan, tambah, edit, hapus, dan unggah surat bukti.
// Data berasal dari induk (props); perubahan dikirim balik lewat event
// ("simpan" dengan callback selesai(ok), dan "hapus").
Vue.component('room-table', {
  template: '#tpl-room-table',
  props: {
    daftar: { type: Array, required: true },
    ruanganList: { type: Array, required: true },
    memuat: { type: Boolean, default: false }
  },
  data() {
    return {
      filterRuangan: '',
      cari: '',
      urutan: 'ruangan',
      formTerbuka: false,
      itemEdit: null,
      kunciForm: 0,          // berubah tiap form dibuka agar formulir dibuat baru
      menyimpanForm: false,
      itemHapus: null,       // bukan null = modal hapus tampil
      suratLihat: null,      // bukan null = modal pratinjau gambar tampil
      gambarPenuh: '',
      memuatGambar: false,
      galatGambar: '',
      barisSibuk: {},        // id -> true selama unggah/hapus surat dari tabel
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
      return this.daftar.filter(item => !item.suratId).length;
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
      if (this.menyimpanForm) return;
      this.formTerbuka = false;
      this.itemEdit = null;
    },
    // Formulir ditutup hanya bila server berhasil menyimpan; bila gagal isinya tetap ada.
    simpan(muatan) {
      this.menyimpanForm = true;
      this.$emit('simpan', muatan, ok => {
        this.menyimpanForm = false;
        if (!ok) return;
        this.tutupForm();
        this.resetFilter();   // agar data yang baru disimpan tidak tersembunyi oleh filter
      });
    },
    mintaHapus(item) {
      this.itemHapus = item;
    },
    konfirmasiHapus() {
      this.$emit('hapus', this.itemHapus);
      this.itemHapus = null;
    },
    async lihatSurat(item) {
      this.suratLihat = item;
      this.gambarPenuh = '';
      this.galatGambar = '';
      this.memuatGambar = true;
      try {
        const data = await SiperuApi.ambilGambar(item.id);
        if (this.suratLihat === item) this.gambarPenuh = data;
      } catch (error) {
        if (this.suratLihat === item) this.galatGambar = error.message;
      } finally {
        this.memuatGambar = false;
      }
    },
    tutupSurat() {
      this.suratLihat = null;
      this.gambarPenuh = '';
    },
    dataItem(item) {
      return { id: item.id, ruangan: item.ruangan, instansi: item.instansi, telepon: item.telepon, tanggal: item.tanggal };
    },
    // Unggah langsung dari kolom "Surat Bukti" pada tabel.
    async unggahBaris(event, item) {
      const berkas = event.target.files[0];
      if (!berkas) return;
      this.galatUnggah = '';
      try {
        const gambar = await SiperuApi.bacaGambar(berkas);
        this.$set(this.barisSibuk, item.id, true);
        this.$emit('simpan', {
          item: this.dataItem(item),
          surat: { aksi: 'ganti', data: gambar.data, thumb: gambar.thumb },
          pesan: h => 'Surat bukti ' + h.instansi + ' berhasil diunggah.'
        }, () => this.$delete(this.barisSibuk, item.id));
      } catch (error) {
        this.galatUnggah = item.instansi + ': ' + error.message;
      } finally {
        event.target.value = '';
      }
    },
    hapusSuratBaris(item) {
      this.$set(this.barisSibuk, item.id, true);
      this.$emit('simpan', {
        item: this.dataItem(item),
        surat: { aksi: 'hapus' },
        pesan: h => 'Surat bukti ' + h.instansi + ' dihapus.'
      }, () => this.$delete(this.barisSibuk, item.id));
    }
  }
});
