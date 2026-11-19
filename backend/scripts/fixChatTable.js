const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

async function fixTable() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
  });

  try {
    console.log('Attempting to alter table...');
    await connection.execute('ALTER TABLE chats MODIFY booking_id INT NULL');
    console.log('Success: booking_id is now nullable');
  } catch (error) {
    console.error('Error altering table:', error.message);
  } finally {
    await connection.end();
  }
}

fixTable();
