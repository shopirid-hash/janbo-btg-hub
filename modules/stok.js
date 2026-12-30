/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   modules/stok.js (Versi Utuh: Ledger Multi-Varian, Anti-XSS & Restock WA)
   ========================================================================== */

import {
  db,
  JENIS_MUTASI_BAKU,
  getActivePeriodeId,
  getPosisiStok,
  createMutasiBatch,
  formatTanggal,
  openModal,
  closeModal,
  toast
} from '../assets/store.js';

let searchQuery = '';
let filterJenis = 'semua';
let filterKondisi = 'semua'; // 'semua' | 'aman' | 'menipis' | 'habis'
let filterDateFrom = '';
let filterDateTo = '';
let targetStokAman = 20;

const MUTASI_LABEL = {
  Stok_Masuk: { label: 'Stok Masuk', badge: 'badge-success', sign: '+' },
  Cacat: { label: 'Cacat / Rusak', badge: 'badge-danger', sign: '−' },
  Titip_Toko: { label: 'Titip Toko', badge: 'badge-info', sign: '−' },
  Retur_Toko: { label: 'Retur Toko', badge: 'badge-success', sign: '+' },
  Terjual_Toko: { label: 'Terjual Toko', badge: 'badge-warning', sign: '−' },
  Terjual: { label: 'Terjual', badge: 'badge-warning', sign: '−' },
  retur_supplier: { label: 'Retur Supplier', badge: 'badge-danger', sign: '−' }
};

/**
 * Sanitasi teks user untuk mencegah XSS pada template HTML
 */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getPeriodeLabel(periodeId) {
  const p = db.periode.find((item) => item.id === periodeId);
  return p ? p.nama : periodeId;
}

function getProdukById(id) {
  return db.produk.find((p) => p.id === id);
}

/**
 * Hitung total qty PO terbuka (Rekap Order berstatus 'terbuka') per produk
 */
function getPoTerbukaMap(periodeId) {
  const map = new Map();
  const rekapIds = new Set(
    (db.rekap_order || [])
      .filter((r) => r.periode_id === periodeId && r.status === 'terbuka')
      .map((r) => r.id)
  );
  for (const it of db.rekap_order_item || []) {
    if (!rekapIds.has(it.rekap_order_id)) continue;
    map.set(it.produk_id, (map.get(it.produk_id) || 0) + (Number(it.qty) || 0));
  }
  return map;
}

/**
 * Modal Rekomendasi Pesan ke Supplier (otomatis hitung dari Target & PO Terbuka)
 */
