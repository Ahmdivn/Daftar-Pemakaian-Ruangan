'use strict';

// <akun-panel>: kelola akun login (khusus admin): daftar, tambah, edit nama/peran, reset sandi, hapus.
// Data akun diambil langsung dari server; galat sesi diteruskan ke induk lewat event "galat".
/*
 * PANDUAN · components/akun-panel.js — kelola akun (khusus admin)
 * ----------------------------------------------------------------
 * Konsep: AUTENTIKASI vs OTORISASI
 *  - Autentikasi = "Anda siapa?" (login dengan username + kata sandi).
 *  - Otorisasi   = "Anda boleh apa?" (peran: admin boleh kelola akun,
 *                  pengguna hanya mengelola data ruangan).
 * Ini disebut RBAC (Role-Based Access Control): hak akses ditentukan oleh peran.
 *
 * Berbeda dengan room-table, komponen ini mengambil datanya SENDIRI dari server
 * (created → muat()). Alasannya: daftar akun hanya dibutuhkan di halaman ini,
 * jadi tidak perlu disimpan di root.
 *
 * Aturan pengaman (diperiksa juga di backend):
 *  - admin tidak bisa menghapus atau menurunkan peran akunnya sendiri, sehingga
 *    selalu ada minimal satu admin dan tidak ada yang "terkunci di luar".
 *  - kata sandi minimal 8 karakter.
 */
Vue.component('akun-panel', {
  template: '#tpl-akun-panel',
  props: {
    pengguna: { type: Object, required: true }
  },
  data() {
    return {
      akun: [],
      memuat: false,
      galatMuat: '',
      formTerbuka: false,
      modeBaru: true,
      form: { username: '', nama: '', peran: 'pengguna', password: '' },
      lihat: false,
      errors: {},
      galatForm: '',
      menyimpan: false,
      akunHapus: null,
      menghapus: false
    };
  },
  created() {
    this.muat();
  },
  methods: {
    diriSendiri(a) {
      return a.username.toLowerCase() === this.pengguna.username.toLowerCase();
    },
    async muat() {
      this.memuat = true;
      this.galatMuat = '';
      try {
        this.akun = await SiperuApi.akunDaftar();
      } catch (error) {
        if (error.kode === 'SESI' || error.kode === 'AKSES') this.$emit('galat', error);
        else this.galatMuat = error.message;
      } finally {
        this.memuat = false;
      }
    },
    bukaTambah() {
      this.modeBaru = true;
      this.form = { username: '', nama: '', peran: 'pengguna', password: '' };
      this.bukaForm();
    },
    bukaEdit(a) {
      this.modeBaru = false;
      this.form = { username: a.username, nama: a.nama, peran: a.peran, password: '' };
      this.bukaForm();
    },
    bukaForm() {
      this.errors = {};
      this.galatForm = '';
      this.lihat = false;
      this.formTerbuka = true;
      this.$nextTick(() => {
        const el = this.modeBaru ? this.$refs.username : this.$refs.nama;
        if (el) el.focus();
      });
    },
    tutupForm() {
      if (!this.menyimpan) this.formTerbuka = false;
    },
    validasi() {
      const salah = {};
      if (this.modeBaru && !/^[A-Za-z0-9._-]{3,30}$/.test(this.form.username.trim())) {
        salah.username = 'Username 3–30 karakter: huruf, angka, titik, garis bawah, atau tanda minus.';
      }
      if (!this.form.nama.trim()) salah.nama = 'Nama wajib diisi.';
      if (this.modeBaru && !this.form.password) salah.password = 'Kata sandi awal wajib diisi.';
      else if (this.form.password && this.form.password.length < 8) salah.password = 'Kata sandi minimal 8 karakter.';
      this.errors = salah;
      return Object.keys(salah).length === 0;
    },
    async simpan() {
      if (this.menyimpan || !this.validasi()) return;
      this.menyimpan = true;
      this.galatForm = '';
      try {
        await SiperuApi.akunSimpan({
          baru: this.modeBaru,
          username: this.form.username.trim(),
          nama: this.form.nama.trim(),
          peran: this.form.peran,
          password: this.form.password
        });
        this.$emit('info', this.modeBaru ? 'Akun ' + this.form.username.trim() + ' berhasil dibuat.'
                                         : 'Akun ' + this.form.username + ' berhasil diperbarui.');
        this.menyimpan = false;
        this.formTerbuka = false;
        this.muat();
      } catch (error) {
        this.menyimpan = false;
        if (error.kode === 'SESI' || error.kode === 'AKSES') this.$emit('galat', error);
        else this.galatForm = error.message;
      }
    },
    async konfirmasiHapus() {
      const a = this.akunHapus;
      if (!a || this.menghapus) return;
      this.menghapus = true;
      try {
        await SiperuApi.akunHapus(a.username);
        this.akun = this.akun.filter(x => x.username !== a.username);
        this.$emit('info', 'Akun ' + a.username + ' telah dihapus.');
      } catch (error) {
        this.$emit('galat', error);
      } finally {
        this.menghapus = false;
        this.akunHapus = null;
      }
    }
  }
});
