const db = require('../config/db');
let diLuarJamKerja = () => false;
let balasanDiLuarJamKerja = async () => {};
try { ({ diLuarJamKerja, balasanDiLuarJamKerja } = require('../utils/autoChat')); }
catch (e) { console.error('[chat] autoChat tidak dimuat:', e.message); }
const { sendEmail, emailTemplate } = require('../utils/sendEmail');
const { teruskanPesanChat } = require('../utils/realtime');

// @desc    Get all chat contacts (users who have sent/received messages)
// @route   GET /api/chat/contacts
// @access  Private
const getContacts = async (req, res) => {
  try {
    const userId = req.user.id;
    const role = req.user.role;

    // (1) Kontak dari RIWAYAT percakapan yang sudah ada.
    const [riwayat] = await db.execute(
      `SELECT u.id, u.name, u.email, u.role, u.avatar,
              MAX(c.created_at) AS last_message_at,
              SUM(CASE WHEN c.receiver_id = ? AND c.is_read = 0 THEN 1 ELSE 0 END) AS unread_count,
              (SELECT c2.message FROM chats c2
                 WHERE (c2.sender_id = u.id AND c2.receiver_id = ?)
                    OR (c2.sender_id = ? AND c2.receiver_id = u.id)
                 ORDER BY c2.created_at DESC LIMIT 1) AS last_message
       FROM users u
       JOIN chats c ON (u.id = c.sender_id OR u.id = c.receiver_id)
       WHERE (c.sender_id = ? OR c.receiver_id = ?) AND u.id != ?
       GROUP BY u.id, u.name, u.email, u.role, u.avatar
       ORDER BY last_message_at DESC`,
      [userId, userId, userId, userId, userId, userId]
    );

    // (2) Kontak POTENSIAL dari relasi booking, agar percakapan dapat dimulai
    //     tanpa harus ada pesan lebih dulu. Sebelumnya daftar kontak hanya
    //     diambil dari riwayat chat, sehingga pengguna baru melihat halaman
    //     kosong dan tidak punya cara memulai percakapan.
    let sqlPotensial = null;
    let paramsPotensial = [];

    if (role === 'customer') {
      // Inspektor yang ditugaskan pada booking milik customer + seluruh admin.
      sqlPotensial = `
        SELECT DISTINCT u.id, u.name, u.email, u.role, u.avatar
        FROM users u
        WHERE u.is_active = 1 AND u.id != ? AND (
          u.role = 'admin'
          OR u.id IN (
            SELECT b.inspector_id FROM bookings b
            WHERE b.customer_id = ? AND b.inspector_id IS NOT NULL
              AND b.status NOT IN ('cancelled')
          )
        )`;
      paramsPotensial = [userId, userId];
    } else if (role === 'inspector') {
      // Customer dari booking yang ditugaskan ke inspektor ini + seluruh admin.
      sqlPotensial = `
        SELECT DISTINCT u.id, u.name, u.email, u.role, u.avatar
        FROM users u
        WHERE u.is_active = 1 AND u.id != ? AND (
          u.role = 'admin'
          OR u.id IN (
            SELECT b.customer_id FROM bookings b
            WHERE b.inspector_id = ? AND b.status NOT IN ('cancelled')
          )
        )`;
      paramsPotensial = [userId, userId];
    } else if (role === 'admin') {
      // Admin dapat menghubungi pihak yang terlibat pada booking yang masih
      // berjalan (customer maupun inspektor).
      sqlPotensial = `
        SELECT DISTINCT u.id, u.name, u.email, u.role, u.avatar
        FROM users u
        WHERE u.is_active = 1 AND u.id != ? AND u.id IN (
          SELECT b.customer_id FROM bookings b
          WHERE b.status NOT IN ('cancelled', 'completed')
          UNION
          SELECT b.inspector_id FROM bookings b
          WHERE b.inspector_id IS NOT NULL
            AND b.status NOT IN ('cancelled', 'completed')
        )`;
      paramsPotensial = [userId];
    }

    let potensial = [];
    if (sqlPotensial) {
      const [rows] = await db.execute(sqlPotensial, paramsPotensial);
      potensial = rows;
    }

    // (3) Gabungkan: riwayat lebih diutamakan, kontak potensial hanya ditambahkan
    //     bila belum ada. Kontak baru diberi nilai kosong agar tampil di bawah.
    const hasil = riwayat.map((ct) => ({
      ...ct,
      unread_count: Number(ct.unread_count) || 0,
    }));
    const sudahAda = new Set(hasil.map((c) => Number(c.id)));
    for (const p of potensial) {
      if (sudahAda.has(Number(p.id))) continue;
      hasil.push({
        ...p,
        last_message_at: null,
        last_message: null,
        unread_count: 0,
      });
    }

    res.json(hasil);
  } catch (error) {
    console.error('[chat] getContacts:', error.message);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get messages for a specific conversation
// @route   GET /api/chat/messages/:otherUserId
// @access  Private
const getMessages = async (req, res) => {
  try {
    const userId = req.user.id;
    const otherUserId = req.params.otherUserId;

    const [messages] = await db.execute(
      `SELECT * FROM chats 
       WHERE (sender_id = ? AND receiver_id = ?) 
          OR (sender_id = ? AND receiver_id = ?)
       ORDER BY created_at ASC`,
      [userId, otherUserId, otherUserId, userId]
    );

    // Tandai pesan dari lawan bicara sebagai sudah dibaca
    await db.execute(
      'UPDATE chats SET is_read = 1 WHERE receiver_id = ? AND sender_id = ? AND is_read = 0',
      [userId, otherUserId]
    );

    res.json(messages);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Send a message
// @route   POST /api/chat/messages
// @access  Private
const sendMessage = async (req, res) => {
  const { receiver_id, booking_id } = req.body;
  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
  const sender_id = req.user.id;

  try {
    if (!message) return res.status(400).json({ message: 'Pesan tidak boleh kosong.' });
    if (message.length > 2000) return res.status(400).json({ message: 'Pesan terlalu panjang (maksimal 2000 karakter).' });
    const [penerima] = await db.execute('SELECT id, is_active FROM users WHERE id = ?', [receiver_id || 0]);
    if (penerima.length === 0 || Number(receiver_id) === Number(sender_id)) {
      return res.status(400).json({ message: 'Penerima pesan tidak valid.' });
    }
    // (#15) Batas waktu chat: customer hanya boleh mengirim pesan ke inspektor
    // sampai 3 hari setelah laporan inspeksi selesai (completed_at).
    const CHAT_EXPIRY_DAYS = 3;
    if (req.user.role === 'customer') {
      const [rcvRole] = await db.execute('SELECT role FROM users WHERE id = ?', [receiver_id]);
      if (rcvRole.length && rcvRole[0].role === 'inspector') {
        const [rows] = await db.execute(
          `SELECT b.status, i.completed_at
           FROM bookings b
           LEFT JOIN inspections i ON i.booking_id = b.id
           WHERE b.customer_id = ? AND b.inspector_id = ?`,
          [sender_id, receiver_id]
        );
        if (rows.length > 0) {
          const now = Date.now();
          const maxMs = CHAT_EXPIRY_DAYS * 24 * 60 * 60 * 1000;
          const allowed = rows.some((r) => {
            if (r.status !== 'completed') return true; // inspeksi masih berjalan
            if (r.completed_at) {
              const t = new Date(r.completed_at).getTime();
              return !isNaN(t) && (now - t) <= maxMs;
            }
            return false;
          });
          if (!allowed) {
            return res.status(403).json({
              message: `Masa konsultasi dengan inspektor telah berakhir (maksimal ${CHAT_EXPIRY_DAYS} hari setelah laporan inspeksi selesai).`
            });
          }
        }
      }
    }

    const [hasil] = await db.execute(
      'INSERT INTO chats (sender_id, receiver_id, message, booking_id) VALUES (?, ?, ?, ?)',
      [sender_id, receiver_id, message, booking_id || null]
    );
    // Teruskan secara waktu nyata ke pengirim & penerima (Socket.IO).
    await teruskanPesanChat(hasil.insertId);
    // Catatan: TIDAK mengirim email per pesan (terlalu banyak/berat).
    // Email reminder dikirim terpisah oleh chatReminderScheduler bila pesan
    // belum dibaca > 1 jam. Kesadaran cepat di app lewat badge unread.

    // Balasan otomatis bila customer menghubungi ADMIN di luar jam kerja,
    // agar tidak merasa pesannya tidak tersampaikan. Dibatasi satu kali per
    // beberapa jam (lihat utils/autoChat.js) supaya tidak membanjiri.
    if (req.user.role === 'customer' && diLuarJamKerja()) {
      try {
        const [rcv] = await db.execute('SELECT role FROM users WHERE id = ?', [receiver_id]);
        if (rcv.length && rcv[0].role === 'admin') {
          await balasanDiLuarJamKerja(receiver_id, sender_id, booking_id || null);
        }
      } catch (e) { console.error('[chat] balasan otomatis:', e.message); }
    }

    res.status(201).json({ message: 'Message sent', id: hasil.insertId });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Profil singkat lawan chat (dibuka dengan mengklik nama di kepala chat)
// @route   GET /api/chat/profile/:userId
// @access  Private. Admin memakai profil lengkap di /api/admin/users/:id/profile;
//          customer & inspektor hanya mendapat info yang pantas dilihat lawan chat.
const getChatProfile = async (req, res) => {
  try {
    const saya = req.user;
    const targetId = Number(req.params.userId);
    const [rows] = await db.execute(
      `SELECT u.id, u.name, u.role, u.avatar, u.phone, c.name AS city_name
       FROM users u LEFT JOIN cities c ON c.id = u.city_id
       WHERE u.id = ?`,
      [targetId]
    );
    const u = rows[0];
    if (!u) return res.status(404).json({ message: 'Pengguna tidak ditemukan.' });

    // Profil admin boleh dilihat siapa saja. Selain itu harus ada hubungan nyata:
    // pernah berkirim pesan atau terhubung lewat booking.
    if (u.role !== 'admin' && saya.role !== 'admin') {
      const [[rel]] = await db.execute(
        `SELECT (EXISTS(SELECT 1 FROM chats
                         WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))
              OR EXISTS(SELECT 1 FROM bookings
                         WHERE (customer_id = ? AND inspector_id = ?) OR (customer_id = ? AND inspector_id = ?))) AS ada`,
        [saya.id, targetId, targetId, saya.id, saya.id, targetId, targetId, saya.id]
      );
      if (!Number(rel.ada)) return res.status(403).json({ message: 'Anda tidak memiliki akses ke profil ini.' });
    }

    const profil = { id: u.id, name: u.name, role: u.role, avatar: u.avatar };
    if (u.role === 'inspector') {
      const [[r]] = await db.execute(
        'SELECT ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS total_review FROM inspector_reviews WHERE inspector_id = ?',
        [u.id]
      );
      profil.city_name = u.city_name;
      profil.avg_rating = r.avg_rating;
      profil.total_review = Number(r.total_review) || 0;
    }
    // Nomor telepon customer hanya untuk inspektor (koordinasi jadwal & lokasi).
    if (u.role === 'customer' && saya.role === 'inspector') profil.phone = u.phone || null;

    res.json(profil);
  } catch (error) {
    console.error('[chat] getChatProfile:', error.message);
    res.status(500).json({ message: error.message });
  }
};

module.exports = { getContacts, getMessages, sendMessage, getChatProfile };
