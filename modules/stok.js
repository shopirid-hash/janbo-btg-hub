/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   modules/stok.js (Ledger Mutasi Append-Only Multi-Varian & Posisi Stok)
   ========================================================================== */

import {
  db,
  JENIS_MUTASI_BAKU,
  getActivePeriodeId,
  getProduk,
  getPosisiStok,
  createMutasiBatch,
  formatTanggal,
  openModal,
  closeModal,
  toast
} from '../assets/store.js';

let activeTab = 'posisi'; // 'posisi' | 'riwayat'
let searchQuery = '';
let filterJenis = 'semua';
let filterKondisi = 'semua'; // 'semua' | 'aman' | 'menipis' | 'habis'
let filterDateFrom = '';
let filterDateTo = '';

const MUTASI_LABEL = {
  Stok_Masuk: { label: 'Stok Masuk', badge: 'badge-success' },
  Cacat: { label: 'Cacat / Rusak', badge: 'badge-danger' },
  Titip_Toko: { label: 'Titip Toko', badge: 'badge-info' },
  Retur_Toko: { label: 'Retur Toko', badge: 'badge-warning' },
  Terjual_Toko: { label: 'Terjual Toko', badge: 'badge-success' },
  Terjual: { label: 'Terjual Langsung', badge: 'badge-success' },
  retur_supplier: { label: 'Retur Supplier', badge: 'badge-danger' }
};

function getProdukById(id) {
  return db.produk.find((p) => p.id === id);
}

function getPeriodeLabel(periodeId) {
  const p = db.periode.find((item) => item.id === periodeId);
  return p ? p.nama : periodeId;
}

/**
 * Sanitasi teks user untuk mencegah XSS pada template HTML (Audit Batch 4)
 */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Modal catat mutasi stok multi-varian sekaligus
 * @param {Function} onSaved
 * @param {string|null} defaultProdukId - Opsional jika dibuka dari tombol cepat baris tabel
 */
