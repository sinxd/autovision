const db = require('../config/db');
const bcrypt = require('bcryptjs');

const seedAdmin = async () => {
  try {
    const email = 'admin@carinspector.com';
    const password = 'admin123';
    
    // Check if admin already exists
    const [existing] = await db.execute('SELECT id FROM users WHERE email = ?', [email]);
    
    if (existing.length > 0) {
      console.log('Admin user already exists.');
      return;
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    await db.execute(
      'INSERT INTO users (name, email, password, role, is_active) VALUES (?, ?, ?, ?, ?)',
      ['Super Admin', email, hashedPassword, 'admin', true]
    );

    console.log('Admin user created successfully:');
    console.log('Email:', email);
    console.log('Password:', password);
  } catch (err) {
    console.error('Error seeding admin:', err.message);
  } finally {
    process.exit(0);
  }
};

seedAdmin();
