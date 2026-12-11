'use strict';

// Filter Vue: {{ '2026-12-15' | tanggalIndo }} -> "15 Desember 2026"
Vue.filter('tanggalIndo', function (teks) {
  return SiperuApi.tanggalIndo(teks);
});
