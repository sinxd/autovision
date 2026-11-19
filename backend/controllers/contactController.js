const db = require('../config/db');

// @desc    Submit a contact message from landing page
// @route   POST /api/contact
// @access  Public
const submitContactMessage = async (req, res) => {
  const { name, email, subject, message } = req.body;

  if (!name || !email || !subject || !message) {
    return res.status(400).json({ message: 'Semua field wajib diisi' });
  }

  try {
    await db.execute(
      'INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)',
      [name, email, subject, message]
    );

    res.status(201).json({ message: 'Pesan berhasil dikirim' });
  } catch (error) {
    console.error('Submit Contact Message Error:', error);
    res.status(500).json({ message: 'Gagal mengirim pesan: ' + error.message });
  }
};

module.exports = { submitContactMessage };
