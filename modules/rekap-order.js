/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   modules/rekap-order.js (Rekap Order Reseller/Walk-In, Parser WA & Nota)
   ========================================================================== */

import {
  db,
  saveDB,
  uid,
  getActivePeriodeId,
  getActivePeriodeConfig,
  getHargaPeriode,
  getPosisiStok,
  addOrderItems,
  konversiRekapKeNota,
  escapeHtml,
  formatRupiah,
  formatTanggal,
  toast
} from '../assets/store.js';

let activeTab = 'po'; // 'po' | 'konversi' | 'nota'
let selectedRekapIdForKonversi = '';
let draftItems = [{ produk_id: '', qty: 1, catatan: '' }];
let searchNota = '';

/**
 * Parser cepat teks WhatsApp -> baris { produk_id, qty, catatan }
 */
function parseQuickOrderWA(rawText) {
  const text = (rawText || '').trim();
  if (!text) return { parsed: [], unmatched: 0 };

  const produkAktif = (db.produk || []).filter((p) => p.aktif !== false);
  const parsed = [];
  let unmatched = 0;

  const ALIAS_MAP = {
    'pkt 6': 'paket lebaran isi 6',
    'pkt 4': 'paket lebaran isi 4',
    'exc 6': 'paket exclusif isi 6',
    'exc 4': 'paket exclusif isi 4',
    'eclusif 4': 'paket exclusif isi 4',
    'eclusif 6': 'paket exclusif isi 6',
    'hts': 'hardtop super',
    'htp': 'hardtop premium',
    'hte': 'hardtop exclusif dus',
    'nk': 'nastar kombinasi',
    'nj': 'nastar jumbo',
    'hbc': 'handbag cookies',
    'lk coklat': 'lidah kucing',
    'lk ori': 'lidah kucing',
    'full coklat': 'coklat mutiara'
  };

  const segments = text.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);

  for (const seg of segments) {
    const match = seg.match(/^(.*?)[:=\-\s]+(\d+)\s*(?:pcs|toples|box|dus|btl)?$/i);
    if (!match) {
      unmatched += 1;
      continue;
    }

    const rawKw = match[1].trim().toLowerCase();
    const kw = ALIAS_MAP[rawKw] || rawKw;
    const qty = Number(match[2]) || 0;
    if (!kw || qty <= 0) {
      unmatched += 1;
      continue;
    }

    const found =
      produkAktif.find((p) => (p.sku || '').toLowerCase() === kw) ||
      produkAktif.find((p) => (p.nama || '').toLowerCase().includes(kw)) ||
      produkAktif.find((p) =>
        kw.split(/\s+/).every((word) => word.length > 2 && (p.nama || '').toLowerCase().includes(word))
      );

    if (found) {
      parsed.push({ produk_id: found.id, qty, catatan: '' });
    } else {
      unmatched += 1;
    }
  }

  return { parsed, unmatched };
}

function getResellerById(id) {
  return (db.reseller || []).find((r) => r.id === id);
}

function getProdukById(id) {
  return (db.produk || []).find((p) => p.id === id);
}

function resolveOrCreateReseller(rawInput, zonaBaru = 'dalam_kota') {
  const val = (rawInput || '').trim();
  const walkIn = (db.reseller || []).find((r) => r.kode_reseller === 'WALK-IN') || db.reseller?.[0];
  if (!val) return walkIn?.id || 'res-walkin';

  const matched = (db.reseller || []).find(
    (r) =>
      `${r.kode_reseller} — ${r.nama}`.toLowerCase() === val.toLowerCase() ||
      r.nama.toLowerCase() === val.toLowerCase() ||
      r.kode_reseller.toLowerCase() === val.toLowerCase()
  );
  if (matched) return matched.id;

  const newId = uid('res');
  const kode = `PLG-${String((db.reseller?.length || 0) + 1).padStart(3, '0')}`;
  db.reseller.push({
    id: newId,
    kode_reseller: kode,
    nama: val,
    kontak: '-',
    alamat: 'Input cepat dari Rekap Order',
    zona: zonaBaru === 'luar_kota' ? 'luar_kota' : 'dalam_kota',
    is_dropship: false
  });
  saveDB();
  return newId;
}

