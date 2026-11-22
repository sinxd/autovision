// Batas waktu pengisian laporan inspeksi (permintaan 22 Nov 2026).
// - Inspektor diberi 24 jam sejak inspeksi dimulai (form inspeksi dibuka pertama kali)
//   untuk mengirim laporan ke admin.
// - Bila admin mengembalikan laporan untuk revisi, atau inspeksi dialihkan ke
//   inspektor lain, hitungan diulang 24 jam.
// - 3 jam sebelum batas, inspektor mendapat pengingat (notifikasi + email).
// - Lewat batas: laporan tetap bisa dikirim, tetapi ditandai terlambat dan admin
//   mendapat notifikasi + email (lihat utils/inspectionDeadlineScheduler.js).
//
// Semua perhitungan waktu dilakukan oleh database (NOW()) agar tidak terpengaruh
// zona waktu server maupun browser. Kolom deadline_at bertipe TIMESTAMP.
const BATAS_INSPEKSI_JAM = 24;
const PENGINGAT_SEBELUM_JAM = 3;

// Nilai batas baru, dipakai di UPDATE/INSERT: deadline_at = SQL_BATAS_BARU
const SQL_BATAS_BARU = `DATE_ADD(NOW(), INTERVAL ${BATAS_INSPEKSI_JAM} HOUR)`;

// Sisa waktu dalam detik (negatif = sudah terlambat), mis. `${sqlSisaDetik('i')} AS sisa_detik`
const sqlSisaDetik = (alias) => `TIMESTAMPDIFF(SECOND, NOW(), ${alias}.deadline_at)`;

module.exports = { BATAS_INSPEKSI_JAM, PENGINGAT_SEBELUM_JAM, SQL_BATAS_BARU, sqlSisaDetik };
