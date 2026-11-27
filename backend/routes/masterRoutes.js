const express = require('express');
const router = express.Router();
const { 
  getCities, createCity, updateCity, toggleCityStatus, deleteCity, getBrands, getModelsByBrand, getCategories, updateCategory, 
  getVariantsByModel,
  createBrand, updateBrand, deleteBrand, createModel, updateModel, deleteModel,
  createVariant, updateVariant, deleteVariant,
  getWorkshops, getAllWorkshops, cariBengkelGoogle, createWorkshop, updateWorkshop, toggleWorkshopStatus, deleteWorkshop,
  getSettings, updateSetting
, getModelsDirectory , getCityInspectors, getWilayah } = require('../controllers/masterController');
const { protect, authorize } = require('../middleware/auth');

router.get('/cities', getCities);
router.get('/wilayah', protect, authorize('admin'), getWilayah);
router.post('/cities', protect, authorize('admin'), createCity);
router.put('/cities/:id', protect, authorize('admin'), updateCity);
router.patch('/cities/:id/status', protect, authorize('admin'), toggleCityStatus);
router.delete('/cities/:id', protect, authorize('admin'), deleteCity);

router.get('/brands', getBrands);
router.post('/brands', protect, authorize('admin'), createBrand);
router.put('/brands/:id', protect, authorize('admin'), updateBrand);
router.delete('/brands/:id', protect, authorize('admin'), deleteBrand);

router.get('/brands/:brandId/models', getModelsByBrand);
// Direktori model + kategori (untuk bantuan pemilihan paket di form booking)
router.get('/models-directory', getModelsDirectory);
// Inspektor yang bertugas di sebuah kota (untuk Manajemen Kota)
router.get('/cities/:id/inspectors', protect, authorize('admin'), getCityInspectors);
router.get('/categories', getCategories);
router.put('/categories/:id', protect, authorize('admin'), updateCategory);
router.post('/models', protect, authorize('admin'), createModel);
router.put('/models/:id', protect, authorize('admin'), updateModel);
router.delete('/models/:id', protect, authorize('admin'), deleteModel);
router.get('/models/:modelId/variants', getVariantsByModel);
router.post('/variants', protect, authorize('admin'), createVariant);
router.put('/variants/:id', protect, authorize('admin'), updateVariant);
router.delete('/variants/:id', protect, authorize('admin'), deleteVariant);

// Workshops (Bengkel)
router.get('/workshops', getWorkshops);                                       // publik (untuk customer)
router.get('/workshops/all', protect, authorize('admin'), getAllWorkshops);   // admin
router.get('/workshops/google', protect, authorize('admin'), cariBengkelGoogle); // admin: cari di Google Maps
router.post('/workshops', protect, authorize('admin'), createWorkshop);
router.put('/workshops/:id', protect, authorize('admin'), updateWorkshop);
router.patch('/workshops/:id/status', protect, authorize('admin'), toggleWorkshopStatus);
router.delete('/workshops/:id', protect, authorize('admin'), deleteWorkshop);

// App settings (mis. gambar diagram bodi). GET utk semua user terautentikasi,
// PUT khusus admin.
router.get('/settings', protect, getSettings);
router.put('/settings', protect, authorize('admin'), updateSetting);

// Master harga pasar & penilaian kesesuaian harga (lihat utils/rekomendasiHarga.js)
const harga = require('../controllers/hargaController');
router.get('/harga', protect, authorize('admin'), harga.daftarHarga);
router.post('/harga', protect, authorize('admin'), harga.tambahHarga);
router.post('/harga/rekomendasi', protect, authorize('inspector', 'admin'), harga.pratinjauRekomendasi);
router.put('/harga/:id', protect, authorize('admin'), harga.ubahHarga);
router.delete('/harga/:id', protect, authorize('admin'), harga.hapusHarga);
router.get('/harga-faktor', protect, authorize('admin', 'inspector'), harga.ambilFaktorHarga);
router.put('/harga-faktor', protect, authorize('admin'), harga.simpanFaktorHarga);

module.exports = router;
