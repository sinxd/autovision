const db = require('../config/db');

const runMigration = async () => {
  try {
    console.log('Running database migrations to support motorcycle ("motor") vehicle type...');

    // 1. Add vehicle_type to car_brands
    try {
      await db.execute("ALTER TABLE car_brands ADD COLUMN vehicle_type ENUM('mobil', 'motor') NOT NULL DEFAULT 'mobil'");
      console.log('Added vehicle_type column to car_brands.');
    } catch (e) {
      if (e.code === 'ER_DUP_FIELDNAME') {
        console.log('vehicle_type column already exists in car_brands.');
      } else {
        throw e;
      }
    }

    // 2. Add vehicle_type to bookings
    try {
      await db.execute("ALTER TABLE bookings ADD COLUMN vehicle_type ENUM('mobil', 'motor') NOT NULL DEFAULT 'mobil' AFTER booking_number");
      console.log('Added vehicle_type column to bookings.');
    } catch (e) {
      if (e.code === 'ER_DUP_FIELDNAME') {
        console.log('vehicle_type column already exists in bookings.');
      } else {
        throw e;
      }
    }

    // 3. Add vehicle_type to inspections
    try {
      await db.execute("ALTER TABLE inspections ADD COLUMN vehicle_type ENUM('mobil', 'motor') NOT NULL DEFAULT 'mobil' AFTER inspection_number");
      console.log('Added vehicle_type column to inspections.');
    } catch (e) {
      if (e.code === 'ER_DUP_FIELDNAME') {
        console.log('vehicle_type column already exists in inspections.');
      } else {
        throw e;
      }
    }

    // 4. Seed Motorcycle Master Data
    console.log('Seeding motorcycle master data...');

    const motorcycleBrands = [
      { name: 'Honda Motor', price: 150000, models: [
        { name: 'Beat', variants: ['Deluxe', 'CBS', 'Street'], years: [2020, 2021, 2022, 2023, 2024] },
        { name: 'Vario 160', variants: ['ABS', 'CBS'], years: [2022, 2023, 2024] },
        { name: 'PCX 160', variants: ['ABS', 'CBS'], years: [2021, 2022, 2023, 2024] }
      ]},
      { name: 'Yamaha', price: 150000, models: [
        { name: 'NMAX 155', variants: ['Connected ABS', 'Connected', 'Standard'], years: [2020, 2021, 2022, 2023, 2024] },
        { name: 'Aerox 155', variants: ['Cyber City', 'Connected ABS', 'Standard'], years: [2021, 2022, 2023, 2024] },
        { name: 'Mio M3', variants: ['Standard'], years: [2019, 2020, 2021, 2022, 2023, 2024] }
      ]},
      { name: 'Vespa', price: 250000, models: [
        { name: 'Primavera 150', variants: ['S ABS', 'ABS'], years: [2021, 2022, 2023, 2024] },
        { name: 'Sprint 150', variants: ['S ABS', 'ABS'], years: [2021, 2022, 2023, 2024] }
      ]},
      { name: 'Kawasaki', price: 200000, models: [
        { name: 'Ninja 250', variants: ['FI ABS', 'FI', 'SL'], years: [2019, 2020, 2021, 2022, 2023, 2024] },
        { name: 'W175', variants: ['Cafe', 'SE', 'Standard'], years: [2020, 2021, 2022, 2023, 2024] }
      ]}
    ];

    const colors = ['Hitam', 'Putih', 'Merah', 'Abu-abu', 'Biru'];

    for (const b of motorcycleBrands) {
      // Check if brand already exists for motor
      const [existingBrand] = await db.execute('SELECT id FROM car_brands WHERE name = ? AND vehicle_type = ?', [b.name, 'motor']);
      let brandId;
      
      if (existingBrand.length > 0) {
        brandId = existingBrand[0].id;
        console.log(`Brand ${b.name} already exists. Skipping brand creation.`);
      } else {
        const [res] = await db.execute('INSERT INTO car_brands (name, inspection_price, vehicle_type) VALUES (?, ?, ?)', [b.name, b.price, 'motor']);
        brandId = res.insertId;
        console.log(`Created motorcycle brand: ${b.name}`);
      }

      // Seed colors
      for (const color of colors) {
        const [existingColor] = await db.execute('SELECT id FROM car_colors WHERE brand_id = ? AND color_name = ?', [brandId, color]);
        if (existingColor.length === 0) {
          await db.execute('INSERT INTO car_colors (brand_id, color_name) VALUES (?, ?)', [brandId, color]);
        }
      }

      // Seed models
      for (const m of b.models) {
        const [existingModel] = await db.execute('SELECT id FROM car_models WHERE brand_id = ? AND name = ?', [brandId, m.name]);
        let modelId;

        if (existingModel.length > 0) {
          modelId = existingModel[0].id;
        } else {
          const [res] = await db.execute('INSERT INTO car_models (brand_id, name) VALUES (?, ?)', [brandId, m.name]);
          modelId = res.insertId;
          console.log(`  Added model: ${m.name}`);
        }

        // Seed variants
        for (const variantName of m.variants) {
          const [existingVariant] = await db.execute('SELECT id FROM car_variants WHERE model_id = ? AND name = ?', [modelId, variantName]);
          let variantId;

          if (existingVariant.length > 0) {
            variantId = existingVariant[0].id;
          } else {
            const [res] = await db.execute('INSERT INTO car_variants (model_id, name) VALUES (?, ?)', [modelId, variantName]);
            variantId = res.insertId;
          }

          // Seed years
          for (const y of m.years) {
            const [existingYear] = await db.execute('SELECT id FROM car_years WHERE variant_id = ? AND year = ?', [variantId, y]);
            if (existingYear.length === 0) {
              await db.execute('INSERT INTO car_years (variant_id, year) VALUES (?, ?)', [variantId, y]);
            }
          }
        }
      }
    }

    console.log('Migration and seeding completed successfully!');
  } catch (err) {
    console.error('Error during migration:', err);
  } finally {
    process.exit(0);
  }
};

runMigration();
