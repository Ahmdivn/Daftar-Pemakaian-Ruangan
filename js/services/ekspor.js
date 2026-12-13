'use strict';

// Ekspor laporan pemakaian ruangan ke Excel (.xlsx) dan PDF (lewat dialog cetak browser).
// Tanpa library luar: berkas .xlsx dibuat sendiri (ZIP tanpa kompresi berisi XML SpreadsheetML).
/*
 * PANDUAN · services/ekspor.js — ekspor Excel & PDF
 * --------------------------------------------------
 * Fakta menarik: berkas .xlsx sebenarnya adalah berkas ZIP berisi beberapa
 * file XML. (Coba ganti nama laporan.xlsx menjadi laporan.zip lalu buka.)
 *   [Content_Types].xml      daftar jenis isi paket
 *   _rels/.rels              "peta" menuju workbook
 *   xl/workbook.xml          daftar sheet
 *   xl/worksheets/sheet1.xml isi sel (baris <row>, sel <c>)
 *   xl/styles.xml            gaya: huruf tebal, warna, format tanggal
 * Kode di bawah menulis XML itu sebagai teks, lalu membungkusnya jadi ZIP
 * (_zip). Biasanya orang memakai library seperti SheetJS (±1 MB); di sini
 * dibuat sendiri supaya aplikasi tetap ringan dan tanpa ketergantungan.
 *
 * Tanggal di Excel disimpan sebagai ANGKA: jumlah hari sejak 30 Desember 1899
 * (serialTanggal). Karena itu kolom tanggal hasil ekspor bisa diurutkan dan
 * dihitung, bukan sekadar teks.
 *
 * esc(): "escaping" karakter & < > " menjadi &amp; &lt; dst. Tanpa ini, nama
 * instansi yang mengandung "<" akan merusak XML/HTML (dan di HTML bisa menjadi
 * celah keamanan XSS). Prinsip: data dari pengguna selalu di-escape sebelum
 * disisipkan ke HTML/XML.
 *
 * PDF: browser sudah pandai mencetak HTML menjadi PDF. Jadi kita menyusun
 * halaman laporan HTML di <iframe> tersembunyi lalu memanggil print();
 * pengguna memilih "Simpan sebagai PDF". @page di CSS laporan mengatur ukuran
 * kertas (A4 mendatar) dan margin.
 */
