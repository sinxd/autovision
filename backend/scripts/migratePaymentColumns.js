const db = require('../config/db');

const runMigration = async () => {
  try {
    console.log('Running database migrations to support Midtrans payment columns...');

    // 1. Add payment_status to bookings
    try {
      await db.execute("ALTER TABLE bookings ADD COLUMN payment_status ENUM('unpaid', 'pending', 'paid', 'failed', 'expired') DEFAULT 'unpaid'");
      console.log('Added payment_status column to bookings.');
    } catch (e) {
      if (e.code === 'ER_DUP_FIELDNAME') {
        console.log('payment_status column already exists in bookings.');
      } else {
        throw e;
      }
    }

    // 2. Add snap_token to bookings
    try {
      await db.execute("ALTER TABLE bookings ADD COLUMN snap_token VARCHAR(255) DEFAULT NULL");
      console.log('Added snap_token column to bookings.');
    } catch (e) {
      if (e.code === 'ER_DUP_FIELDNAME') {
        console.log('snap_token column already exists in bookings.');
      } else {
        throw e;
      }
    }

    console.log('Payment migration completed successfully!');
  } catch (err) {
    console.error('Error during migration:', err);
  } finally {
    process.exit(0);
  }
};

runMigration();