function buildNotaPrintHtml(nota, res, items) {
  const rowsHtml = items
    .map((it) => {
      const p = getProdukById(it.produk_id);
      const sub = (Number(it.qty) || 0) * (Number(it.harga_satuan_snapshot) || 0);
      return `
        <tr>
          <td>${escapeHtml(p?.nama || it.produk_id)}</td>
          <td style="text-align:right;">${Number(it.qty) || 0} pcs</td>
          <td style="text-align:right;">${formatRupiah(it.harga_satuan_snapshot)}</td>
          <td style="text-align:right;"><strong>${formatRupiah(sub)}</strong></td>
        </tr>
      `;
    })
    .join('');

  const footerNote = escapeHtml(
    db.pengaturan_toko?.footer_cetak || 'Sisa Akhir H-10 = 0 (Pay-As-Sold) · Terima kasih.'
  );

  return `
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8" />
      <title>Nota ${escapeHtml(nota.nomor_nota)}</title>
      <style>
        body { font-family: Arial, sans-serif; color: #1c1917; padding: 20px; font-size: 13px; }
        .head { display: flex; justify-content: space-between; border-bottom: 2px solid #d97706; padding-bottom: 10px; margin-bottom: 14px; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th, td { border: 1px solid #d6d3d1; padding: 7px 9px; text-align: left; }
        th { background: #fef3c7; }
        .tot { margin-top: 12px; text-align: right; font-size: 14px; line-height: 1.6; }
        .foot { margin-top: 18px; font-size: 11.5px; color: #57534e; text-align: center; }
      </style>
    </head>
    <body>
      <div class="head">
        <div>
          <strong>${escapeHtml(db.pengaturan_toko?.nama_toko || 'janbo_btg')}</strong><br/>
          <small>${escapeHtml(db.pengaturan_toko?.tagline || 'Purnama Butter Cookies · Batang')}</small>
        </div>
        <div style="text-align:right;">
          <strong>NOTA ${escapeHtml(nota.nomor_nota)}</strong><br/>
          <small>${escapeHtml(formatTanggal(nota.created_at))}</small>
        </div>
      </div>
      <div>
        Kepada: <strong>${escapeHtml(res?.nama || nota.reseller_id)}</strong>
        (${escapeHtml(nota.zona_snapshot === 'luar_kota' ? 'Luar Kota' : 'Dalam Kota')})
      </div>
      <table>
        <thead>
          <tr>
            <th>Produk</th>
            <th style="text-align:right;">Qty</th>
            <th style="text-align:right;">Harga</th>
            <th style="text-align:right;">Subtotal</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div class="tot">
        Total Tagihan: <strong>${formatRupiah(nota.total_tagihan)}</strong><br/>
        Sudah Dibayar: ${formatRupiah(nota.total_dibayar)}<br/>
        Status: <strong>${escapeHtml((nota.status_bayar || 'belum_bayar').toUpperCase())}</strong>
      </div>
      <div class="foot">${footerNote}</div>
      <script>window.onload = () => window.print();</script>
    </body>
    </html>
  `;
}

