const db = require('../config/db');

const initDatabase = async () => {
  try {
    console.log('Initializing database tables...');

    // Users table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        phone VARCHAR(20),
        role ENUM('admin', 'customer', 'inspector') NOT NULL DEFAULT 'customer',
        avatar VARCHAR(255),
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Cities table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS cities (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        province VARCHAR(100) NOT NULL,
        is_active BOOLEAN DEFAULT TRUE
      )
    `);

    // Car Brands table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS car_brands (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        inspection_price DECIMAL(15, 2) NOT NULL,
        vehicle_type ENUM('mobil', 'motor') NOT NULL DEFAULT 'mobil'
      )
    `);

    // Car Models table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS car_models (
        id INT AUTO_INCREMENT PRIMARY KEY,
        brand_id INT NOT NULL,
        name VARCHAR(100) NOT NULL,
        category_id INT NULL,
        FOREIGN KEY (brand_id) REFERENCES car_brands(id) ON DELETE CASCADE
      )
    `);

    // Car Variants table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS car_variants (
        id INT AUTO_INCREMENT PRIMARY KEY,
        model_id INT NOT NULL,
        name VARCHAR(100) NOT NULL,
        FOREIGN KEY (model_id) REFERENCES car_models(id) ON DELETE CASCADE
      )
    `);

    // Car Years table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS car_years (
        id INT AUTO_INCREMENT PRIMARY KEY,
        variant_id INT NOT NULL,
        year INT NOT NULL,
        FOREIGN KEY (variant_id) REFERENCES car_variants(id) ON DELETE CASCADE
      )
    `);

    // Car Colors table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS car_colors (
        id INT AUTO_INCREMENT PRIMARY KEY,
        brand_id INT NOT NULL,
        color_name VARCHAR(50) NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES car_brands(id) ON DELETE CASCADE
      )
    `);

    // Bookings table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS bookings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        booking_number VARCHAR(50) NOT NULL UNIQUE,
        vehicle_type ENUM('mobil', 'motor') NOT NULL DEFAULT 'mobil',
        customer_id INT NOT NULL,
        inspector_id INT,
        city_id INT NOT NULL,
        category_id INT,
        car_brand_id INT,
        car_model_id INT,
        car_variant_id INT,
        car_year INT,
        car_color VARCHAR(50),
        plate_number VARCHAR(20),
        scheduled_date DATE NOT NULL,
        scheduled_time TIME NOT NULL,
        status ENUM('pending', 'confirmed', 'in_progress', 'completed', 'cancelled') DEFAULT 'pending',
        notes TEXT,
        payment_status ENUM('unpaid', 'pending', 'paid', 'failed', 'expired') DEFAULT 'unpaid',
        snap_token VARCHAR(255) DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (customer_id) REFERENCES users(id),
        FOREIGN KEY (inspector_id) REFERENCES users(id),
        FOREIGN KEY (city_id) REFERENCES cities(id)
      )
    `);

    // Inspections table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS inspections (
        id INT AUTO_INCREMENT PRIMARY KEY,
        inspection_number VARCHAR(50) NOT NULL UNIQUE,
        vehicle_type ENUM('mobil', 'motor') NOT NULL DEFAULT 'mobil',
        booking_id INT NOT NULL,
        inspector_id INT NOT NULL,
        status ENUM('pending', 'in_progress', 'completed') DEFAULT 'pending',
        plate_number VARCHAR(20),
        brand VARCHAR(100),
        model VARCHAR(100),
        transmission VARCHAR(50),
        body_type VARCHAR(50),
        year INT,
        engine_size VARCHAR(50),
        chassis_number VARCHAR(100),
        engine_number VARCHAR(100),
        exterior_color VARCHAR(50),
        interior_color VARCHAR(50),
        interior_material VARCHAR(100),
        fuel VARCHAR(50),
        odometer INT,
        tax_valid_until DATE,
        ownership VARCHAR(100),
        ownership_number VARCHAR(50),
        last_service_km INT,
        last_service_date DATE,
        interior_score ENUM('A', 'B', 'C', 'D'),
        exterior_score ENUM('A', 'B', 'C', 'D'),
        engine_score ENUM('A', 'B', 'C', 'D'),
        overall_score ENUM('A', 'B', 'C', 'D'),
        notes TEXT,
        recommendations TEXT,
        estimated_price DECIMAL(15, 2),
        images JSON,
        exterior_checklist JSON,
        interior_checklist JSON,
        engine_checklist JSON,
        body_diagram JSON,
        inspection_date DATE,
        completed_at TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (booking_id) REFERENCES bookings(id),
        FOREIGN KEY (inspector_id) REFERENCES users(id)
      )
    `);

    // Notifications table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        type VARCHAR(50),
        is_read BOOLEAN DEFAULT FALSE,
        booking_id INT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);

    // Chats table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS chats (
        id INT AUTO_INCREMENT PRIMARY KEY,
        booking_id INT,
        sender_id INT NOT NULL,
        receiver_id INT NOT NULL,
        message TEXT NOT NULL,
        is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (booking_id) REFERENCES bookings(id),
        FOREIGN KEY (sender_id) REFERENCES users(id),
        FOREIGN KEY (receiver_id) REFERENCES users(id)
      )
    `);

    // Password Resets table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS password_resets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(255) NOT NULL,
        token VARCHAR(255) NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Contact Messages table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS contact_messages (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL,
        subject VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('All tables initialized successfully');
  } catch (err) {
    console.error('Error initializing database:', err.message);
    process.exit(1);
  }
};

if (require.main === module) {
  initDatabase().then(() => process.exit(0));
}

module.exports = initDatabase;
