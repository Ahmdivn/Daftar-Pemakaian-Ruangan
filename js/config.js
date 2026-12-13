'use strict';

/*
 * PANDUAN · config.js — pengaturan yang mungkin berubah
 * ------------------------------------------------------
 * Untuk apa? Menyimpan alamat backend di SATU tempat. Bila backend pindah,
 * cukup ganti di sini, tidak perlu mencari-cari di seluruh kode.
 *
 * 'use strict' (baris paling atas setiap file JS): mode ketat JavaScript.
 * Kesalahan yang biasanya diam-diam (misalnya lupa menulis const/let sehingga
 * tercipta variabel global) berubah menjadi error yang terlihat. Membantu
 * menemukan bug lebih cepat.
 *
 * Alamat ini adalah "Web App" Google Apps Script (lihat gas/Code.js).
 * Alamat ini boleh terlihat publik: siapa pun bisa memanggilnya, tetapi tanpa
 * token login yang sah backend akan menolak semua permintaan data.
 * Lihat juga bagian "Backend" di README.md.
 */
const SIPERU_API_URL = 'https://script.google.com/macros/s/AKfycbz1Lk0Us4ADPjERfngKWIRPB9gRUUzL2u8nuYkn_5D1dK7NHm9JgbCsSufZxf4yOohtaA/exec';
