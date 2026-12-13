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
      dariTanggal: '',
      sampaiTanggal: '',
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
    rentangTerbalik() {
      return Boolean(this.dariTanggal && this.sampaiTanggal && this.dariTanggal > this.sampaiTanggal);
    },
    tersaring() {
      const kata = this.cari.trim().toLowerCase();
      // Tanggal berformat "YYYY-MM-DD", jadi bisa dibandingkan sebagai teks.
      let dari = this.dariTanggal;
      let sampai = this.sampaiTanggal;
      if (this.rentangTerbalik) { dari = this.sampaiTanggal; sampai = this.dariTanggal; }
      return this.daftar.filter(item => {
        if (this.filterRuangan && item.ruangan !== this.filterRuangan) return false;
        if (dari && !(item.tanggal >= dari)) return false;
        if (sampai && !(item.tanggal <= sampai)) return false;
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
      this.dariTanggal = '';
      this.sampaiTanggal = '';
      this.cari = '';
      this.urutan = 'ruangan';
    },
    // Rentang cepat: geser = 0 bulan ini, -1 bulan lalu.
    pakaiBulan(geser) {
      const d = new Date();
      const awal = new Date(d.getFullYear(), d.getMonth() + geser, 1);
      const akhir = new Date(d.getFullYear(), d.getMonth() + geser + 1, 0);
      const iso = t => t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
      this.dariTanggal = iso(awal);
      this.sampaiTanggal = iso(akhir);
    },
    infoLaporan() {
      let dari = this.dariTanggal;
      let sampai = this.sampaiTanggal;
      if (this.rentangTerbalik) { dari = this.sampaiTanggal; sampai = this.dariTanggal; }
      let periode = 'Semua tanggal';
      if (dari && sampai) periode = dari === sampai ? SiperuApi.tanggalIndo(dari) : SiperuApi.tanggalIndo(dari) + ' s.d. ' + SiperuApi.tanggalIndo(sampai);
      else if (dari) periode = 'Mulai ' + SiperuApi.tanggalIndo(dari);
      else if (sampai) periode = 'Sampai ' + SiperuApi.tanggalIndo(sampai);
      const filter = [];
      if (this.filterRuangan) filter.push('Ruangan: ' + this.filterRuangan);
      if (this.cari.trim()) filter.push('Pencarian: "' + this.cari.trim() + '"');
      const sesi = SiperuApi.bacaSesi();
      const kini = new Date();
      return {
        judul: 'Laporan Pemakaian Ruangan',
        periode: periode,
        filter: filter.join(' · '),
        dari: dari,
        sampai: sampai,
        oleh: sesi ? sesi.nama : '',
        dicetak: SiperuApi.tanggalIndo(SiperuApi.tanggalHariIni()) + ' ' + String(kini.getHours()).padStart(2, '0') + ':' + String(kini.getMinutes()).padStart(2, '0')
      };
    },
    // Yang diekspor = persis yang tampil di tabel (filter dan urutan yang sedang aktif).
    dataLaporan() {
      return this.tampil;
    },
    eksporExcel() {
      SiperuEkspor.excel(this.dataLaporan(), this.infoLaporan());
    },
    eksporPdf() {
      SiperuEkspor.pdf(this.dataLaporan(), this.infoLaporan(), this.ruanganList);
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
