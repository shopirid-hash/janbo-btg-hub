/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   assets/store.js (State, Mode Preview/Live, Mapper SQL, RPC & Helper Global)
   ========================================================================== */

// Saklar mode:
// true  = Mode Preview Lokal (localStorage, aman untuk uji UI/UX)
// false = Mode Produksi (terhubung ke Supabase)
export const IS_PREVIEW = true;

// Isi saat cutover produksi di Batch 4 (HANYA gunakan Anon Public Key!)
export const SUPABASE_CONFIG = {
  url: '',
  anonKey: ''
};

// 7 jenis mutasi baku sesuai CHECK constraint public.mutasi_stok.jenis_mutasi
export const JENIS_MUTASI_BAKU = [
  'Stok_Masuk',
  'Cacat',
  'Titip_Toko',
  'Retur_Toko',
  'Terjual_Toko',
  'Terjual',
  'retur_supplier'
];

const STORAGE_KEY = 'janbo_btg_preview_db_v1';
const THEME_KEY = 'janbo_btg_theme';

// Inisialisasi Supabase client (hanya aktif saat IS_PREVIEW = false)
export let supabaseClient = null;
if (!IS_PREVIEW && window.supabase && SUPABASE_CONFIG.url && SUPABASE_CONFIG.anonKey) {
  supabaseClient = window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);
}