export async function render(container, ctx = {}) {
  const periodeId = getActivePeriodeId();
  const cfg = getActivePeriodeConfig(periodeId);
  const minReseller = Number(cfg.min_qty_reseller) || 15;

  const produkAktif = (db.produk || []).filter((p) => p.aktif !== false);
  const resellers = db.reseller || [];
  const posisiStok = getPosisiStok(periodeId);
  const readyMap = new Map(posisiStok.map((s) => [s.produk_id, s.stok_ready]));

  const rekapList = (db.rekap_order || []).filter((r) => r.periode_id === periodeId);
  const rekapTerbuka = rekapList.filter((r) => r.status === 'terbuka');
  const existingRekap = rekapTerbuka.find((r) => r.id === selectedRekapIdForKonversi) || rekapTerbuka[0] || null;
  if (existingRekap) selectedRekapIdForKonversi = existingRekap.id;

  const notaList = (db.nota || []).filter((n) => {
    if (n.periode_id !== periodeId) return false;
    const q = searchNota.trim().toLowerCase();
    if (!q) return true;
    const res = getResellerById(n.reseller_id);
    return (
      (n.nomor_nota || '').toLowerCase().includes(q) ||
      (res?.nama || '').toLowerCase().includes(q)
    );
  });

  const totalOpenQty = (db.rekap_order_item || []).reduce((acc, it) => {
    const parent = rekapTerbuka.find((r) => r.id === it.rekap_order_id);
    return parent ? acc + (Number(it.qty) || 0) : acc;
  }, 0);

  const totalOmzetNota = notaList.reduce((acc, n) => acc + (Number(n.total_tagihan) || 0), 0);
  const totalPiutangNota = notaList.reduce(
    (acc, n) => acc + Math.max(0, (Number(n.total_tagihan) || 0) - (Number(n.total_dibayar) || 0)),
    0
  );
  const totalTerbayarNota = Math.max(0, totalOmzetNota - totalPiutangNota);

  container.innerHTML = `
    <div class="kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));">
      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--accent-soft); color: var(--accent); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/></svg>
        </div>
        <div>
          <div class="kpi-label">PO / Rekap Terbuka</div>
          <div class="kpi-value">${rekapTerbuka.length}</div>
          <div class="kpi-sub">${totalOpenQty} pcs (Min. Reseller: ${minReseller} pcs)</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--info-soft); color: var(--info); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
        </div>
        <div>
          <div class="kpi-label">Nota Terbit</div>
          <div class="kpi-value">${notaList.length}</div>
          <div class="kpi-sub">Terbayar: ${formatRupiah(totalTerbayarNota)}</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--success-soft); color: var(--success); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
        </div>
        <div>
          <div class="kpi-label">Total Tagihan Nota</div>
          <div class="kpi-value">${formatRupiah(totalOmzetNota)}</div>
          <div class="kpi-sub">Periode aktif</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--warning-soft); color: var(--warning); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        </div>
        <div>
          <div class="kpi-label">Sisa Piutang</div>
          <div class="kpi-value">${formatRupiah(totalPiutangNota)}</div>
          <div class="kpi-sub">Menunggu pelunasan</div>
        </div>
      </div>
    </div>

    <div class="no-print" style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; margin: 18px 0 14px;">
      <div style="display:inline-flex; padding:4px; border-radius:12px; background:var(--bg-surface-alt); border:1px solid var(--border-color); gap:4px; flex-wrap:wrap;">
        <button type="button" class="btn btn-sm ${activeTab === 'po' ? 'btn-primary' : ''}" data-ro-tab="po" style="border:none; box-shadow:none;">
          Input PO / Rekap Order <span class="badge badge-neutral" style="margin-left:4px; font-size:10.5px;">${totalOpenQty} pcs</span>
        </button>
        <button type="button" class="btn btn-sm ${activeTab === 'konversi' ? 'btn-primary' : ''}" data-ro-tab="konversi" style="border:none; box-shadow:none;">
          Proses Nota <span class="badge badge-neutral" style="margin-left:4px; font-size:10.5px;">${rekapTerbuka.length}</span>
        </button>
        <button type="button" class="btn btn-sm ${activeTab === 'nota' ? 'btn-primary' : ''}" data-ro-tab="nota" style="border:none; box-shadow:none;">
          Daftar Nota <span class="badge badge-neutral" style="margin-left:4px; font-size:10.5px;">${notaList.length}</span>
        </button>
      </div>
      <div class="toolbar-group">
        ${existingRekap ? `<button type="button" class="btn btn-sm" id="btn-ro-new-po">+ PO Baru</button>` : ''}
        <button type="button" class="btn btn-sm" onclick="window.print()">Cetak Rekap</button>
      </div>
    </div>

    <!-- TAB 1: INPUT PO & PARSER WA -->
    <section class="card" style="padding:20px; border-radius:16px; border:1px solid var(--border-color); box-shadow:var(--shadow-sm); display:${activeTab === 'po' ? 'block' : 'none'};">
      <div class="card-header">
        <div>
          <h3 class="card-title" style="font-size:15.5px; margin:0;">Input Pesanan / Cicilan PO (Reseller &amp; Walk-In)</h3>
          <div style="font-size:12px;color:var(--text-muted); margin-top:3px;">Gunakan parser cepat WA atau input baris multi-varian secara langsung.</div>
        </div>
        ${existingRekap ? `<span class="badge badge-info">PO Terbuka Aktif</span>` : `<span class="badge badge-neutral">PO Baru</span>`}
      </div>

      <div class="form-grid" style="padding:12px; border-radius:12px; background:var(--bg-surface-alt); border:1px solid var(--border-color); margin-bottom:14px;">
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="ro-reseller">Mitra / Pelanggan *</label>
          <input id="ro-reseller" class="input" list="ro-reseller-list" ${existingRekap ? 'disabled' : ''} placeholder="Pilih mitra atau ketik nama pelanggan baru..." value="${
            existingRekap
              ? (() => {
                  const er = resellers.find((r) => r.id === existingRekap.reseller_id);
                  return er ? escapeHtml(`${er.kode_reseller} — ${er.nama}`) : '';
                })()
              : ''
          }" />
          <datalist id="ro-reseller-list">
            ${resellers
              .map((r) => `<option value="${escapeHtml(`${r.kode_reseller} — ${r.nama}`)}"></option>`)
              .join('')}
          </datalist>
        </div>

        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="ro-zona">Zona Pengiriman (Jika Pelanggan Baru)</label>
          <select id="ro-zona" class="select" ${existingRekap ? 'disabled' : ''}>
            <option value="dalam_kota">Dalam Kota (Batang)</option>
            <option value="luar_kota">Luar Kota (Wajib Lunas Sebelum Kirim)</option>
          </select>
        </div>
      </div>

      <div class="form-group">
        <label class="form-label" for="ro-wa-text">Parser Cepat Teks WhatsApp</label>
        <textarea id="ro-wa-text" class="input" rows="3" placeholder="Contoh: hardtop : 5pcs, pkt 6 : 7, eclusif 4 : 7"></textarea>
        <div style="display:flex; gap:8px; margin-top:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" id="btn-parse-wa">Parse Pesan WA</button>
          <button type="button" class="btn btn-sm" id="btn-add-draft-row">+ Tambah Baris Varian</button>
        </div>
      </div>

      <div class="table-wrap" style="margin-bottom:14px; border:1px solid var(--border-color); border-radius:12px; overflow:hidden;">
        <table class="table" style="font-size:12.5px; margin:0;">
          <thead>
            <tr>
              <th>Produk</th>
              <th style="width:110px;">Qty</th>
              <th class="num">Ready</th>
              <th>Catatan</th>
              <th style="width:60px;"></th>
            </tr>
          </thead>
          <tbody id="ro-draft-rows">
            ${draftItems
              .map((row, idx) => {
                const ready = readyMap.get(row.produk_id) ?? 0;
                return `
                  <tr data-row-idx="${idx}">
                    <td>
                      <select class="select ro-row-produk">
                        <option value="">-- Pilih Produk --</option>
                        ${produkAktif
                          .map(
                            (p) =>
                              `<option value="${p.id}" ${p.id === row.produk_id ? 'selected' : ''}>${escapeHtml(p.sku)} — ${escapeHtml(p.nama)}</option>`
                          )
                          .join('')}
                      </select>
                    </td>
                    <td><input type="number" min="1" class="input ro-row-qty" value="${Number(row.qty) || 1}" /></td>
                    <td class="num"><span class="badge ${ready < 0 ? 'badge-danger' : 'badge-success'}">${ready}</span></td>
                    <td><input type="text" class="input ro-row-catatan" value="${escapeHtml(row.catatan || '')}" placeholder="Opsional" /></td>
                    <td style="text-align:right;"><button type="button" class="icon-btn ro-del-row" title="Hapus">&times;</button></td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
        <div style="font-size:12.5px; color:var(--text-secondary);">
          ${existingRekap ? `Menambahkan cicilan ke PO terbuka: <strong>${escapeHtml(getResellerById(existingRekap.reseller_id)?.nama || existingRekap.id)}</strong>` : 'Membuat PO / Rekap Order baru'}
        </div>
        <div style="display:flex; gap:8px;">
          <button type="button" class="btn btn-primary btn-sm" id="btn-ro-save">Simpan Pesanan</button>
        </div>
      </div>
    </section>

    <!-- TAB 2: PROSES NOTA & LIVE PREVIEW -->
    <section class="card" style="padding:20px; border-radius:16px; border:1px solid var(--border-color); box-shadow:var(--shadow-sm); display:${activeTab === 'konversi' ? 'block' : 'none'};">
      <div class="card-header">
        <div>
          <h3 class="card-title" style="font-size:15.5px; margin:0;">Proses Nota Resmi (Konversi Parsial PO)</h3>
          <div style="font-size:12px;color:var(--text-muted); margin-top:3px;">Syarat harga reseller periode ini: minimal <strong>${minReseller} pcs</strong> per nota.</div>
        </div>
        <select id="kv-select-ro" class="select-compact">
          ${
            rekapTerbuka.length === 0
              ? `<option value="">Tidak ada PO terbuka</option>`
              : rekapTerbuka
                  .map((r) => {
                    const res = getResellerById(r.reseller_id);
                    return `<option value="${r.id}" ${existingRekap?.id === r.id ? 'selected' : ''}>${escapeHtml(res?.nama || r.id)}</option>`;
                  })
                  .join('')
          }
        </select>
      </div>

      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding:10px 12px; border-radius:12px; background:var(--bg-surface-alt); border:1px solid var(--border-color); margin-bottom: 14px;">
        <button type="button" class="btn btn-sm" id="btn-kv-select-all">Pilih Semua</button>
        <button type="button" class="btn btn-sm" id="btn-kv-unselect-all">Batal Pilih</button>
        <div id="kv-live-summary" style="font-size: 12.5px; color: var(--text-secondary); margin-left: 8px;"></div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-kv-submit" style="margin-left: auto;">Terbitkan Nota Resmi</button>
      </div>

      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap:14px; align-items:start;">
        <div class="table-wrap" style="border:1px solid var(--border-color); border-radius:12px; overflow:hidden; grid-column: span 1;">
          <table class="table" style="font-size:12.5px; margin:0;">
            <thead>
              <tr>
                <th style="width:42px;">Pilih</th>
                <th>Produk</th>
                <th class="num">Qty PO</th>
                <th class="num">Harga Tier</th>
                <th>Catatan</th>
                <th class="no-print" style="width:74px;">Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${
                !existingRekap
                  ? `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--text-muted);">Tidak ada item PO terbuka untuk dikonversi.</td></tr>`
                  : (() => {
                      const items = (db.rekap_order_item || []).filter((i) => i.rekap_order_id === existingRekap.id);
                      const totalQty = items.reduce((a, it) => a + (Number(it.qty) || 0), 0);
                      const isResellerTier = totalQty >= minReseller;
                      if (!items.length) {
                        return `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--text-muted);">PO kosong.</td></tr>`;
                      }
                      return items
                        .map((it) => {
                          const p = getProdukById(it.produk_id);
                          const hp = getHargaPeriode(it.produk_id, periodeId);
                          const harga = isResellerTier ? hp.harga_reseller : hp.harga_ecer;
                          return `
                            <tr>
                              <td><input type="checkbox" class="kv-check" value="${it.id}" checked /></td>
                              <td><strong>${escapeHtml(p?.nama || it.produk_id)}</strong></td>
                              <td class="num">${Number(it.qty) || 0} pcs</td>
                              <td class="num">${formatRupiah(harga)}</td>
                              <td>${escapeHtml(it.catatan || '-')}</td>
                              <td class="no-print" style="white-space:nowrap;">
                                <button type="button" class="icon-btn kv-edit-item" data-item-id="${it.id}" title="Edit qty/catatan" style="width:28px;height:28px;">✎</button>
                                <button type="button" class="icon-btn kv-del-item" data-item-id="${it.id}" title="Hapus item" style="width:28px;height:28px;">&times;</button>
                              </td>
                            </tr>
                          `;
                        })
                        .join('');
                    })()
              }
            </tbody>
          </table>
        </div>

        <aside id="kv-live-preview" class="card" style="padding:16px; border-radius:14px; background:var(--bg-surface-alt); border:1px solid var(--border-color);">
          <div style="font-size:11px; text-transform:uppercase; letter-spacing:0.04em; color:var(--text-muted); font-weight:700;">Live Preview Nota</div>
          <div style="font-weight:800; font-size:14px; margin-top:4px;">${escapeHtml(getResellerById(existingRekap?.reseller_id)?.nama || 'Belum ada PO')}</div>
          <div id="kv-preview-lines" style="margin-top:10px; font-size:12.5px; color:var(--text-secondary);">Pilih item di sebelah kiri.</div>
        </aside>
      </div>
    </section>

    <!-- TAB 3: DAFTAR NOTA -->
    <section class="card" style="padding:20px; border-radius:16px; border:1px solid var(--border-color); box-shadow:var(--shadow-sm); display:${activeTab === 'nota' ? 'block' : 'none'};">
      <div class="card-header">
        <div>
          <h3 class="card-title" style="font-size:15.5px; margin:0;">Daftar Nota Resmi</h3>
          <div style="font-size:12px;color:var(--text-muted); margin-top:3px;">Zona Luar Kota terkunci otomatis (wajib lunas) sebelum bisa ditandai dikirim.</div>
        </div>
        <input id="ro-search-nota" class="input" type="search" style="max-width:260px;" placeholder="Cari nomor nota / mitra..." value="${escapeHtml(searchNota)}" />
      </div>

      <div class="table-wrap" style="border:1px solid var(--border-color); border-radius:12px; overflow:hidden;">
        <table class="table" style="font-size:12.5px; margin:0;">
          <thead>
            <tr>
              <th>Nomor Nota</th>
              <th>Mitra / Pelanggan</th>
              <th>Zona</th>
              <th class="num">Total Tagihan</th>
              <th class="num">Dibayar</th>
              <th>Status Bayar</th>
              <th>Status Kirim</th>
              <th class="no-print" style="text-align: right;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${
              notaList.length === 0
                ? `<tr><td colspan="8" style="text-align: center; padding: 28px; color: var(--text-muted);">Belum ada nota yang diterbitkan pada periode ini.</td></tr>`
                : notaList
                    .map((n) => {
                      const res = getResellerById(n.reseller_id);
                      const sisa = Math.max(0, (Number(n.total_tagihan) || 0) - (Number(n.total_dibayar) || 0));
                      const badge =
                        n.status_bayar === 'lunas'
                          ? 'badge-success'
                          : n.status_bayar === 'dp'
                            ? 'badge-warning'
                            : 'badge-danger';
                      const label =
                        n.status_bayar === 'lunas'
                          ? 'Lunas'
                          : n.status_bayar === 'dp'
                            ? 'DP Sebagian'
                            : 'Belum Bayar';

                      const sudahKirim = n.status_kirim === 'diambil_dikirim';
                      const blockedLuarKota = n.zona_snapshot === 'luar_kota' && n.status_bayar !== 'lunas';

                      return `
                        <tr>
                          <td><strong>${escapeHtml(n.nomor_nota)}</strong><div style="font-size:11px;color:var(--text-muted);">${escapeHtml(formatTanggal(n.created_at))}</div></td>
                          <td>${escapeHtml(res?.nama || n.reseller_id)}</td>
                          <td><span class="badge ${n.zona_snapshot === 'luar_kota' ? 'badge-warning' : 'badge-info'}">${n.zona_snapshot === 'luar_kota' ? 'Luar Kota' : 'Dalam Kota'}</span></td>
                          <td class="num"><strong>${formatRupiah(n.total_tagihan)}</strong></td>
                          <td class="num">${formatRupiah(n.total_dibayar)}</td>
                          <td><span class="badge ${badge}">${label}</span></td>
                          <td>
                            <span class="badge ${sudahKirim ? 'badge-success' : blockedLuarKota ? 'badge-danger' : 'badge-neutral'}">
                              ${sudahKirim ? 'Diambil / Dikirim' : blockedLuarKota ? 'Terkunci (Belum Lunas)' : 'Belum Kirim'}
                            </span>
                          </td>
                          <td class="no-print" style="text-align: right; white-space:nowrap;">
                            ${
                              sisa > 0
                                ? `<button type="button" class="btn btn-sm btn-primary" data-pay-nota="${n.id}">Bayar</button>`
                                : ''
                            }
                            ${
                              !sudahKirim
                                ? `<button type="button" class="btn btn-sm" data-kirim-nota="${n.id}" ${blockedLuarKota ? 'title="Wajib lunas sebelum kirim untuk zona Luar Kota"' : ''}>Kirim</button>`
                                : ''
                            }
                            <button type="button" class="btn btn-sm" data-print-nota="${n.id}">Cetak</button>
                          </td>
                        </tr>
                      `;
                    })
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </section>
  `;

  container.querySelectorAll('[data-ro-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.roTab;
      render(container, ctx);
    });
  });

  function updateKvSummary() {
    const summaryEl = container.querySelector('#kv-live-summary');
    const previewLinesEl = container.querySelector('#kv-preview-lines');
    const checkedIds = Array.from(container.querySelectorAll('.kv-check:checked')).map((c) => c.value);
    const items = (db.rekap_order_item || []).filter((it) => checkedIds.includes(it.id));
    const totalQty = items.reduce((a, it) => a + (Number(it.qty) || 0), 0);
    const isResellerTier = totalQty >= minReseller;
    const estTotal = items.reduce((a, it) => {
      const hp = getHargaPeriode(it.produk_id, periodeId);
      return a + (Number(it.qty) || 0) * (isResellerTier ? hp.harga_reseller : hp.harga_ecer);
    }, 0);
    if (summaryEl) {
      summaryEl.innerHTML = items.length
        ? `Terpilih: <strong>${totalQty} pcs</strong> &middot; Tier: <strong>${isResellerTier ? 'Reseller' : 'Ecer'}</strong> &middot; Est. Total: <strong>${formatRupiah(estTotal)}</strong>`
        : 'Belum ada item dipilih.';
    }
    if (previewLinesEl) {
      if (!items.length) {
        previewLinesEl.innerHTML = 'Tidak ada item dipilih untuk nota.';
      } else {
        const res = getResellerById(existingRekap?.reseller_id);
        const zonaNote =
          res?.zona === 'luar_kota'
            ? '<div class="badge badge-warning" style="margin-bottom:8px;">Luar Kota: Wajib Lunas Sebelum Kirim</div>'
            : '<div class="badge badge-info" style="margin-bottom:8px;">Dalam Kota</div>';
        const rows = items
          .map((it) => {
            const p = getProdukById(it.produk_id);
            const hp = getHargaPeriode(it.produk_id, periodeId);
            const h = isResellerTier ? hp.harga_reseller : hp.harga_ecer;
            return `<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px dashed var(--border-color);"><span>${escapeHtml(p?.nama || it.produk_id)} &times; ${it.qty}</span><strong>${formatRupiah(it.qty * h)}</strong></div>`;
          })
          .join('');
        previewLinesEl.innerHTML = `${zonaNote}${rows}<div style="display:flex;justify-content:space-between;margin-top:8px;font-weight:800;color:var(--text-primary);"><span>Estimasi Tagihan</span><span>${formatRupiah(estTotal)}</span></div>`;
      }
    }
  }

  container.querySelectorAll('.kv-check').forEach((chk) => {
    chk.addEventListener('change', updateKvSummary);
  });
  updateKvSummary();

  container.querySelectorAll('.kv-edit-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const it = (db.rekap_order_item || []).find((x) => x.id === btn.dataset.itemId);
      if (!it) return;
      const nextQty = Number(window.prompt('Ubah Qty (pcs):', String(it.qty || 1)));
      if (!Number.isFinite(nextQty) || nextQty <= 0) return;
      it.qty = Math.floor(nextQty);
      it.catatan = window.prompt('Catatan item:', it.catatan || '') ?? it.catatan;
      saveDB();
      toast('Item PO diperbarui.', 'success');
      render(container, ctx);
    });
  });

  container.querySelectorAll('.kv-del-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      db.rekap_order_item = (db.rekap_order_item || []).filter((x) => x.id !== btn.dataset.itemId);
      saveDB();
      toast('Item PO dihapus.', 'info');
      render(container, ctx);
    });
  });

  container.querySelectorAll('[data-pay-nota]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nota = (db.nota || []).find((n) => n.id === btn.dataset.payNota);
      if (!nota) return;
      const sisa = Math.max(0, (Number(nota.total_tagihan) || 0) - (Number(nota.total_dibayar) || 0));
      const rawNom = window.prompt(`Sisa tagihan ${nota.nomor_nota}: ${formatRupiah(sisa)}\nMasukkan nominal pembayaran (DP / Lunas):`, String(sisa));
      const nom = Number(rawNom);
      if (!Number.isFinite(nom) || nom <= 0) return;
      const akunId = (db.akun_kas || [])[0]?.id || 'kas-tunai';
      try {
        const { terimaPembayaran } = await import('../assets/store.js');
        await terimaPembayaran({ nota_id: nota.id, akun_id: akunId, nominal: nom, keterangan: `Bayar ${nota.nomor_nota}` });
        toast(`Pembayaran ${formatRupiah(nom)} tercatat.`, 'success');
        render(container, ctx);
      } catch (err) {
        toast(err.message || 'Gagal mencatat pembayaran.', 'error');
      }
    });
  });

  // Hard-Block Kirim untuk Zona Luar Kota yang Belum Lunas
  container.querySelectorAll('[data-kirim-nota]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nota = (db.nota || []).find((n) => n.id === btn.dataset.kirimNota);
      if (!nota) return;
      if (nota.zona_snapshot === 'luar_kota' && nota.status_bayar !== 'lunas') {
        toast(`Diblokir: Nota ${nota.nomor_nota} zona Luar Kota wajib LUNAS sebelum dikirim.`, 'error', 4200);
        return;
      }
      nota.status_kirim = 'diambil_dikirim';
      saveDB();
      toast(`Nota ${nota.nomor_nota} ditandai sudah diambil/dikirim.`, 'success');
      render(container, ctx);
    });
  });

  function syncDraftFromDOM() {
    const rows = Array.from(container.querySelectorAll('#ro-draft-rows tr[data-row-idx]'));
    if (!rows.length) return;
    draftItems = rows.map((tr) => ({
      produk_id: tr.querySelector('.ro-row-produk')?.value || '',
      qty: Math.max(1, Number(tr.querySelector('.ro-row-qty')?.value) || 1),
      catatan: tr.querySelector('.ro-row-catatan')?.value || ''
    }));
  }

  container.querySelector('#btn-add-draft-row')?.addEventListener('click', () => {
    syncDraftFromDOM();
    draftItems.push({ produk_id: produkAktif[0]?.id || '', qty: 1, catatan: '' });
    render(container, ctx);
  });

  container.querySelectorAll('.ro-del-row').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncDraftFromDOM();
      const idx = Number(btn.closest('tr')?.dataset.rowIdx);
      if (draftItems.length > 1 && idx >= 0) {
        draftItems.splice(idx, 1);
      } else {
        draftItems = [{ produk_id: '', qty: 1, catatan: '' }];
      }
      render(container, ctx);
    });
  });

  container.querySelector('#btn-parse-wa')?.addEventListener('click', () => {
    const raw = container.querySelector('#ro-wa-text')?.value || '';
    const { parsed, unmatched } = parseQuickOrderWA(raw);
    if (!parsed.length) {
      toast('Tidak ada baris produk yang cocok dari pesan WA.', 'warning');
      return;
    }
    draftItems = parsed;
    toast(`Berhasil mem-parse ${parsed.length} varian${unmatched ? ` (${unmatched} baris tidak cocok)` : ''}.`, 'success');
    render(container, ctx);
  });

  container.querySelector('#btn-ro-new-po')?.addEventListener('click', () => {
    selectedRekapIdForKonversi = '';
    render(container, ctx);
  });

  container.querySelector('#btn-ro-save')?.addEventListener('click', () => {
    syncDraftFromDOM();
    const valid = draftItems.filter((d) => d.produk_id && Number(d.qty) > 0);
    if (!valid.length) {
      toast('Pilih minimal 1 produk dan qty > 0.', 'warning');
      return;
    }

    let targetRekap = existingRekap;
    if (!targetRekap) {
      const rawRes = container.querySelector('#ro-reseller')?.value || '';
      const zonaBaru = container.querySelector('#ro-zona')?.value || 'dalam_kota';
      const resellerId = resolveOrCreateReseller(rawRes, zonaBaru);
      targetRekap = {
        id: uid('ro'),
        periode_id: periodeId,
        reseller_id: resellerId,
        status: 'terbuka',
        catatan: '',
        created_at: new Date().toISOString()
      };
      db.rekap_order.unshift(targetRekap);
      selectedRekapIdForKonversi = targetRekap.id;
    }

    addOrderItems(targetRekap.id, valid);
    draftItems = [{ produk_id: '', qty: 1, catatan: '' }];
    toast(`${valid.length} item pesanan berhasil disimpan ke PO.`, 'success');
    render(container, ctx);
  });

  container.querySelector('#kv-select-ro')?.addEventListener('change', (e) => {
    selectedRekapIdForKonversi = e.target.value;
    render(container, ctx);
  });

  container.querySelector('#btn-kv-select-all')?.addEventListener('click', () => {
    container.querySelectorAll('.kv-check').forEach((chk) => {
      chk.checked = true;
    });
    updateKvSummary();
  });

  container.querySelector('#btn-kv-unselect-all')?.addEventListener('click', () => {
    container.querySelectorAll('.kv-check').forEach((chk) => {
      chk.checked = false;
    });
    updateKvSummary();
  });

  container.querySelector('#btn-kv-submit')?.addEventListener('click', async () => {
    if (!existingRekap) {
      toast('Pilih PO terbuka terlebih dahulu.', 'warning');
      return;
    }
    const checkedIds = Array.from(container.querySelectorAll('.kv-check:checked')).map((c) => c.value);
    if (!checkedIds.length) {
      toast('Pilih minimal 1 item untuk diterbitkan menjadi nota.', 'warning');
      return;
    }
    try {
      const nota = await konversiRekapKeNota({
        rekap_id: existingRekap.id,
        item_ids: checkedIds
      });
      toast(`Nota ${nota.nomor_nota} berhasil diterbitkan.`, 'success');
      activeTab = 'nota';
      render(container, ctx);
    } catch (err) {
      toast(err.message || 'Gagal menerbitkan nota.', 'error');
    }
  });

  container.querySelector('#ro-search-nota')?.addEventListener('input', (e) => {
    searchNota = e.target.value;
    render(container, ctx);
  });

  container.querySelectorAll('[data-print-nota]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const notaId = btn.dataset.printNota;
      const nota = (db.nota || []).find((n) => n.id === notaId);
      if (!nota) return;
      const res = getResellerById(nota.reseller_id);
      const items = (db.nota_item || []).filter((it) => it.nota_id === notaId);
      const win = window.open('', '_blank', 'width=720,height=640');
      if (!win) {
        toast('Izinkan popup browser untuk mencetak nota.', 'warning');
        return;
      }
      win.document.write(buildNotaPrintHtml(nota, res, items));
      win.document.close();
    });
  });
}
