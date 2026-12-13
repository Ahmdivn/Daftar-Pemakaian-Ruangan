'use strict';

/*
 * PANDUAN · filters.js — filter tampilan Vue
 * -------------------------------------------
 * Filter = fungsi kecil untuk MEMFORMAT nilai saat ditampilkan, tanpa
 * mengubah datanya. Dipakai di template dengan tanda pipa "|":
 *     {{ item.tanggal | tanggalIndo }}   →   "2026-12-15" tampil "15 Desember 2026"
 *
 * Kenapa tanggal disimpan "2026-12-15" (format ISO) tetapi ditampilkan
 * "15 Desember 2026"? Format ISO mudah diurutkan dan dibandingkan oleh komputer
 * ("2026-12-15" < "2027-01-02" benar secara teks), sedangkan format Indonesia
 * enak dibaca manusia. Prinsipnya: simpan dalam format mesin, tampilkan dalam
 * format manusia.
 *
 * Vue.filter(...) mendaftarkan filter GLOBAL, jadi bisa dipakai di semua template.
 * (Catatan: filter hanya ada di Vue 2; di Vue 3 diganti dengan memanggil fungsi biasa.)
 */
Vue.filter('tanggalIndo', function (teks) {
  return SiperuApi.tanggalIndo(teks);
});