function openRestockModal(posisi, poMap, periodeId) {
  const bodyEl = document.createElement('div');
  bodyEl.innerHTML = `
    <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 14px; flex-wrap: wrap;">
      <div style="flex: 1; min-width: 180px;">
        <label class="form-label" for="rst-target">Target Stok Aman per SKU (pcs)</label>
        <input id="rst-target" class="input" type="number" min="0" value="${targetStokAman}" />
      </div>
      <div style="flex: 1; min-width: 220px; font-size: 12px; color: var(--text-muted); padding-top: 18px;">
        Rumus: <strong>(Target + PO Terbuka) &minus; Siap Jual</strong>
      </div>
    </div>

    <div class="table-wrap" style="max-height: 240px; overflow-y: auto; margin-bottom: 12px;">
      <table class="table" style="font-size: 12.5px;">
        <thead>
          <tr>
            <th>Produk</th>
            <th class="num">Siap Jual</th>
            <th class="num">PO Terbuka</th>
            <th class="num">Saran Pesan</th>
          </tr>
        </thead>
        <tbody id="rst-tbody"></tbody>
      </table>
    </div>

    <div class="form-group" style="margin-bottom: 0;">
      <label class="form-label" for="rst-wa-text">Draft Pesan PO ke WhatsApp Supplier</label>
      <textarea id="rst-wa-text" class="input" rows="5" readonly style="font-family: monospace; font-size: 12px;"></textarea>
    </div>
  `;

  function hitung() {
    const target = Math.max(0, Number(bodyEl.querySelector('#rst-target').value) || 0);
    targetStokAman = target;

    const perluPesan = [];
    const rowsHtml = posisi
      .filter((r) => r.aktif !== false)
      .map((r) => {
        const poQty = poMap.get(r.produk_id) || 0;
        const saran = Math.max(0, target + poQty - r.siap_jual);
        if (saran > 0) perluPesan.push({ ...r, poQty, saran });
        return `
          <tr>
            <td><strong>${escapeHtml(r.nama)}</strong><div style="font-size:11px;color:var(--text-muted);">${escapeHtml(r.sku)}</div></td>
            <td class="num">${r.siap_jual}</td>
            <td class="num">${poQty}</td>
            <td class="num">${saran > 0 ? `<span class="badge badge-warning">+${saran} pcs</span>` : `<span class="badge badge-success">Aman</span>`}</td>
          </tr>
        `;
      })
      .join('');

    bodyEl.querySelector('#rst-tbody').innerHTML =
      rowsHtml || `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);">Belum ada produk aktif.</td></tr>`;

    const lines = [
      `*ORDER RESTOCK SUPPLIER — ${getPeriodeLabel(periodeId).toUpperCase()}*`,
      `Mohon bantuannya untuk menyiapkan stok berikut:`,
      `--------------------------------`
    ];
    if (perluPesan.length === 0) {
      lines.push(`Semua stok saat ini masih aman di atas target (${target} pcs).`);
    } else {
      perluPesan.forEach((it, idx) => {
        lines.push(`${idx + 1}. *${it.nama}* (${it.sku}) — *${it.saran} pcs*`);
      });
    }
    lines.push(`--------------------------------`);
    lines.push(`Terima kasih.`);
    bodyEl.querySelector('#rst-wa-text').value = lines.join('\n');
  }

  bodyEl.querySelector('#rst-target').addEventListener('input', hitung);
  hitung();

  const footerEl = document.createElement('div');
  footerEl.style.cssText = 'display: flex; gap: 8px; justify-content: flex-end; width: 100%;';
  footerEl.innerHTML = `
    <button type="button" class="btn" id="btn-rst-close">Tutup</button>
    <button type="button" class="btn btn-primary" id="btn-rst-copy">Salin Teks PO (WA)</button>
  `;

  openModal({
    title: 'Rekomendasi Restock Supplier',
    body: bodyEl,
    footer: footerEl
  });

  footerEl.querySelector('#btn-rst-close').addEventListener('click', closeModal);
  footerEl.querySelector('#btn-rst-copy').addEventListener('click', async () => {
    const text = bodyEl.querySelector('#rst-wa-text').value;
    try {
      await navigator.clipboard.writeText(text);
      toast('Draft PO supplier berhasil disalin!', 'success');
    } catch (_) {
      bodyEl.querySelector('#rst-wa-text').select();
      document.execCommand('copy');
      toast('Draft PO supplier berhasil disalin!', 'success');
    }
  });
}

/**
 * Modal catat mutasi stok multi-varian sekaligus
 */
