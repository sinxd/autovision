const db = require('../config/db');
const bcrypt = require('bcryptjs');

const seedFakeData = async () => {
  try {
    console.log('Seeding fake users, bookings, and inspections...');

    // 1. Create Fake Users (Customers & Inspectors)
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash('password123', salt);

    const users = [
      ['Budi Santoso', 'budi@example.com', hashedPassword, 'customer', '08123456789'],
      ['Siti Aminah', 'siti@example.com', hashedPassword, 'customer', '08223456789'],
      ['Andi Wijaya', 'andi@example.com', hashedPassword, 'inspector', '08323456789'],
      ['Rina Pratama', 'rina@example.com', hashedPassword, 'inspector', '08423456789']
    ];

    const userIds = [];
    for (const [name, email, pass, role, phone] of users) {
      const [result] = await db.execute(
        'INSERT INTO users (name, email, password, role, phone) VALUES (?, ?, ?, ?, ?)',
        [name, email, pass, role, phone]
      );
      userIds.push({ id: result.insertId, role });
    }

    const customers = userIds.filter(u => u.role === 'customer').map(u => u.id);
    const inspectors = userIds.filter(u => u.role === 'inspector').map(u => u.id);

    // 2. Get some Master Data IDs
    const [cities] = await db.execute('SELECT id FROM cities LIMIT 3');
    const [brands] = await db.execute('SELECT id FROM car_brands LIMIT 3');
    
    if (cities.length === 0 || brands.length === 0) {
        console.error('Please seed master data first!');
        process.exit(1);
    }

    // 3. Create Fake Bookings
    const bookingStatuses = ['pending', 'confirmed', 'in_progress', 'completed'];
    const fakeBookings = [
      { customer: customers[0], city: cities[0].id, brand: brands[0].id, status: 'pending' },
      { customer: customers[1], city: cities[1].id, brand: brands[1].id, status: 'confirmed', inspector: inspectors[0] },
      { customer: customers[0], city: cities[2].id, brand: brands[2].id, status: 'in_progress', inspector: inspectors[1] },
      { customer: customers[1], city: cities[0].id, brand: brands[0].id, status: 'completed', inspector: inspectors[0] }
    ];

    const bookingIds = [];
    for (const b of fakeBookings) {
      const booking_number = `BK-${Math.floor(Math.random() * 1000000)}`;
      const [result] = await db.execute(
        `INSERT INTO bookings (
          booking_number, customer_id, city_id, car_brand_id, 
          car_model_id, car_variant_id, car_year, car_color, 
          plate_number, scheduled_date, scheduled_time, status, inspector_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          booking_number, b.customer, b.city, b.brand,
          1, 1, 2020, 'Hitam', 'B 1234 ABC', '2024-05-20', '10:00:00', b.status, b.inspector || null
        ]
      );
      bookingIds.push({ id: result.insertId, status: b.status, inspector: b.inspector });
    }

    // 4. Create Fake Inspections for in_progress and completed bookings
    for (const b of bookingIds) {
      if (b.status === 'in_progress' || b.status === 'completed') {
        const inspection_number = `INS-${Math.floor(Math.random() * 1000000)}`;
        await db.execute(
          `INSERT INTO inspections (
            inspection_number, booking_id, inspector_id, status,
            overall_score, exterior_score, interior_score, engine_score,
            estimated_price, completed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            inspection_number, b.id, b.inspector, b.status,
            85, 90, 80, 85, 150000000, b.status === 'completed' ? new Date() : null
          ]
        );
      }
    }

    console.log('Fake data seeded successfully.');
  } catch (err) {
    console.error('Error seeding fake data:', err);
  } finally {
    process.exit(0);
  }
};

seedFakeData();
