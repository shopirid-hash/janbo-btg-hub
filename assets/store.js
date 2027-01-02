/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   assets/store.js (State, Mode Preview/Live, Mapper SQL, RPC & Helper Global)
   ========================================================================== */

export const IS_PREVIEW = true;

export const SUPABASE_CONFIG = {
  url: '',
  anonKey: ''
};

export const JENIS_MUTASI_BAKU = [
  'Stok_Masuk',
  'Cacat',
  'Titip_Toko',
  'Retur_Toko',
  'Terjual_Toko',
  'Terjual',
  'retur_supplier'
];

const STORAGE_KEY = 'janbo_btg_preview_db_v3';
const THEME_KEY = 'janbo_btg_theme';

export let supabaseClient = null;
if (!IS_PREVIEW && window.supabase && SUPABASE_CONFIG.url && SUPABASE_CONFIG.anonKey) {
  supabaseClient = window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);
}

function createSeedData() {
  // Diselaraskan 100% dengan Pembukuan_Janbo_btg - Rekap 2026 (22 SKU Purnama Butter Cookies)
  // Format: [id, sku, kategori, nama, gramasi, hpp_2026, ecer_2026, semi_grosir_ref, reseller_2026]
  const produk22 = [
    ['p-1', 'PRN-PE6', 'Paket Exclusif', 'Paket Exclusif Isi 6', '6 x 800g', 154000, 185000, 182000, 180000],
    ['p-2', 'PRN-PE4', 'Paket Exclusif', 'Paket Exclusif Isi 4', '4 x 800g', 109000, 135000, 132000, 130000],
    ['p-3', 'PRN-PL6', 'Paket Lebaran', 'Paket Lebaran Isi 6', '6 toples', 115000, 140000, 137000, 135000],
    ['p-4', 'PRN-PL4', 'Paket Lebaran', 'Paket Lebaran Isi 4', '4 toples', 85000, 105000, 102000, 100000],
    ['p-5', 'PRN-HBC', 'Handbag Cookies', 'Handbag Cookies', '@400gr', 92000, 115000, 112000, 110000],
    ['p-6', 'PRN-HTE', 'Hardtop', 'Hardtop Exclusif Dus', '@800gr', 86000, 110000, 107000, 105000],
    ['p-7', 'PRN-HTS', 'Hardtop', 'Hardtop Super', '@800gr', 77000, 95000, 92000, 90000],
    ['p-8', 'PRN-HTP', 'Hardtop', 'Hardtop Premium', '@800gr', 63000, 85000, 82000, 80000],
    ['p-9', 'PRN-NK', 'Nastar Kombinasi', 'Nastar Kombinasi', '@800gr', 65000, 90000, 87000, 85000],
    ['p-10', 'PRN-NJ', 'Nastar Jumbo', 'Nastar Jumbo', '@800gr', 53500, 75000, 75000, 75000],
    ['p-11', 'PRN-KST', 'Nastar Jumbo', 'Kastengel', '@500gr', 53500, 75000, 75000, 75000],
    ['p-12', 'PRN-PSJ', 'Nastar Jumbo', 'Putri Salju', '@700gr', 50000, 75000, 75000, 75000],
    ['p-13', 'PRN-NLP', 'Nastar Jumbo', 'Nastar Lipat', '@500gr', 53500, 75000, 75000, 75000],
    ['p-14', 'PRN-NSB', 'Nastar Jumbo', 'Nastar Sabit', '@500gr', 53500, 75000, 75000, 75000],
    ['p-15', 'PRN-NTB', 'Nastar Tabung', 'Nastar Bulat', '@500gr', 46000, 70000, 67000, 65000],
    ['p-16', 'PRN-NTS', 'Nastar Tabung', 'Nastar Sabit Tabung', '@500gr', 46000, 70000, 67000, 65000],
    ['p-17', 'PRN-NTC', 'Nastar Tabung', 'Nastar Coklat', '@500gr', 46000, 70000, 67000, 65000],
    ['p-18', 'PRN-SMC', 'Nastar Tabung', 'Semprit Coklat', '@500gr', 46000, 70000, 67000, 65000],
    ['p-19', 'PRN-PST', 'Nastar Tabung', 'Putri Salju Tabung', '@500gr', 46000, 70000, 67000, 65000],
    ['p-20', 'PRN-CMT', 'Nastar Tabung', 'Coklat Mutiara', '@500gr', 46000, 70000, 67000, 65000],
    ['p-21', 'PRN-DHS', 'Nastar Tabung', 'Dahlia Stroberi', '@500gr', 46000, 70000, 67000, 65000],
    ['p-22', 'PRN-NTL', 'Nastar Tabung', 'Nastar Tulip', '@500gr', 46000, 70000, 67000, 65000]
  ];

  return {
    activePeriodeId: 'ramadan-2027',
    pengaturan_toko: {
      id: 'store-1',
      nama_toko: 'janbo_btg',
      tagline: 'Purnama Butter Cookies · Batang',
      logo_url: '',
      banner_url: '',
      footer_cetak: 'Sisa Akhir H-10 = 0 (Pay-As-Sold) · Terima kasih telah bermitra dengan janbo_btg.'
    },
    periode: [
      {
        id: 'ramadan-2027',
        nama: 'Ramadan 2027',
        status: 'aktif',
        tanggal_mulai: '2027-02-01',
        tanggal_selesai: '2027-03-31',
        min_qty_reseller: 15,
        ambang_cashback_pcs: 35,
        nominal_cashback: 50000,
        tarif_packing: 3000,
        ongkir_ref: 5000,
        target_sweep: 'H-15',
        target_tutup: 'H-10'
      },
      {
        id: 'ramadan-2026',
        nama: 'Ramadan 2026',
        status: 'tutup',
        tanggal_mulai: '2026-02-15',
        tanggal_selesai: '2026-04-05',
        min_qty_reseller: 10,
        ambang_cashback_pcs: 35,
        nominal_cashback: 50000,
        tarif_packing: 3000,
        ongkir_ref: 5000,
        target_sweep: 'H-15',
        target_tutup: 'H-10'
      },
      {
        id: 'ramadan-2025',
        nama: 'Ramadan 2025',
        status: 'tutup',
        tanggal_mulai: '2025-02-28',
        tanggal_selesai: '2025-04-15',
        min_qty_reseller: 10,
        ambang_cashback_pcs: 35,
        nominal_cashback: 50000,
        tarif_packing: 3000,
        ongkir_ref: 5000,
        target_sweep: 'H-15',
        target_tutup: 'H-10'
      },
      {
        id: 'ramadan-2024',
        nama: 'Ramadan 2024',
        status: 'tutup',
        tanggal_mulai: '2024-03-10',
        tanggal_selesai: '2024-04-20',
        min_qty_reseller: 10,
        ambang_cashback_pcs: 35,
        nominal_cashback: 50000,
        tarif_packing: 3000,
        ongkir_ref: 5000,
        target_sweep: 'H-15',
        target_tutup: 'H-10'
      }
    ],
    akun_kas: [
      { id: 'kas-tunai', nama: 'Kas Tunai', tipe: 'tunai', saldo_awal: 2500000, aktif: true },
      { id: 'kas-bca', nama: 'Transfer Bank', tipe: 'bank', saldo_awal: 5000000, aktif: true }
    ],
    produk: produk22.map(([id, sku, kategori, nama, gramasi, hpp, _e, _s, _r]) => ({
      id,
      sku,
      nama,
      kategori,
      gramasi,
      hpp,
      foto_url: '',
      aktif: true
    })),
    harga_periode: produk22.map(([id, _s, _k, _n, _g, _h, ecer, semi, reseller], idx) => ({
      id: `hp-${idx + 1}`,
      produk_id: id,
      periode_id: 'ramadan-2027',
      harga_ecer: ecer,
      harga_semi_grosir: semi,
      harga_reseller: reseller
    })),
    mutasi_stok: [
      { id: 'm-1', periode_id: 'ramadan-2027', produk_id: 'p-7', jenis_mutasi: 'Stok_Masuk', qty: 60, catatan: 'Batch 1 Hardtop Super', created_at: '2026-12-20T08:00:00Z' },
      { id: 'm-2', periode_id: 'ramadan-2027', produk_id: 'p-8', jenis_mutasi: 'Stok_Masuk', qty: 50, catatan: 'Batch 1 Hardtop Premium', created_at: '2026-12-20T08:05:00Z' },
      { id: 'm-3', periode_id: 'ramadan-2027', produk_id: 'p-3', jenis_mutasi: 'Stok_Masuk', qty: 40, catatan: 'Batch 1 Paket Lebaran Isi 6', created_at: '2026-12-21T09:00:00Z' },
      { id: 'm-4', periode_id: 'ramadan-2027', produk_id: 'p-9', jenis_mutasi: 'Stok_Masuk', qty: 24, catatan: 'Batch 1 Nastar Kombinasi', created_at: '2026-12-21T09:15:00Z' },
      { id: 'm-5', periode_id: 'ramadan-2027', produk_id: 'p-7', jenis_mutasi: 'Titip_Toko', qty: 15, catatan: 'Titip Toko Berkah', created_at: '2026-12-22T10:00:00Z' }
    ],
    reseller: [
      { id: 'res-walkin', kode_reseller: 'WALK-IN', nama: 'Walk-In / Pelanggan Umum', kontak: '-', alamat: 'Pembelian langsung di tempat', zona: 'dalam_kota', is_dropship: false },
      { id: 'res-1', kode_reseller: 'RSL-001', nama: 'Bu Siti Aminah', kontak: '081234567890', alamat: 'Banyuputih, Batang', zona: 'dalam_kota', is_dropship: false },
      { id: 'res-2', kode_reseller: 'RSL-002', nama: 'Pak Hendra Wijaya', kontak: '081398765432', alamat: 'Pekalongan Barat', zona: 'luar_kota', is_dropship: true }
    ],
    toko_titipan: [
      { id: 'tt-1', nama: 'Toko Berkah Jaya', kontak: '085611223344', alamat: 'Jl. Raya Pantura Banyuputih', aktif: true },
      { id: 'tt-2', nama: 'Minimarket Al-Falah', kontak: '085722334455', alamat: 'Alun-Alun Batang', aktif: true }
    ],
    rekap_order: [
      { id: 'ro-1', periode_id: 'ramadan-2027', reseller_id: 'res-1', status: 'terbuka', catatan: 'PO tahap awal', created_at: '2026-12-25T10:00:00Z' }
    ],
    rekap_order_item: [
      { id: 'roi-1', rekap_order_id: 'ro-1', produk_id: 'p-7', qty: 12, catatan: 'Kirim sore' },
      { id: 'roi-2', rekap_order_id: 'ro-1', produk_id: 'p-3', qty: 6, catatan: '' }
    ],
    titipan: [
      { id: 'tip-1', periode_id: 'ramadan-2027', toko_titipan_id: 'tt-1', nomor_surat: 'TT-2027-001', status: 'aktif', tanggal_titip: '2026-12-22', catatan: 'Display rak depan' }
    ],
    titipan_item: [
      { id: 'ti-1', titipan_id: 'tip-1', produk_id: 'p-7', qty_titip: 15, qty_terjual: 3, qty_retur: 0 }
    ],
    nota: [],
    nota_item: [],
    pembayaran_reseller: [],
    buku_kas_harian: [],
    pengeluaran_opex: [],
    konten_promosi: [
      {
        id: 'k-1',
        tipe: 'wa_broadcast',
        judul: 'Promo Early Bird Purnama Butter Cookies',
        isi: 'Assalamualaikum! Open PO Purnama Butter Cookies (Hardtop, Paket Lebaran, Nastar). Cashback Rp50.000 / 35 pcs. Yuk amankan stok sekarang!',
        media_url: '',
        created_at: '2026-12-24T08:00:00Z'
      }
    ],
    tutup_musim_snapshot: [
      { id: 'snap-2026', periode_id: 'ramadan-2026', label: 'Ramadan 2026', omzet: 38020000, laba_kotor: 6145000, total_opex: null, total_qty: 360, cashback_est: 250000, catatan: 'Snapshot audit resmi 2026 (OPEX belum terpisah)' },
      { id: 'snap-2025', periode_id: 'ramadan-2025', label: 'Ramadan 2025', omzet: 28620000, laba_kotor: 3760000, total_opex: null, total_qty: 265, cashback_est: 150000, catatan: 'Snapshot audit resmi 2025 (OPEX belum terpisah)' },
      { id: 'snap-2024', periode_id: 'ramadan-2024', label: 'Ramadan 2024', omzet: 38300000, laba_kotor: 6833000, total_opex: null, total_qty: 392, cashback_est: 300000, catatan: 'Snapshot audit resmi 2024 (OPEX belum terpisah)' }
    ]
  };
}