function openMutasiModal(onSaved = () => {}, defaultProdukId = null) {
  const periodeId = getActivePeriodeId();
  const produkList = getProduk(true);

  if (produkList.length === 0) {
    toast('Belum ada produk aktif. Tambahkan produk di menu Katalog terlebih dahulu.', 'warning');
    return;
  }

  const formEl = document.createElement('div');
  formEl.innerHTML = `
    <div class="form-grid">
      <div class="form-group">
        <label class="form-label" for="mut-jenis">Jenis Mutasi Baku *</label>
        <select id="mut-jenis" class="select">
          ${JENIS_MUTASI_BAKU.map((j) => `<option value="${j}">${MUTASI_LABEL[j]?.label || j} (${j})</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label" for="mut-catatan">Catatan Umum</label>
        <input id="mut-catatan" class="input" type="text" placeholder="Contoh: Barang masuk batch 2 / koreksi opname" />
      </div>
    </div>

    <div style="margin: 8px 0 10px; display: flex; align-items: center; justify-content: space-between;">
      <strong style="font-size: 13px;">Daftar Produk (Multi-Varian)</strong>
      <button id="btn-add-row" type="button" class="btn btn-sm">+ Tambah Baris</button>
    </div>

    <div id="mut-rows" style="display: flex; flex-direction: column; gap: 8px;"></div>
  `;

  const rowsContainer = formEl.querySelector('#mut-rows');

  function addRow(selectedId = null) {
    const row = document.createElement('div');
    row.style.cssText = 'display: grid; grid-template-columns: 1fr 100px 36px; gap: 8px; align-items: center;';
    row.innerHTML = `
      <select class="select mut-produk">
        ${produkList
          .map(
            (p) =>
              `<option value="${p.id}" ${selectedId === p.id ? 'selected' : ''}>${escapeHtml(p.sku)} — ${escapeHtml(p.nama)}</option>`
          )
          .join('')}
      </select>
      <input class="input mut-qty" type="number" min="1" value="1" placeholder="Qty" />
      <button type="button" class="icon-btn btn-remove-row" title="Hapus baris" aria-label="Hapus baris">&times;</button>
    `;
    row.querySelector('.btn-remove-row').addEventListener('click', () => {
      if (rowsContainer.children.length > 1) row.remove();
      else toast('Minimal harus ada 1 baris produk.', 'info');
    });
    rowsContainer.appendChild(row);
  }

  addRow(defaultProdukId);
  formEl.querySelector('#btn-add-row').addEventListener('click', () => addRow());

  const footerEl = document.createElement('div');
  footerEl.style.cssText = 'display: flex; gap: 8px;';
  footerEl.innerHTML = `
    <button type="button" class="btn" id="btn-mut-cancel">Batal</button>
    <button type="button" class="btn btn-primary" id="btn-mut-save">Simpan Mutasi</button>
  `;

  openModal({
    title: `Catat Mutasi Stok — ${escapeHtml(getPeriodeLabel(periodeId))}`,
    body: formEl,
    footer: footerEl
  });

  footerEl.querySelector('#btn-mut-cancel').addEventListener('click', closeModal);
  footerEl.querySelector('#btn-mut-save').addEventListener('click', () => {
    const jenis_mutasi = formEl.querySelector('#mut-jenis').value;
    const catatan = formEl.querySelector('#mut-catatan').value.trim();

    const items = [];
    rowsContainer.querySelectorAll(':scope > div').forEach((rowEl) => {
      const produk_id = rowEl.querySelector('.mut-produk').value;
      const qty = Number(rowEl.querySelector('.mut-qty').value) || 0;
      if (produk_id && qty > 0) {
        items.push({ produk_id, jenis_mutasi, qty, catatan });
      }
    });

    if (items.length === 0) {
      toast('Masukkan minimal 1 produk dengan qty lebih dari 0.', 'warning');
      return;
    }

    createMutasiBatch(items, periodeId);
    closeModal();
    toast(`${items.length} baris mutasi (${jenis_mutasi}) berhasil dicatat.`, 'success');
    onSaved();
  });
}

export async function render(container) {
  const periodeId = getActivePeriodeId();
  const posisi = getPosisiStok(periodeId);

  const totalSiapJual = posisi.reduce((a, r) => a + r.siap_jual, 0);
  const totalDititip = posisi.reduce((a, r) => a + r.dititip, 0);
  const totalTerjual = posisi.reduce((a, r) => a + r.terjual + r.terjual_toko, 0);
  const stokMenipis = posisi.filter((r) => r.aktif !== false && r.siap_jual <= 10).length;

  const q = searchQuery.toLowerCase();
  const posisiFiltered = posisi
    .filter((r) => !q || r.sku.toLowerCase().includes(q) || r.nama.toLowerCase().includes(q) || (r.kategori || '').toLowerCase().includes(q))
    .filter((r) => {
      if (filterKondisi === 'aman') return r.siap_jual > 10;
      if (filterKondisi === 'menipis') return r.siap_jual > 0 && r.siap_jual <= 10;
      if (filterKondisi === 'habis') return r.siap_jual <= 0;
      return true;
    });

  const riwayatFiltered = db.mutasi_stok
    .filter((m) => m.periode_id === periodeId)
    .filter((m) => filterJenis === 'semua' || m.jenis_mutasi === filterJenis)
    .filter((m) => {
      if (!filterDateFrom && !filterDateTo) return true;
      const d = (m.created_at || '').slice(0, 10);
      if (filterDateFrom && d < filterDateFrom) return false;
      if (filterDateTo && d > filterDateTo) return false;
      return true;
    })
    .filter((m) => {
      if (!q) return true;
      const p = getProdukById(m.produk_id);
      return (
        (p?.sku || '').toLowerCase().includes(q) ||
        (p?.nama || '').toLowerCase().includes(q) ||
        (m.catatan || '').toLowerCase().includes(q)
      );
    });

  container.innerHTML = `
    <div class="kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));">
      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, var(--accent-soft), rgba(245,158,11,0.28)); color: var(--accent); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.5);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>
        </div>
        <div>
          <div class="kpi-label" style="font-size: 11px;">Siap Jual</div>
          <div class="kpi-value" style="font-size: 20px; margin-top: 2px;">${totalSiapJual} <span style="font-size: 12px; font-weight: 600; color: var(--text-muted);">pcs</span></div>
          <div class="kpi-sub" style="font-size: 11px; margin-top: 1px;">Tersedia di gudang</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, var(--info-soft), rgba(56,189,248,0.28)); color: var(--info); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.5);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
        </div>
        <div>
          <div class="kpi-label" style="font-size: 11px;">Sedang Dititip</div>
          <div class="kpi-value" style="font-size: 20px; margin-top: 2px;">${totalDititip} <span style="font-size: 12px; font-weight: 600; color: var(--text-muted);">pcs</span></div>
          <div class="kpi-sub" style="font-size: 11px; margin-top: 1px;">Stok konsinyasi di toko</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, var(--success-soft), rgba(16,185,129,0.28)); color: var(--success); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.5);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><polyline points="20 6 9 17 4 12"/></svg>
        </div>
        <div>
          <div class="kpi-label" style="font-size: 11px;">Total Terjual</div>
          <div class="kpi-value" style="font-size: 20px; margin-top: 2px;">${totalTerjual} <span style="font-size: 12px; font-weight: 600; color: var(--text-muted);">pcs</span></div>
          <div class="kpi-sub" style="font-size: 11px; margin-top: 1px;">Langsung + konsinyasi</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, ${stokMenipis > 0 ? 'var(--warning-soft), rgba(245,158,11,0.28)' : 'var(--success-soft), rgba(16,185,129,0.28)'}); color: ${stokMenipis > 0 ? 'var(--warning)' : 'var(--success)'}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.5);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
        </div>
        <div>
          <div class="kpi-label" style="font-size: 11px;">Stok Menipis (≤ 10)</div>
          <div class="kpi-value" style="font-size: 20px; margin-top: 2px; color: ${stokMenipis > 0 ? 'var(--warning)' : 'var(--success)'};">${stokMenipis}</div>
          <div class="kpi-sub" style="font-size: 11px; margin-top: 1px;">${stokMenipis > 0 ? 'Perlu restok segera' : 'Semua stok aman'}</div>
        </div>
      </div>
    </div>

    <div class="card" style="padding: 16px;">
      <div class="toolbar no-print" style="flex-direction: column; align-items: stretch; gap: 12px; padding-bottom: 14px; border-bottom: 1px solid var(--border-color); margin-bottom: 14px;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
          <div style="position: relative; flex: 1; min-width: 240px; max-width: 380px;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="position: absolute; left: 10px; top: 50%; transform: translateY(-50%); width: 15px; height: 15px; color: var(--text-muted); pointer-events: none;"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input id="stok-search" class="input" type="search" placeholder="Cari SKU, nama produk, atau catatan..." value="${escapeHtml(searchQuery)}" style="padding-left: 34px; font-size: 13px;" />
          </div>
          <div class="toolbar-group">
            <button id="btn-stok-print" class="btn btn-sm" type="button" style="font-size: 12px; gap: 6px; padding: 7px 12px;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 14px; height: 14px;"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
              Cetak Laporan
            </button>
            <button id="btn-stok-add" class="btn btn-primary btn-sm" type="button" style="font-size: 12px; gap: 6px; padding: 7px 14px;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="width: 14px; height: 14px;"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              Catat Mutasi
            </button>
          </div>
        </div>

        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <div style="display: inline-flex; border: 1px solid var(--border-strong); border-radius: var(--radius-md); overflow: hidden; background: var(--bg-surface-alt);">
            <button type="button" class="btn btn-sm ${activeTab === 'posisi' ? 'btn-primary' : ''}" data-tab="posisi" style="border: none; border-radius: 0; font-size: 12px;">Posisi Stok</button>
            <button type="button" class="btn btn-sm ${activeTab === 'riwayat' ? 'btn-primary' : ''}" data-tab="riwayat" style="border: none; border-radius: 0; font-size: 12px;">Riwayat Mutasi (${riwayatFiltered.length})</button>
          </div>

          ${
            activeTab === 'posisi'
              ? `<select id="stok-filter-kondisi" class="select-compact" style="font-size: 12px;">
                  <option value="semua" ${filterKondisi === 'semua' ? 'selected' : ''}>Kondisi: Semua</option>
                  <option value="aman" ${filterKondisi === 'aman' ? 'selected' : ''}>Aman (&gt; 10)</option>
                  <option value="menipis" ${filterKondisi === 'menipis' ? 'selected' : ''}>Menipis (1–10)</option>
                  <option value="habis" ${filterKondisi === 'habis' ? 'selected' : ''}>Habis (0)</option>
                </select>`
              : `<select id="stok-filter-jenis" class="select-compact" style="font-size: 12px;">
                  <option value="semua">Semua Mutasi</option>
                  ${JENIS_MUTASI_BAKU.map((j) => `<option value="${j}" ${filterJenis === j ? 'selected' : ''}>${MUTASI_LABEL[j]?.label || j}</option>`).join('')}
                </select>
                <input id="stok-date-from" class="select-compact" type="date" value="${filterDateFrom}" title="Dari tanggal" style="font-size: 12px;" />
                <input id="stok-date-to" class="select-compact" type="date" value="${filterDateTo}" title="Sampai tanggal" style="font-size: 12px;" />
                <button id="btn-stok-reset" class="btn btn-sm" type="button" style="font-size: 12px;">Reset</button>`
          }

          <span style="margin-left: auto; font-size: 12px; color: var(--text-muted);">
            Menampilkan <strong>${activeTab === 'posisi' ? posisiFiltered.length : riwayatFiltered.length}</strong> baris
          </span>
        </div>
      </div>

      ${
        activeTab === 'posisi'
          ? `
        <div class="table-wrap">
          <table class="table" style="font-size: 12.5px;">
            <thead>
              <tr>
                <th style="font-size: 11.5px;">Produk</th>
                <th style="white-space: nowrap; font-size: 11.5px;">SKU</th>
                <th class="num" style="font-size: 11.5px;">Masuk</th>
                <th class="num" style="font-size: 11.5px;">Titip</th>
                <th class="num" style="font-size: 11.5px;">Terjual</th>
                <th class="num" style="font-size: 11.5px;">Cacat/Retur</th>
                <th class="num" style="font-size: 11.5px;">Dititip</th>
                <th class="num" style="font-size: 11.5px;">Siap Jual</th>
                <th class="no-print" style="text-align: right; white-space: nowrap; font-size: 11.5px;">Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${
                posisiFiltered.length === 0
                  ? `<tr><td colspan="9" style="text-align: center; padding: 32px; color: var(--text-muted);">Belum ada data posisi stok yang sesuai filter.</td></tr>`
                  : posisiFiltered
                      .map((r) => {
                        const badgeClass = r.siap_jual <= 0 ? 'badge-danger' : r.siap_jual <= 10 ? 'badge-warning' : 'badge-success';
                        return `
                          <tr>
                            <td style="white-space: nowrap;">
                              <div style="font-weight: 600; font-size: 13px; color: var(--text-primary);">${escapeHtml(r.nama)}</div>
                              <div style="font-size: 11px; color: var(--text-muted);">${escapeHtml(r.kategori || '-')} · ${escapeHtml(r.gramasi || '-')}</div>
                            </td>
                            <td style="white-space: nowrap;">
                              <code style="padding: 2px 6px; border-radius: 5px; background: var(--bg-surface-alt); border: 1px solid var(--border-color); font-size: 11px; font-weight: 600;">${escapeHtml(r.sku)}</code>
                            </td>
                            <td class="num">${r.stok_masuk}</td>
                            <td class="num">${r.titip_toko}</td>
                            <td class="num">${r.terjual + r.terjual_toko}</td>
                            <td class="num">${r.cacat + r.retur_toko + r.retur_supplier}</td>
                            <td class="num"><strong>${r.dititip}</strong></td>
                            <td class="num"><span class="badge ${badgeClass}" style="font-size: 11px;">${r.siap_jual} pcs</span></td>
                            <td class="no-print" style="text-align: right; white-space: nowrap;">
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
      `
          : `
        <div class="table-wrap">
          <table class="table" style="font-size: 12.5px;">
            <thead>
              <tr>
                <th style="white-space: nowrap; font-size: 11.5px;">Tanggal</th>
                <th style="white-space: nowrap; font-size: 11.5px;">Jenis Mutasi</th>
                <th style="font-size: 11.5px;">Produk</th>
                <th class="num" style="font-size: 11.5px;">Qty</th>
                <th style="font-size: 11.5px;">Catatan</th>
              </tr>
            </thead>
            <tbody>
              ${
                riwayatFiltered.length === 0
                  ? `<tr><td colspan="5" style="text-align: center; padding: 32px; color: var(--text-muted);">Belum ada riwayat mutasi pada filter ini.</td></tr>`
                  : riwayatFiltered
                      .map((m) => {
                        const p = getProdukById(m.produk_id);
                        const meta = MUTASI_LABEL[m.jenis_mutasi] || { label: m.jenis_mutasi, badge: 'badge-neutral' };
                        return `
                          <tr>
                            <td style="white-space: nowrap; color: var(--text-secondary);">${formatTanggal(m.created_at)}</td>
                            <td style="white-space: nowrap;"><span class="badge ${meta.badge}" style="font-size: 11px;">${meta.label}</span></td>
                            <td style="white-space: nowrap;">
                              <div style="font-weight: 600; font-size: 13px;">${p?.nama || m.produk_id}</div>
                              <div style="font-size: 11px; color: var(--text-muted);">${p?.sku || '-'}</div>
                            </td>
                            <td class="num"><strong>${m.qty}</strong></td>
                            <td style="color: var(--text-secondary);">${m.catatan || '-'}</td>
                          </tr>
                        `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  `;

  container.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      render(container);
    });
  });

  container.querySelector('#stok-search').addEventListener('input', (e) => {
    searchQuery = e.target.value;
    render(container);
  });

  const kondisiSelect = container.querySelector('#stok-filter-kondisi');
  if (kondisiSelect) {
    kondisiSelect.addEventListener('change', (e) => {
      filterKondisi = e.target.value;
      render(container);
    });
  }

  const jenisSelect = container.querySelector('#stok-filter-jenis');
  if (jenisSelect) {
    jenisSelect.addEventListener('change', (e) => {
      filterJenis = e.target.value;
      render(container);
    });
  }

  const dateFromEl = container.querySelector('#stok-date-from');
  if (dateFromEl) {
    dateFromEl.addEventListener('change', (e) => {
      filterDateFrom = e.target.value;
      render(container);
    });
  }

  const dateToEl = container.querySelector('#stok-date-to');
  if (dateToEl) {
    dateToEl.addEventListener('change', (e) => {
      filterDateTo = e.target.value;
      render(container);
    });
  }

  const resetBtn = container.querySelector('#btn-stok-reset');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      searchQuery = '';
      filterJenis = 'semua';
      filterKondisi = 'semua';
      filterDateFrom = '';
      filterDateTo = '';
      render(container);
    });
  }

  container.querySelectorAll('[data-quick-mut]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openMutasiModal(() => render(container), btn.dataset.quickMut);
    });
  });

  container.querySelector('#btn-stok-print').addEventListener('click', () => window.print());
  container.querySelector('#btn-stok-add').addEventListener('click', () => openMutasiModal(() => render(container)));
}
