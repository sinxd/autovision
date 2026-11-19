// ─────────────────────────────────────────────────────────────────────────────
// Komunikasi waktu nyata (Socket.IO) untuk fitur percakapan.
//
// Alur:
//  1. Saat halaman chat dibuka, frontend terhubung ke server Socket.IO sambil
//     menyertakan token login (JWT) yang sama dengan REST API.
//  2. Server memverifikasi token dan status akun, lalu memasukkan koneksi ke
//     kanal (room) milik pengguna tersebut: "user:<id>". Pengguna tidak bisa
//     memilih kanal sendiri, sehingga tidak dapat menguping percakapan orang lain.
//  3. Pesan tetap DIKIRIM lewat REST (POST /api/chat/messages) agar tervalidasi
//     dan tersimpan di basis data sebagai riwayat. Setelah tersimpan, server
//     langsung meneruskan pesan itu ke kanal pengirim dan penerima lewat event
//     "chat:message", sehingga muncul tanpa memuat ulang halaman.
// ─────────────────────────────────────────────────────────────────────────────
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

let io = null;

const kanalUser = (userId) => `user:${Number(userId)}`;

function init(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
  });

  // Autentikasi saat handshake: tanpa token yang valid, koneksi ditolak.
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) return next(new Error('Not authorized, no token'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const [rows] = await db.execute('SELECT id, role, is_active FROM users WHERE id = ?', [decoded.id]);
      if (rows.length === 0 || !rows[0].is_active) return next(new Error('Not authorized'));
      socket.data.userId = Number(rows[0].id);
      socket.data.role = rows[0].role;
      next();
    } catch (e) {
      next(new Error('Not authorized, token failed'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(kanalUser(socket.data.userId));
  });

  return io;
}

// Kirim event ke seluruh koneksi milik satu pengguna (bisa beberapa tab/perangkat).
function emitToUser(userId, event, payload) {
  if (!io || !userId) return;
  io.to(kanalUser(userId)).emit(event, payload);
}

// Teruskan pesan chat yang BARU SAJA disimpan ke pengirim & penerimanya.
async function teruskanPesanChat(chatId) {
  if (!io || !chatId) return;
  try {
    const [rows] = await db.execute('SELECT * FROM chats WHERE id = ?', [chatId]);
    if (rows.length === 0) return;
    const pesan = rows[0];
    emitToUser(pesan.receiver_id, 'chat:message', pesan);
    if (Number(pesan.sender_id) !== Number(pesan.receiver_id)) {
      emitToUser(pesan.sender_id, 'chat:message', pesan);
    }
  } catch (e) {
    // Gagal meneruskan tidak boleh menggagalkan pengiriman; frontend tetap
    // punya polling cadangan.
    console.error('[realtime] teruskan pesan:', e.message);
  }
}

module.exports = { init, emitToUser, teruskanPesanChat };