function loadDB() {
  const seed = createSeedData();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...seed,
        ...parsed,
        pengaturan_toko: { ...seed.pengaturan_toko, ...(parsed.pengaturan_toko || {}) },
        periode: Array.isArray(parsed.periode) && parsed.periode.length ? parsed.periode : seed.periode,
        tutup_musim_snapshot: Array.isArray(parsed.tutup_musim_snapshot) && parsed.tutup_musim_snapshot.length
          ? parsed.tutup_musim_snapshot
          : seed.tutup_musim_snapshot
      };
    }
  } catch (e) {
    console.warn('Gagal membaca localStorage, menggunakan seed baru.', e);
  }
  saveDB(seed);
  return seed;
}

export const db = loadDB();

export function saveDB(data = db) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error('Gagal menyimpan state lokal:', e);
  }
}

export function resetPreviewDB() {
  const seed = createSeedData();
  Object.keys(db).forEach((k) => delete db[k]);
  Object.assign(db, seed);
  saveDB(db);
}

export function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function generateIdempotencyKey(scope = 'tx') {
  return `${scope}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function syncFromSupabase() {
  if (IS_PREVIEW || !supabaseClient) {
    return { ok: true, mode: 'preview' };
  }
  const { data: sessionData } = await supabaseClient.auth.getSession();
  if (!sessionData?.session) {
    return { ok: false, error: 'Sesi login Supabase belum aktif.' };
  }

  try {
    const tables = [
      'pengaturan_toko',
      'periode',
      'akun_kas',
      'produk',
      'harga_periode',
      'mutasi_stok',
      'reseller',
      'toko_titipan',
      'rekap_order',
      'rekap_order_item',
      'titipan',
      'titipan_item',
      'nota',
      'nota_item',
      'pembayaran_reseller',
      'buku_kas_harian',
      'pengeluaran_opex',
      'konten_promosi',
      'tutup_musim_snapshot'
    ];

    const results = await Promise.all(
      tables.map((t) => supabaseClient.from(t).select('*'))
    );

    results.forEach((res, idx) => {
      const table = tables[idx];
      if (!res.error && Array.isArray(res.data)) {
        if (table === 'pengaturan_toko') {
          if (res.data[0]) db.pengaturan_toko = { ...db.pengaturan_toko, ...res.data[0] };
        } else {
          db[table] = res.data;
        }
      }
    });

    saveDB();
    return { ok: true, mode: 'live' };
  } catch (err) {
    console.error('Gagal sinkronisasi dari Supabase:', err);
    return { ok: false, error: err.message || 'Gagal sinkronisasi data.' };
  }
}

export function formatRupiah(nominal = 0) {
  const n = Number(nominal) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(n);
}

export function formatOpex(nominal) {
  if (nominal === null || nominal === undefined || nominal === '') return 'Belum dicatat';
  return formatRupiah(nominal);
}

export function formatTanggal(isoString) {
  if (!isoString) return '-';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return String(isoString);
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(d);
}

export function toast(message, type = 'info', duration = 3200) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 250ms ease';
    setTimeout(() => el.remove(), 260);
  }, duration);
}

export function openModal({ title = 'Dialog', body = '', footer = '' }) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  document.getElementById('modal-title').textContent = title;
  const bodyEl = document.getElementById('modal-body');
  const footerEl = document.getElementById('modal-footer');
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else {
    bodyEl.innerHTML = '';
    bodyEl.appendChild(body);
  }
  if (typeof footer === 'string') footerEl.innerHTML = footer;
  else {
    footerEl.innerHTML = '';
    footerEl.appendChild(footer);
  }
  root.hidden = false;
  root.setAttribute('aria-hidden', 'false');
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.hidden = true;
  root.setAttribute('aria-hidden', 'true');
}

export function applyTheme(theme) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  localStorage.setItem(THEME_KEY, t);
}

export function getSavedTheme() {
  return localStorage.getItem(THEME_KEY) || 'light';
}

export function getActivePeriodeId() {
  return db.activePeriodeId || db.periode[0]?.id || 'ramadan-2027';
}

export function getActivePeriodeConfig(periodeId = getActivePeriodeId()) {
  const found = db.periode.find((p) => p.id === periodeId);
  return {
    id: periodeId,
    nama: periodeId,
    min_qty_reseller: 15,
    ambang_cashback_pcs: 35,
    nominal_cashback: 50000,
    tarif_packing: 3000,
    ongkir_ref: 5000,
    target_sweep: 'H-15',
    target_tutup: 'H-10',
    ...(found || {})
  };
}

export function setActivePeriodeId(periodeId) {
  db.activePeriodeId = periodeId;
  saveDB();
}

export function getPengaturanToko() {
  return db.pengaturan_toko;
}

export function savePengaturanToko(payload) {
  db.pengaturan_toko = { ...db.pengaturan_toko, ...payload, updated_at: new Date().toISOString() };
  saveDB();
  if (!IS_PREVIEW && supabaseClient) {
    supabaseClient
      .from('pengaturan_toko')
      .upsert({ id: db.pengaturan_toko.id, ...payload, updated_at: db.pengaturan_toko.updated_at })
      .then(({ error }) => {
        if (error) console.error('Gagal sync pengaturan_toko:', error);
      });
  }
  return db.pengaturan_toko;
}

export function getProduk(onlyActive = false) {
  return onlyActive ? db.produk.filter((p) => p.aktif !== false) : [...db.produk];
}

export function getHargaPeriode(produkId, periodeId = getActivePeriodeId()) {
  return db.harga_periode.find((h) => h.produk_id === produkId && h.periode_id === periodeId) || {
    harga_ecer: 0,
    harga_semi_grosir: 0,
    harga_reseller: 0
  };
}

/**
 * Terpesan = Qty PO Terbuka + Qty Nota Belum Diambil/Dikirim
 */
export function getStokTerpesanMap(periodeId = getActivePeriodeId()) {
  const map = new Map();

  // 1. PO Terbuka
  const rekapIds = new Set(
    (db.rekap_order || [])
      .filter((r) => r.periode_id === periodeId && r.status === 'terbuka')
      .map((r) => r.id)
  );
  for (const it of db.rekap_order_item || []) {
    if (!rekapIds.has(it.rekap_order_id)) continue;
    map.set(it.produk_id, (map.get(it.produk_id) || 0) + (Number(it.qty) || 0));
  }

  // 2. Nota Belum Diambil / Dikirim
  const notaBelumKirimIds = new Set(
    (db.nota || [])
      .filter((n) => n.periode_id === periodeId && n.status_kirim !== 'diambil_dikirim')
      .map((n) => n.id)
  );
  for (const ni of db.nota_item || []) {
    if (!notaBelumKirimIds.has(ni.nota_id)) continue;
    map.set(ni.produk_id, (map.get(ni.produk_id) || 0) + (Number(ni.qty) || 0));
  }

  return map;
}

export function getPosisiStok(periodeId = getActivePeriodeId()) {
  const map = new Map();
  const terpesanMap = getStokTerpesanMap(periodeId);

  for (const p of db.produk) {
    const terpesan = terpesanMap.get(p.id) || 0;
    map.set(p.id, {
      produk_id: p.id,
      sku: p.sku,
      nama: p.nama,
      kategori: p.kategori,
      gramasi: p.gramasi,
      hpp: p.hpp,
      aktif: p.aktif,
      stok_masuk: 0,
      cacat: 0,
      titip_toko: 0,
      retur_toko: 0,
      terjual_toko: 0,
      terjual: 0,
      retur_supplier: 0,
      siap_jual: 0,
      stok_terpesan: terpesan,
      stok_ready: 0,
      dititip: 0
    });
  }

  const mutasi = db.mutasi_stok.filter((m) => !periodeId || m.periode_id === periodeId);
  for (const m of mutasi) {
    const row = map.get(m.produk_id);
    if (!row) continue;
    const q = Number(m.qty) || 0;
    switch (m.jenis_mutasi) {
      case 'Stok_Masuk':
        row.stok_masuk += q;
        row.siap_jual += q;
        break;
      case 'Cacat':
        row.cacat += q;
        row.siap_jual -= q;
        break;
      case 'Titip_Toko':
        row.titip_toko += q;
        row.siap_jual -= q;
        row.dititip += q;
        break;
      case 'Retur_Toko':
        row.retur_toko += q;
        row.siap_jual += q;
        row.dititip -= q;
        break;
      case 'Terjual_Toko':
        row.terjual_toko += q;
        row.dititip -= q;
        break;
      case 'Terjual':
        row.terjual += q;
        row.siap_jual -= q;
        break;
      case 'retur_supplier':
        row.retur_supplier += q;
        row.siap_jual -= q;
        break;
      default:
        break;
    }
  }

  for (const row of map.values()) {
    row.stok_ready = row.siap_jual - row.stok_terpesan;
  }

  return Array.from(map.values());
}

export function getRingkasanKas(periodeId = getActivePeriodeId()) {
  const saldoAwal = db.akun_kas.reduce((acc, a) => acc + (Number(a.saldo_awal) || 0), 0);
  const kas = db.buku_kas_harian.filter((k) => !periodeId || k.periode_id === periodeId);
  const totalMasuk = kas.filter((k) => k.tipe === 'masuk').reduce((acc, k) => acc + (Number(k.nominal) || 0), 0);
  const totalKeluar = kas.filter((k) => k.tipe === 'keluar').reduce((acc, k) => acc + (Number(k.nominal) || 0), 0);
  return { saldoAwal, totalMasuk, totalKeluar, saldoAkhir: saldoAwal + totalMasuk - totalKeluar };
}

export function getPiutangNota(periodeId = getActivePeriodeId()) {
  const list = db.nota.filter((n) => !periodeId || n.periode_id === periodeId);
  const totalTagihan = list.reduce((a, n) => a + (Number(n.total_tagihan) || 0), 0);
  const totalDibayar = list.reduce((a, n) => a + (Number(n.total_dibayar) || 0), 0);
  return {
    jumlahNota: list.length,
    totalTagihan,
    totalDibayar,
    sisaPiutang: Math.max(0, totalTagihan - totalDibayar)
  };
}

export function createMutasiBatch(items = [], periodeId = getActivePeriodeId()) {
  const now = new Date().toISOString();
  const created = items
    .filter((i) => i.produk_id && Number(i.qty) > 0 && JENIS_MUTASI_BAKU.includes(i.jenis_mutasi))
    .map((i) => {
      const rec = {
        id: uid('mut'),
        periode_id: periodeId,
        produk_id: i.produk_id,
        jenis_mutasi: i.jenis_mutasi,
        qty: Number(i.qty),
        catatan: i.catatan || '',
        created_at: now
      };
      db.mutasi_stok.unshift(rec);
      return rec;
    });
  saveDB();
  if (!IS_PREVIEW && supabaseClient && created.length) {
    supabaseClient
      .from('mutasi_stok')
      .insert(created)
      .then(({ error }) => {
        if (error) console.error('Gagal insert mutasi_stok ke Supabase:', error);
      });
  }
  return created;
}

export function addOrderItems(rekapId, items = []) {
  const created = items
    .filter((i) => i.produk_id && Number(i.qty) > 0)
    .map((i) => {
      const rec = {
        id: uid('roi'),
        rekap_order_id: rekapId,
        produk_id: i.produk_id,
        qty: Number(i.qty),
        catatan: i.catatan || ''
      };
      db.rekap_order_item.push(rec);
      return rec;
    });
  saveDB();
  if (!IS_PREVIEW && supabaseClient && created.length) {
    supabaseClient
      .from('rekap_order_item')
      .insert(created)
      .then(({ error }) => {
        if (error) console.error('Gagal insert rekap_order_item ke Supabase:', error);
      });
  }
  return created;
}

export function createTitipanBatch(header, items = []) {
  const tipId = uid('tip');
  const titipan = {
    id: tipId,
    periode_id: header.periode_id || getActivePeriodeId(),
    toko_titipan_id: header.toko_titipan_id,
    nomor_surat: header.nomor_surat || `TT-${Date.now().toString().slice(-5)}`,
    status: 'aktif',
    tanggal_titip: header.tanggal_titip || new Date().toISOString().slice(0, 10),
    catatan: header.catatan || ''
  };
  db.titipan.unshift(titipan);

  const titipanItems = [];
  const mutasiBatch = [];
  for (const it of items) {
    const qty = Number(it.qty) || 0;
    if (!it.produk_id || qty <= 0) continue;
    const ti = {
      id: uid('ti'),
      titipan_id: tipId,
      produk_id: it.produk_id,
      qty_titip: qty,
      qty_terjual: 0,
      qty_retur: 0
    };
    db.titipan_item.push(ti);
    titipanItems.push(ti);
    mutasiBatch.push({
      produk_id: it.produk_id,
      jenis_mutasi: 'Titip_Toko',
      qty,
      catatan: `Surat ${titipan.nomor_surat}`
    });
  }

  if (!IS_PREVIEW && supabaseClient) {
    supabaseClient
      .from('titipan')
      .insert(titipan)
      .then(({ error }) => {
        if (error) {
          console.error('Gagal insert titipan:', error);
          return;
        }
        if (titipanItems.length) {
          supabaseClient
            .from('titipan_item')
            .insert(titipanItems)
            .then(({ error: itemErr }) => {
              if (itemErr) console.error('Gagal insert titipan_item:', itemErr);
            });
        }
      });
  }

  if (mutasiBatch.length) createMutasiBatch(mutasiBatch, titipan.periode_id);
  else saveDB();
  return titipan;
}

export async function konversiRekapKeNota({ rekap_id, item_ids, nomor_nota }) {
  if (!IS_PREVIEW && supabaseClient) {
    const { data, error } = await supabaseClient.rpc('rpc_konversi_rekap_ke_nota', {
      p_rekap_id: rekap_id,
      p_item_ids: item_ids,
      p_nomor_nota: nomor_nota || null,
      p_idempotency_key: generateIdempotencyKey('konversi')
    });
    if (error) throw new Error(error.message || 'Gagal konversi PO ke nota di server.');
    await syncFromSupabase();
    return data;
  }

  const rekap = db.rekap_order.find((r) => r.id === rekap_id);
  if (!rekap) throw new Error('Rekap order tidak ditemukan.');
  const items = db.rekap_order_item.filter((i) => i.rekap_order_id === rekap_id && item_ids.includes(i.id));
  if (!items.length) throw new Error('Pilih minimal 1 item untuk dikonversi.');

  const cfg = getActivePeriodeConfig(rekap.periode_id);
  const minReseller = Number(cfg.min_qty_reseller) || 15;

  const finalNomorNota = nomor_nota || `INV-${Date.now().toString().slice(-6)}`;
  const totalQty = items.reduce((a, i) => a + (Number(i.qty) || 0), 0);
  const reseller = db.reseller.find((r) => r.id === rekap.reseller_id);
  const notaId = uid('nota');
  let totalTagihan = 0;

  for (const it of items) {
    const hp = getHargaPeriode(it.produk_id, rekap.periode_id);
    const harga = totalQty >= minReseller ? hp.harga_reseller : hp.harga_ecer;
    totalTagihan += it.qty * harga;
    db.nota_item.push({ id: uid('ni'), nota_id: notaId, produk_id: it.produk_id, qty: it.qty, harga_satuan_snapshot: harga });
    db.mutasi_stok.unshift({
      id: uid('mut'),
      periode_id: rekap.periode_id,
      produk_id: it.produk_id,
      jenis_mutasi: 'Terjual',
      qty: it.qty,
      catatan: `Konversi ${finalNomorNota}`,
      created_at: new Date().toISOString()
    });
  }

  const nota = {
    id: notaId,
    nomor_nota: finalNomorNota,
    periode_id: rekap.periode_id,
    reseller_id: rekap.reseller_id,
    zona_snapshot: reseller?.zona || 'dalam_kota',
    total_tagihan: totalTagihan,
    total_dibayar: 0,
    status_bayar: 'belum_bayar',
    status_kirim: 'belum_kirim',
    created_at: new Date().toISOString()
  };
  db.nota.unshift(nota);

  db.rekap_order_item = db.rekap_order_item.filter((i) => !item_ids.includes(i.id));
  const sisa = db.rekap_order_item.filter((i) => i.rekap_order_id === rekap_id).length;
  if (sisa === 0) rekap.status = 'dinota';

  saveDB();
  return nota;
}

export async function terimaPembayaran({ nota_id, akun_id, nominal, keterangan = '' }) {
  if (!IS_PREVIEW && supabaseClient) {
    const { data, error } = await supabaseClient.rpc('rpc_terima_pembayaran', {
      p_nota_id: nota_id,
      p_akun_id: akun_id,
      p_nominal: Number(nominal) || 0,
      p_keterangan: keterangan || '',
      p_idempotency_key: generateIdempotencyKey('bayar')
    });
    if (error) throw new Error(error.message || 'Gagal mencatat pembayaran di server.');
    await syncFromSupabase();
    return data;
  }

  const nota = db.nota.find((n) => n.id === nota_id);
  if (!nota) throw new Error('Nota tidak ditemukan.');
  const nom = Number(nominal) || 0;
  if (nom <= 0) throw new Error('Nominal pembayaran harus lebih dari 0.');

  const now = new Date().toISOString();
  db.buku_kas_harian.unshift({
    id: uid('kas'),
    periode_id: nota.periode_id,
    akun_id,
    tipe: 'masuk',
    nominal: nom,
    keterangan: keterangan || `Pembayaran ${nota.nomor_nota}`,
    created_at: now
  });
  db.pembayaran_reseller.unshift({
    id: uid('pay'),
    nota_id,
    akun_id,
    nominal: nom,
    keterangan,
    created_at: now
  });

  nota.total_dibayar = (Number(nota.total_dibayar) || 0) + nom;
  nota.status_bayar = nota.total_dibayar >= nota.total_tagihan ? 'lunas' : 'dp';
  saveDB();
  return nota;
}

export async function opnameTarikH15({ titipan_item_id, qty_terjual, qty_retur }) {
  if (!IS_PREVIEW && supabaseClient) {
    const { data, error } = await supabaseClient.rpc('rpc_opname_tarik_h15', {
      p_titipan_item_id: titipan_item_id,
      p_qty_terjual: Number(qty_terjual) || 0,
      p_qty_retur: Number(qty_retur) || 0,
      p_idempotency_key: generateIdempotencyKey('opname')
    });
    if (error) throw new Error(error.message || 'Gagal menyimpan opname H-15 di server.');
    await syncFromSupabase();
    return data;
  }

  const item = db.titipan_item.find((i) => i.id === titipan_item_id);
  if (!item) throw new Error('Item titipan tidak ditemukan.');
  const titipan = db.titipan.find((t) => t.id === item.titipan_id);
  const tj = Number(qty_terjual) || 0;
  const rt = Number(qty_retur) || 0;
  if (tj < 0 || rt < 0) throw new Error('Jumlah terjual/retur tidak boleh negatif.');

  const deltaTerjual = tj - (Number(item.qty_terjual) || 0);
  const deltaRetur = rt - (Number(item.qty_retur) || 0);
  item.qty_terjual = tj;
  item.qty_retur = rt;

  const now = new Date().toISOString();
  const periodeId = titipan?.periode_id || getActivePeriodeId();
  if (deltaTerjual !== 0) {
    db.mutasi_stok.unshift({
      id: uid('mut'),
      periode_id: periodeId,
      produk_id: item.produk_id,
      jenis_mutasi: 'Terjual_Toko',
      qty: Math.abs(deltaTerjual),
      catatan: `Opname H-15 ${titipan?.nomor_surat || ''}`.trim(),
      created_at: now
    });
  }
  if (deltaRetur !== 0) {
    db.mutasi_stok.unshift({
      id: uid('mut'),
      periode_id: periodeId,
      produk_id: item.produk_id,
      jenis_mutasi: 'Retur_Toko',
      qty: Math.abs(deltaRetur),
      catatan: `Tarik H-15 ${titipan?.nomor_surat || ''}`.trim(),
      created_at: now
    });
  }

  saveDB();
  return item;
}

export async function uploadMedia(file, folder = 'umum') {
  if (!file) return '';
  if (!IS_PREVIEW && supabaseClient) {
    const ext = (file.name || 'png').split('.').pop();
    const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabaseClient.storage.from('janbo-media').upload(path, file, {
      cacheControl: '3600',
      upsert: false
    });
    if (error) throw new Error(error.message || 'Gagal mengunggah gambar ke Storage.');
    const { data } = supabaseClient.storage.from('janbo-media').getPublicUrl(path);
    return data?.publicUrl || '';
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

export async function generateKontenAI({ tipe = 'wa_broadcast', produkNama = 'Purnama Butter Cookies', keunggulan = 'kualitas premium & cashback Rp50rb/35 pcs' }) {
  if (tipe === 'prompt_video') {
    return `Vertical 9:16 commercial video prompt: Close-up sinematik ${produkNama} dengan pencahayaan hangat keemasan, teks overlay "${keunggulan}", transisi cepat ke packing rapi, tutup dengan CTA "Order via WhatsApp janbo_btg".`;
  }
  return `Assalamualaikum! Stok ${produkNama} sudah ready di janbo_btg.\n\nKeunggulan: ${keunggulan}.\nTersedia harga ecer & khusus reseller.\nBalas pesan ini untuk amankan stok hari ini ya!`;
}

export function getRekapPeriode(periodeId = getActivePeriodeId()) {
  const kas = getRingkasanKas(periodeId);
  const piutang = getPiutangNota(periodeId);
  const posisiStok = getPosisiStok(periodeId);
  return {
    periode_id: periodeId,
    generated_at: new Date().toISOString(),
    ringkasan: { ...kas, ...piutang },
    posisi_stok: posisiStok,
    nota: db.nota.filter((n) => n.periode_id === periodeId),
    buku_kas: db.buku_kas_harian.filter((k) => k.periode_id === periodeId)
  };
}

export function saveSnapshotPeriode(payload) {
  const idx = db.tutup_musim_snapshot.findIndex((s) => s.periode_id === payload.periode_id);
  const rec = {
    id: idx >= 0 ? db.tutup_musim_snapshot[idx].id : uid('snap'),
    ...payload,
    updated_at: new Date().toISOString()
  };
  if (idx >= 0) db.tutup_musim_snapshot[idx] = rec;
  else db.tutup_musim_snapshot.unshift(rec);
  saveDB();
  if (!IS_PREVIEW && supabaseClient) {
    supabaseClient
      .from('tutup_musim_snapshot')
      .upsert(rec)
      .then(({ error }) => {
        if (error) console.error('Gagal sync tutup_musim_snapshot:', error);
      });
  }
  return rec;
}
