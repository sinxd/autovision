const db = require('../config/db');

const seedMasterData = async () => {
  try {
    console.log('Seeding master data...');

    // Cities
    const cities = [
      ['Jakarta', 'DKI Jakarta'],
      ['Bandung', 'Jawa Barat'],
      ['Surabaya', 'Jawa Timur'],
      ['Semarang', 'Jawa Tengah'],
      ['Yogyakarta', 'DI Yogyakarta'],
      ['Medan', 'Sumatera Utara'],
      ['Makassar', 'Sulawesi Selatan']
    ];

    for (const [name, prov] of cities) {
      await db.execute('INSERT INTO cities (name, province) VALUES (?, ?)', [name, prov]);
    }

    // Car Brands & Inspection Prices
    const brands = [
      ['Toyota', 350000],
      ['Honda', 350000],
      ['Daihatsu', 300000],
      ['Mitsubishi', 400000],
      ['Suzuki', 300000],
      ['Nissan', 400000],
      ['Mazda', 450000],
      ['BMW', 750000],
      ['Mercedes-Benz', 800000]
    ];

    for (const [name, price] of brands) {
      const [result] = await db.execute('INSERT INTO car_brands (name, inspection_price) VALUES (?, ?)', [name, price]);
      const brandId = result.insertId;

      // Seed some models for each brand (simplified)
      if (name === 'Toyota') {
        const [m1] = await db.execute('INSERT INTO car_models (brand_id, name) VALUES (?, ?)', [brandId, 'Avanza']);
        const [m2] = await db.execute('INSERT INTO car_models (brand_id, name) VALUES (?, ?)', [brandId, 'Innova']);
        
        await db.execute('INSERT INTO car_variants (model_id, name) VALUES (?, ?)', [m1.insertId, '1.3 G']);
        await db.execute('INSERT INTO car_variants (model_id, name) VALUES (?, ?)', [m1.insertId, '1.5 Veloz']);
        await db.execute('INSERT INTO car_variants (model_id, name) VALUES (?, ?)', [m2.insertId, '2.0 G']);
        await db.execute('INSERT INTO car_variants (model_id, name) VALUES (?, ?)', [m2.insertId, '2.4 V Diesel']);
      }
      
      await db.execute('INSERT INTO car_colors (brand_id, color_name) VALUES (?, ?)', [brandId, 'Hitam']);
      await db.execute('INSERT INTO car_colors (brand_id, color_name) VALUES (?, ?)', [brandId, 'Putih']);
      await db.execute('INSERT INTO car_colors (brand_id, color_name) VALUES (?, ?)', [brandId, 'Silver']);
    }

    console.log('Master data seeded successfully.');
  } catch (err) {
    console.error('Error seeding master data:', err.message);
  } finally {
    process.exit(0);
  }
};

seedMasterData();