function openMutasiModal(onSaved = () => {}, preselectProdukId = null) {
  const produkAktif = db.produk.filter((p) => p.aktif !== false);
  const bodyEl = document.createElement('div');

  bodyEl.innerHTML = `
    <div class="form-grid">
      <div class="form-group">
        <label class="form-label" for="mut-jenis">Jenis Mutasi *</label>
        <select id="mut-jenis" class="select">
          ${JENIS_MUTASI_BAKU.map(
            (j) => `<option value="${j}">${escapeHtml(MUTASI_LABEL[j]?.label || j)}</option>`
          ).join('')}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label" for="mut-catatan">Catatan Umum</label>
        <input id="mut-catatan" class="input" type="text" placeholder="Contoh: Barang masuk batch 2 / koreksi" />
      </div>
    </div>

    <div style="font-size: 12px; font-weight: 700; color: var(--text-secondary); margin: 4px 0 8px;">
      Daftar Produk &amp; Jumlah (Multi-Varian)
    </div>
    <div id="mut-rows" style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px;"></div>
    <button id="btn-add-mut-row" type="button" class="btn btn-sm">+ Tambah Baris Produk</button>
  `;

  const rowsWrap = bodyEl.querySelector('#mut-rows');

  function addRow(defaultProdukId = '') {
    const row = document.createElement('div');
    row.style.cssText = 'display: grid; grid-template-columns: 1fr 100px 36px; gap: 8px; align-items: center;';
    row.innerHTML = `
      <select class="select mut-produk">
        ${produkAktif
          .map(
            (p) =>
              `<option value="${p.id}" ${p.id === defaultProdukId ? 'selected' : ''}>${escapeHtml(p.sku)} — ${escapeHtml(p.nama)}</option>`
          )
          .join('')}
      </select>
      <input class="input mut-qty" type="number" min="1" value="1" placeholder="Qty" />
      <button type="button" class="icon-btn btn-del-row" title="Hapus baris">&times;</button>
    `;
    row.querySelector('.btn-del-row').addEventListener('click', () => {
      if (rowsWrap.children.length > 1) row.remove();
    });
    rowsWrap.appendChild(row);
  }

  addRow(preselectProdukId || produkAktif[0]?.id || '');
  bodyEl.querySelector('#btn-add-mut-row').addEventListener('click', () => addRow());

  const footerEl = document.createElement('div');
  footerEl.style.cssText = 'display: flex; gap: 8px; justify-content: flex-end; width: 100%;';
  footerEl.innerHTML = `
    <button type="button" class="btn" id="btn-mut-cancel">Batal</button>
    <button type="button" class="btn btn-primary" id="btn-mut-save">Simpan Mutasi</button>
  `;

  openModal({
    title: 'Catat Mutasi Stok (Multi-Varian)',
    body: bodyEl,
    footer: footerEl
  });

  footerEl.querySelector('#btn-mut-cancel').addEventListener('click', closeModal);
  footerEl.querySelector('#btn-mut-save').addEventListener('click', () => {
    const jenis_mutasi = bodyEl.querySelector('#mut-jenis').value;
    const catatan = bodyEl.querySelector('#mut-catatan').value.trim();

    const items = Array.from(rowsWrap.children).map((row) => ({
      produk_id: row.querySelector('.mut-produk').value,
      jenis_mutasi,
      qty: Number(row.querySelector('.mut-qty').value) || 0,
      catatan
    }));

    const valid = items.filter((it) => it.produk_id && it.qty > 0);
    if (!valid.length) {
      toast('Masukkan minimal 1 produk dengan jumlah > 0.', 'warning');
      return;
    }

    createMutasiBatch(valid, getActivePeriodeId());
    closeModal();
    toast(`${valid.length} mutasi stok berhasil dicatat.`, 'success');
    onSaved();
  });
}