// ==========================================================================
// SEED DATA AWAL UNTUK MODE PREVIEW
// ==========================================================================
function createSeedData() {
  return {
    activePeriodeId: 'ramadan-2027',
    pengaturan_toko: {
      id: 'store-1',
      nama_toko: 'janbo_btg',
      tagline: 'POS & Distribution Hub',
      logo_url: '',
      banner_url: '',
      footer_cetak: 'Terima kasih telah berbelanja di janbo_btg.'
    },
    periode: [
      { id: 'ramadan-2027', nama: 'Ramadan 2027', status: 'aktif', tanggal_mulai: '2027-02-01', tanggal_selesai: '2027-03-31' },
      { id: 'ramadan-2026', nama: 'Ramadan 2026', status: 'tutup', tanggal_mulai: '2026-02-15', tanggal_selesai: '2026-04-05' },
      { id: 'ramadan-2025', nama: 'Ramadan 2025', status: 'tutup', tanggal_mulai: '2025-02-28', tanggal_selesai: '2025-04-15' }
    ],
    akun_kas: [
      { id: 'kas-tunai', nama: 'Kas Tunai', tipe: 'tunai', saldo_awal: 2500000, aktif: true },
      { id: 'kas-bca', nama: 'Transfer Bank', tipe: 'bank', saldo_awal: 5000000, aktif: true }
    ],
    produk: [
      { id: 'p-1', sku: 'JB-KRM-01', nama: 'Kurma Sukkari 500g', kategori: 'Kurma', gramasi: '500g', hpp: 38000, foto_url: '', aktif: true },
      { id: 'p-2', sku: 'JB-KRM-02', nama: 'Kurma Khalas 1kg', kategori: 'Kurma', gramasi: '1kg', hpp: 48000, foto_url: '', aktif: true },
      { id: 'p-3', sku: 'JB-KUE-01', nama: 'Nastar Premium Toples', kategori: 'Kue Kering', gramasi: '450g', hpp: 55000, foto_url: '', aktif: true },
      { id: 'p-4', sku: 'JB-KUE-02', nama: 'Kastengel Keju Edam', kategori: 'Kue Kering', gramasi: '450g', hpp: 60000, foto_url: '', aktif: true }
    ],
    harga_periode: [
      { id: 'hp-1', produk_id: 'p-1', periode_id: 'ramadan-2027', harga_ecer: 55000, harga_semi_grosir: 50000, harga_reseller: 46000 },
      { id: 'hp-2', produk_id: 'p-2', periode_id: 'ramadan-2027', harga_ecer: 68000, harga_semi_grosir: 62000, harga_reseller: 58000 },
      { id: 'hp-3', produk_id: 'p-3', periode_id: 'ramadan-2027', harga_ecer: 80000, harga_semi_grosir: 74000, harga_reseller: 68000 },
      { id: 'hp-4', produk_id: 'p-4', periode_id: 'ramadan-2027', harga_ecer: 85000, harga_semi_grosir: 79000, harga_reseller: 73000 }
    ],
    mutasi_stok: [
      { id: 'm-1', periode_id: 'ramadan-2027', produk_id: 'p-1', jenis_mutasi: 'Stok_Masuk', qty: 120, catatan: 'Stok awal batch 1', created_at: '2026-12-20T08:00:00Z' },
      { id: 'm-2', periode_id: 'ramadan-2027', produk_id: 'p-2', jenis_mutasi: 'Stok_Masuk', qty: 90, catatan: 'Stok awal batch 1', created_at: '2026-12-20T08:05:00Z' },
      { id: 'm-3', periode_id: 'ramadan-2027', produk_id: 'p-3', jenis_mutasi: 'Stok_Masuk', qty: 60, catatan: 'Produksi gelombang 1', created_at: '2026-12-21T09:00:00Z' },
      { id: 'm-4', periode_id: 'ramadan-2027', produk_id: 'p-4', jenis_mutasi: 'Stok_Masuk', qty: 40, catatan: 'Produksi gelombang 1', created_at: '2026-12-21T09:15:00Z' },
      { id: 'm-5', periode_id: 'ramadan-2027', produk_id: 'p-1', jenis_mutasi: 'Titip_Toko', qty: 20, catatan: 'Titip Toko Berkah', created_at: '2026-12-22T10:00:00Z' }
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
      { id: 'roi-1', rekap_order_id: 'ro-1', produk_id: 'p-1', qty: 12, catatan: 'Kirim sore' },
      { id: 'roi-2', rekap_order_id: 'ro-1', produk_id: 'p-3', qty: 6, catatan: '' }
    ],
    titipan: [
      { id: 'tip-1', periode_id: 'ramadan-2027', toko_titipan_id: 'tt-1', nomor_surat: 'TT-2027-001', status: 'aktif', tanggal_titip: '2026-12-22', catatan: 'Display rak depan' }
    ],
    titipan_item: [
      { id: 'ti-1', titipan_id: 'tip-1', produk_id: 'p-1', qty_titip: 20, qty_terjual: 5, qty_retur: 0 }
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
        judul: 'Promo Early Bird Kurma Sukkari',
        isi: 'Assalamualaikum! Open PO Kurma Sukkari 500g kualitas premium. Harga khusus reseller mulai 10 pcs. Yuk amankan stok sekarang!',
        media_url: '',
        created_at: '2026-12-24T08:00:00Z'
      }
    ],
    tutup_musim_snapshot: [
      { id: 'snap-2026', periode_id: 'ramadan-2026', label: 'Ramadan 2026', omzet: 68500000, laba_kotor: 19200000, total_opex: 4100000, total_qty: 1120, catatan: 'Data historis' },
      { id: 'snap-2025', periode_id: 'ramadan-2025', label: 'Ramadan 2025', omzet: 49200000, laba_kotor: 13800000, total_opex: 3200000, total_qty: 840, catatan: 'Data historis' }
    ]
  };
}

// ==========================================================================
// MANAJEMEN STATE LOKAL
// ==========================================================================
function loadDB() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('Gagal membaca localStorage, menggunakan seed baru.', e);
  }
  const seed = createSeedData();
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

// ==========================================================================
// FORMATTER & UI HELPER GLOBAL (TOAST, MODAL, TEMA)
// ==========================================================================
export function formatRupiah(nominal = 0) {
  const n = Number(nominal) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(n);
}

