// Fitur 2 - VIN Verification
// Validasi VIN dan decode WMI (3 karakter pertama) -> manufacturer.
// Tanpa dependency eksternal & tanpa tabel database (map statis).

// Tabel WMI (World Manufacturer Identifier) -> produsen, untuk semua merek di
// master data AutoVision. Disalin identik di frontend: src/data/wmi.ts.
// Sumber kode WMI: daftar World Manufacturer Identifier di Wikibooks & Wikipedia
// ("Vehicle identification number"); MH8 (Suzuki motor Indonesia) dari daftar
// VIN recall Suzuki Indonesia 2026. Hanya kode yang terverifikasi yang dicantumkan.
// Kendaraan rakitan Indonesia memakai kode berawalan MF–MK (mis. MHF, MH1, MK2);
// unit impor (CBU) memakai kode negara asalnya (mis. JTD Jepang, MR0 Thailand).
const WMI_MAP = {
  // Toyota
  MHF: "Toyota — PT Toyota Motor Manufacturing Indonesia",
  JTD: "Toyota — Jepang (mobil)",
  JTN: "Toyota — Jepang (mobil)",
  JTK: "Toyota — Jepang (mobil)",
  JT1: "Toyota — Jepang",
  JT2: "Toyota — Jepang (mobil)",
  JT3: "Toyota — Jepang (MPV/SUV)",
  JTL: "Toyota — Jepang (SUV)",
  JTM: "Toyota — Jepang (SUV)",
  JTP: "Toyota — Jepang (SUV)",
  JTF: "Toyota — Jepang (van/truk)",
  JTG: "Toyota — Jepang (MPV/bus)",
  MR0: "Toyota — Thailand",
  MR1: "Toyota — Thailand",
  MR2: "Toyota — Thailand",
  MBJ: "Toyota — Toyota Kirloskar Motor (India)",
  // Daihatsu
  MHK: "Daihatsu — PT Astra Daihatsu Motor (termasuk Toyota buatan ADM)",
  JDA: "Daihatsu — Jepang",
  JD1: "Daihatsu — Jepang (mobil)",
  JD2: "Daihatsu — Jepang (SUV)",
  JD4: "Daihatsu — Jepang (truk)",
  // Honda mobil
  MHR: "Honda — PT Honda Prospect Motor (Indonesia)",
  JHM: "Honda — Jepang (mobil)",
  MRH: "Honda — Thailand (mobil)",
  MAK: "Honda — Honda Cars India",
  // Honda motor
  MH1: "Honda — PT Astra Honda Motor (sepeda motor, Indonesia)",
  JH2: "Honda — Jepang (sepeda motor)",
  MLH: "Honda — Thai Honda (sepeda motor)",
  ME4: "Honda — Honda Motorcycle & Scooter India",
  // Suzuki mobil
  MHY: "Suzuki — PT Suzuki Indomobil Motor (Indonesia)",
  MHD: "Suzuki — PT Indomobil Suzuki International (Indonesia)",
  JS2: "Suzuki — Jepang (mobil)",
  JS3: "Suzuki — Jepang (SUV)",
  JSA: "Suzuki — Jepang (mobil/SUV)",
  MA3: "Suzuki — Maruti Suzuki (India)",
  MMS: "Suzuki — Thailand (mobil)",
  // Suzuki motor
  MH8: "Suzuki — PT Suzuki Indomobil Motor (sepeda motor, Indonesia)",
  JS1: "Suzuki — Jepang (sepeda motor)",
  MLC: "Suzuki — Thai Suzuki (sepeda motor)",
  MB8: "Suzuki — Suzuki Motorcycle India",
  // Mitsubishi
  MK2: "Mitsubishi — PT Mitsubishi Motors Krama Yudha Indonesia",
  JA3: "Mitsubishi — Jepang (mobil)",
  JA4: "Mitsubishi — Jepang (MPV/SUV)",
  JA7: "Mitsubishi — Jepang (truk)",
  JMB: "Mitsubishi — Jepang",
  JMY: "Mitsubishi — Jepang",
  JLF: "Mitsubishi Fuso — Jepang (truk & bus)",
  ML3: "Mitsubishi — Thailand",
  MMA: "Mitsubishi — Thailand",
  MMB: "Mitsubishi — Thailand",
  MMC: "Mitsubishi — Thailand",
  MMD: "Mitsubishi — Thailand",
  MMT: "Mitsubishi — Thailand",
  // Nissan
  JN1: "Nissan — Jepang (mobil)",
  JN8: "Nissan — Jepang (MPV/SUV)",
  JN6: "Nissan — Jepang (truk)",
  MNT: "Nissan — Thailand",
  MDH: "Nissan — Nissan Motor India",
  // Mazda
  JM1: "Mazda — Jepang (mobil)",
  JM2: "Mazda — Jepang (truk)",
  JMZ: "Mazda — Jepang (ekspor Eropa)",
  JM0: "Mazda — Jepang (ekspor Oseania)",
  JM4: "Mazda — Jepang",
  JM6: "Mazda — Jepang",
  JM7: "Mazda — Jepang",
  MM0: "Mazda — Thailand",
  MM6: "Mazda — Thailand",
  MM7: "Mazda — Thailand",
  MM8: "Mazda — Thailand",
  // Hyundai
  MF3: "Hyundai — PT Hyundai Motor Manufacturing Indonesia",
  KMH: "Hyundai — Korea (mobil)",
  KM8: "Hyundai — Korea (SUV)",
  KMF: "Hyundai — Korea (van/truk)",
  KMJ: "Hyundai — Korea (minibus/bus)",
  KMC: "Hyundai — Korea (truk)",
  MAL: "Hyundai — Hyundai Motor India",
  // Kia
  KNA: "Kia — Korea (mobil)",
  KND: "Kia — Korea (MPV/SUV)",
  KNE: "Kia — Korea (ekspor Eropa)",
  KNC: "Kia — Korea (truk)",
  MZB: "Kia — Kia India",
  // BMW
  WBA: "BMW — Jerman (mobil)",
  WBS: "BMW M — Jerman",
  WBX: "BMW — SUV",
  WBY: "BMW i — Jerman",
  MMF: "BMW — Thailand",
  LBV: "BMW — BMW Brilliance (Tiongkok)",
  WB1: "BMW Motorrad — Jerman (sepeda motor)",
  WB3: "BMW Motorrad — dibuat TVS (India)",
  // Mercedes-Benz
  MHL: "Mercedes-Benz — PT Mercedes-Benz Indonesia",
  WDB: "Mercedes-Benz — Jerman",
  WDC: "Mercedes-Benz — Jerman (SUV)",
  WDD: "Mercedes-Benz — Jerman (mobil)",
  WDF: "Mercedes-Benz — Jerman (van)",
  W1K: "Mercedes-Benz — Jerman (mobil)",
  W1N: "Mercedes-Benz — Jerman (SUV)",
  W1V: "Mercedes-Benz — Jerman (van)",
  WMX: "Mercedes-AMG — Jerman",
  MBR: "Mercedes-Benz — India",
  LE4: "Mercedes-Benz — Beijing Benz (Tiongkok)",
  // Isuzu
  JAA: "Isuzu — Jepang (truk)",
  JAL: "Isuzu — Jepang (truk niaga)",
  JAM: "Isuzu — Jepang (truk niaga)",
  MPA: "Isuzu — Isuzu Motors Thailand",
  MP1: "Isuzu — Isuzu Motors Thailand",
  // Wuling
  MK3: "Wuling — PT SGMW Motor Indonesia",
  LZW: "Wuling — SAIC-GM-Wuling (Tiongkok)",
  // Chery
  LVV: "Chery — Tiongkok (Omoda)",
  LVT: "Chery — Tiongkok (Exeed)",
  LVU: "Chery — Tiongkok (Jetour)",
  LVM: "Chery — Tiongkok (kendaraan niaga)",
  // BYD
  LC0: "BYD — BYD Auto (Tiongkok)",
  LGX: "BYD — BYD Auto (Tiongkok)",
  // Yamaha
  MH3: "Yamaha — PT Yamaha Indonesia Motor Mfg.",
  JYA: "Yamaha — Jepang (sepeda motor)",
  MLE: "Yamaha — Thai Yamaha Motor",
  ME1: "Yamaha — India Yamaha Motor",
  RLC: "Yamaha — Yamaha Motor Vietnam",
  // Kawasaki
  MH4: "Kawasaki — PT Kawasaki Motor Indonesia",
  JKA: "Kawasaki — Jepang (sepeda motor)",
  JKB: "Kawasaki — Jepang (sepeda motor)",
  ML5: "Kawasaki — Kawasaki Motors Enterprise (Thailand)",
  // KTM
  VBK: "KTM — Austria (juga Husqvarna & GasGas)",
  MD2: "KTM — dibuat Bajaj Auto (India)",
  // Royal Enfield
  ME3: "Royal Enfield — India",
  MBF: "Royal Enfield — India",
  // Benelli
  ZBN: "Benelli — Italia",
  LBB: "Benelli — Zhejiang Qianjiang/QJ Motor (Tiongkok)",
  MER: "Benelli — India",
  // Vespa
  ZAP: "Vespa/Piaggio — Italia",
  MET: "Vespa — Piaggio India",
  RP8: "Vespa/Piaggio — Piaggio Vietnam",
  // Lainnya (sudah ada sebelumnya)
  WVW: "Volkswagen — Jerman",
  LFV: "Volkswagen — FAW-Volkswagen (Tiongkok)",
};

// VIN tidak boleh mengandung huruf I, O, Q (mudah tertukar 1/0).
const FORBIDDEN = /[IOQ]/;

// Validasi VIN. Mengembalikan { valid, error }.
function validateVIN(vin) {
  if (!vin || typeof vin !== 'string') {
    return { valid: false, error: 'VIN wajib diisi.' };
  }
  const v = vin.trim().toUpperCase();
  if (v.length !== 17) {
    return { valid: false, error: 'VIN harus tepat 17 karakter.' };
  }
  if (FORBIDDEN.test(v)) {
    return { valid: false, error: 'VIN tidak boleh mengandung huruf I, O, atau Q.' };
  }
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) {
    return { valid: false, error: 'VIN hanya boleh berisi huruf (kecuali I,O,Q) dan angka.' };
  }
  return { valid: true, error: null };
}

// Decode WMI (3 karakter pertama) -> manufacturer. Tidak harus valid penuh.
function decodeWMI(vin) {
  if (!vin || typeof vin !== 'string') return null;
  const wmi = vin.trim().toUpperCase().slice(0, 3);
  return WMI_MAP[wmi] || null;
}

module.exports = { validateVIN, decodeWMI, WMI_MAP };
