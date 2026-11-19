const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

const dummyData = {
  models: ['Sedan Standard', 'SUV Premium', 'Hatchback City', 'MPV Family'],
  variants: ['Type G', 'Type V', 'Luxury Edition', 'Sport Series'],
  colors: ['Hitam Metallic', 'Putih Crystal', 'Silver Alumunium', 'Abu-abu Steel', 'Merah Maroon'],
  years: [2019, 2020, 2021, 2022, 2023, 2024]
};

async function seed() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
  });

  try {
    const [brands] = await connection.execute('SELECT * FROM car_brands');
    console.log(`Found ${brands.length} brands. Seeding dummy data...`);

    for (const brand of brands) {
      console.log(`Processing ${brand.name}...`);

      // Seed Colors
      for (const color of dummyData.colors) {
        await connection.execute(
          'INSERT IGNORE INTO car_colors (brand_id, color_name) VALUES (?, ?)',
          [brand.id, color]
        );
      }

      // Seed Models
      for (const modelName of dummyData.models) {
        const [modelResult] = await connection.execute(
          'INSERT IGNORE INTO car_models (brand_id, name) VALUES (?, ?)',
          [brand.id, `${brand.name} ${modelName}`]
        );
        
        // Get the model ID (either new or existing)
        let modelId;
        if (modelResult.insertId) {
            modelId = modelResult.insertId;
        } else {
            const [existing] = await connection.execute(
                'SELECT id FROM car_models WHERE brand_id = ? AND name = ?',
                [brand.id, `${brand.name} ${modelName}`]
            );
            modelId = existing[0].id;
        }

        // Seed Variants for this model
        for (const variant of dummyData.variants) {
          const [variantResult] = await connection.execute(
            'INSERT IGNORE INTO car_variants (model_id, name) VALUES (?, ?)',
            [modelId, variant]
          );

          let variantId;
          if (variantResult.insertId) {
              variantId = variantResult.insertId;
          } else {
              const [existingV] = await connection.execute(
                  'SELECT id FROM car_variants WHERE model_id = ? AND name = ?',
                  [modelId, variant]
              );
              variantId = existingV[0].id;
          }

          // Seed Years for this variant
          for (const year of dummyData.years) {
            await connection.execute(
              'INSERT IGNORE INTO car_years (variant_id, year) VALUES (?, ?)',
              [variantId, year]
            );
          }
        }
      }
    }

    console.log('Successfully seeded all dummy data!');
  } catch (error) {
    console.error('Error seeding data:', error.message);
  } finally {
    await connection.end();
  }
}

seed();