export function formatTanggal(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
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

// ==========================================================================
// GETTER DATA & AGREGASI (DIPAKAI LINTAS MODUL)
// ==========================================================================
export function getActivePeriodeId() {
  return db.activePeriodeId || db.periode[0]?.id || 'ramadan-2027';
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

export function getPosisiStok(periodeId = getActivePeriodeId()) {
  const map = new Map();
  for (const p of db.produk) {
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

// ==========================================================================
// HELPER BATCH MULTI-VARIAN & RPC ATOMIK
// ==========================================================================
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

  const mutasiBatch = [];
  for (const it of items) {
    const qty = Number(it.qty) || 0;
    if (!it.produk_id || qty <= 0) continue;
    db.titipan_item.push({
      id: uid('ti'),
      titipan_id: tipId,
      produk_id: it.produk_id,
      qty_titip: qty,
      qty_terjual: 0,
      qty_retur: 0
    });
    mutasiBatch.push({
      produk_id: it.produk_id,
      jenis_mutasi: 'Titip_Toko',
      qty,
      catatan: `Surat ${titipan.nomor_surat}`
    });
  }
  if (mutasiBatch.length) createMutasiBatch(mutasiBatch, titipan.periode_id);
  else saveDB();
  return titipan;
}

export async function konversiRekapKeNota({ rekap_id, item_ids, nomor_nota }) {
  const rekap = db.rekap_order.find((r) => r.id === rekap_id);
  if (!rekap) throw new Error('Rekap order tidak ditemukan.');
  const items = db.rekap_order_item.filter((i) => i.rekap_order_id === rekap_id && item_ids.includes(i.id));
  if (!items.length) throw new Error('Pilih minimal 1 item untuk dikonversi.');

  const totalQty = items.reduce((a, i) => a + (Number(i.qty) || 0), 0);
  const reseller = db.reseller.find((r) => r.id === rekap.reseller_id);
  const notaId = uid('nota');
  let totalTagihan = 0;

  for (const it of items) {
    const hp = getHargaPeriode(it.produk_id, rekap.periode_id);
    const harga = totalQty >= 10 ? hp.harga_reseller : hp.harga_ecer;
    totalTagihan += it.qty * harga;
    db.nota_item.push({ id: uid('ni'), nota_id: notaId, produk_id: it.produk_id, qty: it.qty, harga_satuan_snapshot: harga });
    db.mutasi_stok.unshift({
      id: uid('mut'),
      periode_id: rekap.periode_id,
      produk_id: it.produk_id,
      jenis_mutasi: 'Terjual',
      qty: it.qty,
      catatan: `Konversi ${nomor_nota}`,
      created_at: new Date().toISOString()
    });
  }

  const nota = {
    id: notaId,
    nomor_nota: nomor_nota || `INV-${Date.now().toString().slice(-6)}`,
    periode_id: rekap.periode_id,
    reseller_id: rekap.reseller_id,
    zona_snapshot: reseller?.zona || 'dalam_kota',
    total_tagihan: totalTagihan,
    total_dibayar: 0,
    status_bayar: 'belum_bayar',
    created_at: new Date().toISOString()
  };
  db.nota.unshift(nota);

  // Hapus item yang sudah dikonversi
  db.rekap_order_item = db.rekap_order_item.filter((i) => !item_ids.includes(i.id));
  const sisa = db.rekap_order_item.filter((i) => i.rekap_order_id === rekap_id).length;
  if (sisa === 0) rekap.status = 'dinota';

  saveDB();
  return nota;
}

export async function terimaPembayaran({ nota_id, akun_id, nominal, keterangan = '' }) {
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
  const item = db.titipan_item.find((i) => i.id === titipan_item_id);
  if (!item) throw new Error('Item titipan tidak ditemukan.');
  const titipan = db.titipan.find((t) => t.id === item.titipan_id);
  const tj = Number(qty_terjual) || 0;
  const rt = Number(qty_retur) || 0;
  item.qty_terjual = tj;
  item.qty_retur = rt;

  const batch = [];
  if (tj > 0) batch.push({ produk_id: item.produk_id, jenis_mutasi: 'Terjual_Toko', qty: tj, catatan: `Opname ${titipan?.nomor_surat || ''}` });
  if (rt > 0) batch.push({ produk_id: item.produk_id, jenis_mutasi: 'Retur_Toko', qty: rt, catatan: `Retur ${titipan?.nomor_surat || ''}` });
  if (batch.length) createMutasiBatch(batch, titipan?.periode_id);
  else saveDB();
  return item;
}

// ==========================================================================
// UPLOAD MEDIA, AI COPYWRITING, REKAP EXCEL & SNAPSHOT PERIODE
// ==========================================================================
export async function uploadMedia(file) {
  if (!file) return '';
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

export async function generateKontenAI({ tipe = 'wa_broadcast', produkNama = 'Produk janbo_btg', keunggulan = 'kualitas premium & harga reseller ramah' }) {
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
  return rec;
}