const SiperuEkspor = {
  KOLOM: ['No', 'Ruangan', 'Tanggal', 'Nama Instansi', 'Nomor Telepon', 'Surat Bukti'],

  // info: { judul, periode, filter, oleh }
  baris(daftar) {
    return daftar.map((item, i) => [i + 1, item.ruangan, item.tanggal, item.instansi, item.telepon, item.suratId ? 'Ada' : 'Belum']);
  },

  namaBerkas(info, ext) {
    const bagian = ['SIPERU', 'Pemakaian-Ruangan'];
    if (info.dari || info.sampai) bagian.push((info.dari || 'awal') + '_sd_' + (info.sampai || 'akhir'));
    else bagian.push(SiperuApi.tanggalHariIni());
    return bagian.join('_') + '.' + ext;
  },

  // ---------------- Excel ----------------
  excel(daftar, info) {
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
    const kolomHuruf = i => String.fromCharCode(65 + i);
    const teks = (ref, v, s) => '<c r="' + ref + '" t="inlineStr"' + (s ? ' s="' + s + '"' : '') + '><is><t xml:space="preserve">' + esc(v) + '</t></is></c>';
    const angka = (ref, v, s) => '<c r="' + ref + '"' + (s ? ' s="' + s + '"' : '') + '><v>' + v + '</v></c>';
    const serialTanggal = iso => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
      return m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000 : null;
    };

    const rows = [];
    let r = 1;
    rows.push('<row r="' + r + '">' + teks('A' + r, info.judul, 3) + '</row>'); r++;
    rows.push('<row r="' + r + '">' + teks('A' + r, 'Periode: ' + info.periode) + '</row>'); r++;
    if (info.filter) { rows.push('<row r="' + r + '">' + teks('A' + r, info.filter) + '</row>'); r++; }
    rows.push('<row r="' + r + '">' + teks('A' + r, 'Dicetak: ' + info.dicetak + (info.oleh ? ' oleh ' + info.oleh : '')) + '</row>'); r++;
    r++;
    const barisKepala = r;
    rows.push('<row r="' + r + '">' + this.KOLOM.map((k, i) => teks(kolomHuruf(i) + r, k, 1)).join('') + '</row>'); r++;
    this.baris(daftar).forEach(b => {
      const sel = b.map((v, i) => {
        const ref = kolomHuruf(i) + r;
        if (i === 0) return angka(ref, v, 4);
        if (i === 2) { const s = serialTanggal(v); return s === null ? teks(ref, v, 4) : angka(ref, s, 2); }
        return teks(ref, v, 4);
      });
      rows.push('<row r="' + r + '">' + sel.join('') + '</row>'); r++;
    });
    const akhir = r - 1;

    const lebar = [6, 16, 14, 42, 20, 13];
    const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + barisKepala + '" topLeftCell="A' + (barisKepala + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<cols>' + lebar.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols>' +
      '<sheetData>' + rows.join('') + '</sheetData>' +
      (akhir > barisKepala ? '<autoFilter ref="A' + barisKepala + ':F' + akhir + '"/>' : '') +
      '<pageSetup orientation="landscape" paperSize="9"/>' +
      '</worksheet>';

    const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>' +
      '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
      '<font><sz val="11"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="14"/><name val="Calibri"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF1F3A5F"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left style="thin"><color rgb="FFCFC6B4"/></left><right style="thin"><color rgb="FFCFC6B4"/></right>' +
      '<top style="thin"><color rgb="FFCFC6B4"/></top><bottom style="thin"><color rgb="FFCFC6B4"/></bottom><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="5">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +                                        // 0 biasa
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' + // 1 kepala
      '<xf numFmtId="164" fontId="2" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf>' + // 2 tanggal
      '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +                         // 3 judul
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf>' + // 4 sel tabel
      '</cellXfs></styleSheet>';

    const berkas = {
      '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>',
      '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
      'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="Pemakaian" sheetId="1" r:id="rId1"/></sheets>' +
        (akhir > barisKepala ? '<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Pemakaian!$A$' + barisKepala + ':$F$' + akhir + '</definedName></definedNames>' : '') +
        '</workbook>',
      'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>',
      'xl/worksheets/sheet1.xml': sheet,
      'xl/styles.xml': styles
    };
    const blob = new Blob([this._zip(berkas)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    this._unduh(blob, this.namaBerkas(info, 'xlsx'));
  },

  // ZIP tanpa kompresi (metode "store").
  // PANDUAN (lanjutan, boleh dilewati): format ZIP = untuk setiap file ada
  // "local header" (nama, ukuran, CRC32) + isinya, lalu di akhir ada "central
  // directory" (daftar isi) + "end record". CRC32 adalah checksum untuk
  // mendeteksi file rusak. DataView dipakai untuk menulis angka biner
  // little-endian sesuai spesifikasi ZIP. Awalan _ pada nama fungsi =
  // kebiasaan untuk menandai fungsi "internal", tidak dipanggil dari luar.
  _zip(berkas) {
    const enc = new TextEncoder();
    const tabel = this._tabelCrc || (this._tabelCrc = (() => {
      const t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
      return t;
    })());
    const crc32 = data => { let c = 0xFFFFFFFF; for (let i = 0; i < data.length; i++) c = tabel[(c ^ data[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    const lokal = [];
    const pusat = [];
    let offset = 0;
    Object.keys(berkas).forEach(nama => {
      const namaB = enc.encode(nama);
      const data = enc.encode(berkas[nama]);
      const crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, 0, true); h.setUint16(12, 33, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, namaB.length, true); h.setUint16(28, 0, true);
      lokal.push(new Uint8Array(h.buffer), namaB, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, 0, true); c.setUint16(14, 33, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, namaB.length, true); c.setUint32(42, offset, true);
      pusat.push(new Uint8Array(c.buffer), namaB);
      offset += 30 + namaB.length + data.length;
    });
    const ukuranPusat = pusat.reduce((s, b) => s + b.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, Object.keys(berkas).length, true); e.setUint16(10, Object.keys(berkas).length, true);
    e.setUint32(12, ukuranPusat, true); e.setUint32(16, offset, true);
    return new Blob(lokal.concat(pusat, [new Uint8Array(e.buffer)]));
  },

  // PANDUAN: cara memicu unduhan dari JavaScript: Blob (data biner di memori) →
  // URL sementara (createObjectURL) → link <a download> yang diklik otomatis →
  // URL dilepas lagi (revokeObjectURL) agar memori tidak terbuang.
  _unduh(blob, nama) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  // ---------------- PDF ----------------
  // Membuka dialog cetak berisi laporan rapi; pilih "Simpan sebagai PDF" sebagai printer.
  pdf(daftar, info, ruanganList) {
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const logo = new URL('assets/img/logo.png', location.href).href;
    const rekap = ruanganList.map(r => '<span><b>' + daftar.filter(d => d.ruangan === r).length + '</b> ' + esc(r) + '</span>').join('');
    const isi = this.baris(daftar).map(b =>
      '<tr><td>' + b[0] + '</td><td>' + esc(b[1]) + '</td><td>' + esc(SiperuApi.tanggalIndo(b[2])) + '</td><td>' + esc(b[3]) +
      '</td><td>' + esc(b[4]) + '</td><td>' + esc(b[5]) + '</td></tr>').join('');
    const html = '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>' + esc(this.namaBerkas(info, 'pdf').replace(/\.pdf$/, '')) + '</title><style>' +
      '@page { size: A4 landscape; margin: 14mm; }' +
      'body { font-family: "Segoe UI", Arial, sans-serif; color: #17263c; font-size: 11pt; margin: 0; }' +
      '.kepala { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #1f3a5f; padding-bottom: 10px; margin-bottom: 12px; }' +
      '.kepala img { width: 52px; height: 52px; object-fit: contain; }' +
      'h1 { font-size: 17pt; margin: 0; } .sub { margin: 2px 0 0; color: #4a5a70; }' +
      '.meta { display: grid; grid-template-columns: auto 1fr; gap: 2px 12px; margin: 0 0 10px; font-size: 10pt; } .meta dt { font-weight: 700; } .meta dd { margin: 0; }' +
      '.rekap { display: flex; gap: 18px; flex-wrap: wrap; margin: 0 0 12px; font-size: 10pt; } .rekap b { font-size: 12pt; }' +
      'table { width: 100%; border-collapse: collapse; font-size: 10pt; } thead { display: table-header-group; }' +
      'th { background: #1f3a5f; color: #fff; text-align: left; padding: 6px 8px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }' +
      'td { border-bottom: 1px solid #cfc6b4; padding: 6px 8px; vertical-align: top; } tr { page-break-inside: avoid; }' +
      'td:first-child, th:first-child { width: 32px; text-align: right; }' +
      '.kosong { text-align: center; color: #66758a; padding: 18px; }' +
      '</style></head><body>' +
      '<div class="kepala"><img src="' + esc(logo) + '" alt=""><div><h1>' + esc(info.judul) + '</h1><p class="sub">SIPERU · Sekertariat Manggala Wanabakti</p></div></div>' +
      '<dl class="meta"><dt>Periode</dt><dd>' + esc(info.periode) + '</dd>' +
      (info.filter ? '<dt>Filter</dt><dd>' + esc(info.filter) + '</dd>' : '') +
      '<dt>Jumlah</dt><dd>' + daftar.length + ' pemakaian</dd>' +
      '<dt>Dicetak</dt><dd>' + esc(info.dicetak + (info.oleh ? ' oleh ' + info.oleh : '')) + '</dd></dl>' +
      '<div class="rekap">' + rekap + '</div>' +
      '<table><thead><tr>' + this.KOLOM.map(k => '<th>' + esc(k) + '</th>').join('') + '</tr></thead><tbody>' +
      (isi || '<tr><td colspan="6" class="kosong">Tidak ada data pemakaian.</td></tr>') + '</tbody></table>' +
      '</body></html>';

    // Cetak lewat iframe tersembunyi (tidak diblokir popup blocker).
    const bingkai = document.createElement('iframe');
    bingkai.setAttribute('aria-hidden', 'true');
    bingkai.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(bingkai);
    const doc = bingkai.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();
    // Judul halaman dipakai browser sebagai nama berkas PDF yang disarankan.
    const judulLama = document.title;
    document.title = this.namaBerkas(info, 'pdf').replace(/\.pdf$/, '');
    const buang = () => { document.title = judulLama; if (bingkai.parentNode) bingkai.remove(); };
    const cetak = () => {
      bingkai.contentWindow.onafterprint = () => setTimeout(buang, 100);
      bingkai.contentWindow.focus();
      bingkai.contentWindow.print();
      setTimeout(buang, 60000);   // cadangan bila afterprint tidak terpicu
    };
    const gambar = doc.querySelector('img');
    if (gambar && !gambar.complete) { gambar.onload = cetak; gambar.onerror = cetak; } else setTimeout(cetak, 50);
  }
};