export async function render(container) {
  const periodeId = getActivePeriodeId();
  const posisi = getPosisiStok(periodeId);
  const poMap = getPoTerbukaMap(periodeId);

  const totalSiapJual = posisi.reduce((a, r) => a + r.siap_jual, 0);
  const totalDititip = posisi.reduce((a, r) => a + r.dititip, 0);
  const totalTerjual = posisi.reduce((a, r) => a + r.terjual + r.terjual_toko, 0);
  const totalMenipis = posisi.filter((r) => r.aktif !== false && r.siap_jual <= 10).length;

  const q = searchQuery.toLowerCase();
  const filteredPosisi = posisi.filter((r) => {
    const matchQ =
      !q ||
      r.sku.toLowerCase().includes(q) ||
      r.nama.toLowerCase().includes(q) ||
      (r.kategori || '').toLowerCase().includes(q);
    const matchKondisi =
      filterKondisi === 'semua' ||
      (filterKondisi === 'habis' && r.siap_jual <= 0) ||
      (filterKondisi === 'menipis' && r.siap_jual > 0 && r.siap_jual <= 10) ||
      (filterKondisi === 'aman' && r.siap_jual > 10);
    return matchQ && matchKondisi;
  });

  const riwayat = (db.mutasi_stok || []).filter((m) => {
    if (m.periode_id !== periodeId) return false;
    if (filterJenis !== 'semua' && m.jenis_mutasi !== filterJenis) return false;
    const tgl = (m.created_at || '').slice(0, 10);
    if (filterDateFrom && tgl < filterDateFrom) return false;
    if (filterDateTo && tgl > filterDateTo) return false;
    if (q) {
      const p = getProdukById(m.produk_id);
      const hay = `${p?.sku || ''} ${p?.nama || ''} ${m.catatan || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  container.innerHTML = `
    <div class="kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));">
      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, var(--success-soft), rgba(16,185,129,0.28)); color: var(--success); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.45);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
        </div>
        <div>
          <div class="kpi-label" style="font-size: 11px;">Siap Jual</div>
          <div class="kpi-value" style="font-size: 20px; margin-top: 2px;">${totalSiapJual} pcs</div>
          <div class="kpi-sub" style="font-size: 11px; margin-top: 1px;">Stok gudang aktif</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, var(--info-soft), rgba(56,189,248,0.28)); color: var(--info); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.45);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
        </div>
        <div>
          <div class="kpi-label" style="font-size: 11px;">Dititip di Toko</div>
          <div class="kpi-value" style="font-size: 20px; margin-top: 2px;">${totalDititip} pcs</div>
          <div class="kpi-sub" style="font-size: 11px; margin-top: 1px;">Stok konsinyasi berjalan</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, var(--accent-soft), rgba(245,158,11,0.28)); color: var(--accent); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.45);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>
        </div>
        <div>
          <div class="kpi-label" style="font-size: 11px;">Total Terjual</div>
          <div class="kpi-value" style="font-size: 20px; margin-top: 2px;">${totalTerjual} pcs</div>
          <div class="kpi-sub" style="font-size: 11px; margin-top: 1px;">Reseller, Walk-in &amp; Toko</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, var(--warning-soft), rgba(245,158,11,0.28)); color: var(--warning); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.45);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
        </div>
        <div>
          <div class="kpi-label" style="font-size: 11px;">Stok Menipis (&le;10)</div>
          <div class="kpi-value" style="font-size: 20px; margin-top: 2px;">${totalMenipis} SKU</div>
          <div class="kpi-sub" style="font-size: 11px; margin-top: 1px;">Perlu cek restock</div>
        </div>
      </div>
    </div>

    <div class="card" style="padding: 16px;">
      <div class="toolbar no-print" style="flex-direction: column; align-items: stretch; gap: 12px; padding-bottom: 14px; border-bottom: 1px solid var(--border-color); margin-bottom: 14px;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
          <div style="position: relative; flex: 1; min-width: 240px; max-width: 380px;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="position: absolute; left: 10px; top: 50%; transform: translateY(-50%); width: 15px; height: 15px; color: var(--text-muted); pointer-events: none;"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input id="stok-search" class="input" type="search" placeholder="Cari SKU, produk, atau catatan..." value="${escapeHtml(searchQuery)}" style="padding-left: 34px; font-size: 13px;" />
          </div>
          <div class="toolbar-group">
            <button id="btn-stok-restock" class="btn btn-sm" type="button" style="font-size: 12px; gap: 6px; padding: 7px 12px;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 14px; height: 14px;"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
              Hitung Restock
            </button>
            <button id="btn-stok-print" class="btn btn-sm" type="button" style="font-size: 12px; gap: 6px; padding: 7px 12px;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 14px; height: 14px;"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
              Cetak Stok
            </button>
            <button id="btn-stok-add" class="btn btn-primary btn-sm" type="button" style="font-size: 12px; gap: 6px; padding: 7px 14px;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="width: 14px; height: 14px;"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              Catat Mutasi
            </button>
          </div>
        </div>

        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <select id="stok-filter-kondisi" class="select-compact" style="font-size: 12px;">
            <option value="semua" ${filterKondisi === 'semua' ? 'selected' : ''}>Semua Kondisi</option>
            <option value="aman" ${filterKondisi === 'aman' ? 'selected' : ''}>Stok Aman (&gt;10)</option>
            <option value="menipis" ${filterKondisi === 'menipis' ? 'selected' : ''}>Menipis (1–10)</option>
            <option value="habis" ${filterKondisi === 'habis' ? 'selected' : ''}>Habis (0)</option>
          </select>
          <span style="margin-left: auto; font-size: 12px; color: var(--text-muted);">
            Periode: <strong>${escapeHtml(getPeriodeLabel(periodeId))}</strong>
          </span>
        </div>
      </div>

      <h3 style="margin: 0 0 10px; font-size: 14px; font-weight: 700;">Posisi Stok Siap Jual</h3>
      <div class="table-wrap" style="margin-bottom: 22px;">
        <table class="table" style="font-size: 12.5px;">
          <thead>
            <tr>
              <th style="padding: 9px 10px;">Produk</th>
              <th style="padding: 9px 8px;">SKU</th>
              <th class="num" style="padding: 9px 8px;">Masuk</th>
              <th class="num" style="padding: 9px 8px;">Dititip</th>
              <th class="num" style="padding: 9px 8px;">Terjual</th>
              <th class="num" style="padding: 9px 8px;">PO Terbuka</th>
              <th class="num" style="padding: 9px 8px;">Siap Jual</th>
              <th class="no-print" style="text-align: right; padding: 9px 10px;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${
              filteredPosisi.length === 0
                ? `<tr><td colspan="8" style="text-align: center; padding: 26px; color: var(--text-muted);">Tidak ada produk yang sesuai filter.</td></tr>`
                : filteredPosisi
                    .map((r) => {
                      const badge = r.siap_jual <= 0 ? 'badge-danger' : r.siap_jual <= 10 ? 'badge-warning' : 'badge-success';
                      const poQty = poMap.get(r.produk_id) || 0;
                      return `
                        <tr>
                          <td style="padding: 10px;">
                            <strong>${escapeHtml(r.nama)}</strong>
                            <div style="font-size: 11px; color: var(--text-muted);">${escapeHtml(r.kategori || '-')} · ${escapeHtml(r.gramasi || '-')}</div>
                          </td>
                          <td style="padding: 10px 8px;">
                            <code style="padding: 2px 6px; border-radius: 5px; background: var(--bg-surface-alt); border: 1px solid var(--border-color); font-size: 11px; font-weight: 600;">${escapeHtml(r.sku)}</code>
                          </td>
                          <td class="num" style="padding: 10px 8px;">${r.stok_masuk}</td>
                          <td class="num" style="padding: 10px 8px;">${r.dititip}</td>
                          <td class="num" style="padding: 10px 8px;">${r.terjual + r.terjual_toko}</td>
                          <td class="num" style="padding: 10px 8px;">${poQty > 0 ? `<span class="badge badge-info">${poQty} pcs</span>` : '-'}</td>
                          <td class="num" style="padding: 10px 8px;"><span class="badge ${badge}">${r.siap_jual} pcs</span></td>
                          <td class="no-print" style="text-align: right; padding: 10px;">
                            <button type="button" class="btn btn-sm" data-quick-mut="${r.produk_id}" style="padding: 5px 10px; font-size: 11.5px;">+ Mutasi</button>
                          </td>
                        </tr>
                      `;
                    })
                    .join('')
            }
          </tbody>
        </table>
      </div>

      <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px;">
        <h3 style="margin: 0; font-size: 14px; font-weight: 700;">Riwayat Mutasi (Append-Only Ledger)</h3>
        <div class="no-print" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <select id="stok-filter-jenis" class="select-compact" style="font-size: 12px;">
            <option value="semua">Semua Jenis Mutasi</option>
            ${JENIS_MUTASI_BAKU.map(
              (j) => `<option value="${j}" ${filterJenis === j ? 'selected' : ''}>${escapeHtml(MUTASI_LABEL[j]?.label || j)}</option>`
            ).join('')}
          </select>
          <input id="stok-date-from" class="select-compact" type="date" value="${escapeHtml(filterDateFrom)}" title="Dari tanggal" style="font-size: 12px;" />
          <input id="stok-date-to" class="select-compact" type="date" value="${escapeHtml(filterDateTo)}" title="Sampai tanggal" style="font-size: 12px;" />
          <button id="btn-stok-reset-filter" type="button" class="btn btn-sm" style="font-size: 11.5px;">Reset Filter</button>
        </div>
      </div>

      <div class="table-wrap">
        <table class="table" style="font-size: 12.5px;">
          <thead>
            <tr>
              <th style="padding: 9px 10px;">Tanggal</th>
              <th style="padding: 9px 8px;">Produk</th>
              <th style="padding: 9px 8px;">Jenis Mutasi</th>
              <th class="num" style="padding: 9px 8px;">Qty</th>
              <th style="padding: 9px 10px;">Catatan</th>
            </tr>
          </thead>
          <tbody>
            ${
              riwayat.length === 0
                ? `<tr><td colspan="5" style="text-align: center; padding: 26px; color: var(--text-muted);">Belum ada riwayat mutasi pada filter ini.</td></tr>`
                : riwayat
                    .map((m) => {
                      const p = getProdukById(m.produk_id);
                      const meta = MUTASI_LABEL[m.jenis_mutasi] || { label: m.jenis_mutasi, badge: 'badge-neutral', sign: '' };
                      return `
                        <tr>
                          <td style="white-space: nowrap; padding: 10px;">${escapeHtml(formatTanggal(m.created_at))}</td>
                          <td style="padding: 10px 8px;">
                            <strong>${escapeHtml(p?.nama || m.produk_id)}</strong>
                            <div style="font-size: 11px; color: var(--text-muted);">${escapeHtml(p?.sku || '')}</div>
                          </td>
                          <td style="padding: 10px 8px;"><span class="badge ${meta.badge}">${escapeHtml(meta.label)}</span></td>
                          <td class="num" style="padding: 10px 8px;"><strong>${meta.sign}${Number(m.qty) || 0}</strong></td>
                          <td style="padding: 10px; color: var(--text-secondary);">${escapeHtml(m.catatan || '-')}</td>
                        </tr>
                      `;
                    })
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector('#stok-search').addEventListener('input', (e) => {
    searchQuery = e.target.value;
    render(container);
  });

  container.querySelector('#stok-filter-kondisi').addEventListener('change', (e) => {
    filterKondisi = e.target.value;
    render(container);
  });

  container.querySelector('#stok-filter-jenis').addEventListener('change', (e) => {
    filterJenis = e.target.value;
    render(container);
  });

  container.querySelector('#stok-date-from').addEventListener('change', (e) => {
    filterDateFrom = e.target.value;
    render(container);
  });

  container.querySelector('#stok-date-to').addEventListener('change', (e) => {
    filterDateTo = e.target.value;
    render(container);
  });

  container.querySelector('#btn-stok-reset-filter').addEventListener('click', () => {
    searchQuery = '';
    filterJenis = 'semua';
    filterKondisi = 'semua';
    filterDateFrom = '';
    filterDateTo = '';
    render(container);
  });

  container.querySelector('#btn-stok-restock').addEventListener('click', () => openRestockModal(posisi, poMap, periodeId));
  container.querySelector('#btn-stok-print').addEventListener('click', () => window.print());
  container.querySelector('#btn-stok-add').addEventListener('click', () => openMutasiModal(() => render(container)));

  container.querySelectorAll('[data-quick-mut]').forEach((btn) => {
    btn.addEventListener('click', () => openMutasiModal(() => render(container), btn.dataset.quickMut));
  });
}
