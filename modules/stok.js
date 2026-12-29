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
 * Modal catat mutasi stok multi-varian sekaligus
 */
function openMutasiModal(onSaved = () => {}) {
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

  function addRow() {
    const row = document.createElement('div');
    row.style.cssText = 'display: grid; grid-template-columns: 1fr 100px 36px; gap: 8px; align-items: center;';
    row.innerHTML = `
      <select class="select mut-produk">
        ${produkList.map((p) => `<option value="${p.id}">${p.sku} — ${p.nama}</option>`).join('')}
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

  addRow();
  formEl.querySelector('#btn-add-row').addEventListener('click', addRow);

  const footerEl = document.createElement('div');
  footerEl.style.cssText = 'display: flex; gap: 8px;';
  footerEl.innerHTML = `
    <button type="button" class="btn" id="btn-mut-cancel">Batal</button>
    <button type="button" class="btn btn-primary" id="btn-mut-save">Simpan Mutasi</button>
  `;

  openModal({
    title: `Catat Mutasi Stok — ${getPeriodeLabel(periodeId)}`,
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
  const posisiFiltered = posisi.filter(
    (r) => !q || r.sku.toLowerCase().includes(q) || r.nama.toLowerCase().includes(q) || (r.kategori || '').toLowerCase().includes(q)
  );

  const riwayatFiltered = db.mutasi_stok
    .filter((m) => m.periode_id === periodeId)
    .filter((m) => filterJenis === 'semua' || m.jenis_mutasi === filterJenis)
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
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Siap Jual</div>
        <div class="kpi-value">${totalSiapJual} <span style="font-size: 13px; font-weight: 600; color: var(--text-muted);">pcs</span></div>
        <div class="kpi-sub">Tersedia di gudang</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Sedang Dititip</div>
        <div class="kpi-value">${totalDititip} <span style="font-size: 13px; font-weight: 600; color: var(--text-muted);">pcs</span></div>
        <div class="kpi-sub">Stok konsinyasi di toko</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Terjual</div>
        <div class="kpi-value">${totalTerjual} <span style="font-size: 13px; font-weight: 600; color: var(--text-muted);">pcs</span></div>
        <div class="kpi-sub">Langsung + konsinyasi</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Stok Menipis (≤ 10)</div>
        <div class="kpi-value" style="color: ${stokMenipis > 0 ? 'var(--warning)' : 'var(--success)'};">${stokMenipis}</div>
        <div class="kpi-sub">Perlu restok segera</div>
      </div>
    </div>

    <div class="card">
      <div class="toolbar no-print">
        <div class="toolbar-group">
          <button type="button" class="btn btn-sm ${activeTab === 'posisi' ? 'btn-primary' : ''}" data-tab="posisi">Posisi Stok</button>
          <button type="button" class="btn btn-sm ${activeTab === 'riwayat' ? 'btn-primary' : ''}" data-tab="riwayat">Riwayat Mutasi (${riwayatFiltered.length})</button>
        </div>

        <div class="toolbar-group">
          <input id="stok-search" class="input" type="search" placeholder="Cari SKU / nama / catatan..." value="${searchQuery}" style="max-width: 220px;" />
          ${
            activeTab === 'riwayat'
              ? `<select id="stok-filter-jenis" class="select-compact">
                  <option value="semua">Semua Mutasi</option>
                  ${JENIS_MUTASI_BAKU.map((j) => `<option value="${j}" ${filterJenis === j ? 'selected' : ''}>${MUTASI_LABEL[j]?.label || j}</option>`).join('')}
                </select>`
              : ''
          }
          <button id="btn-stok-print" class="btn" type="button">Cetak</button>
          <button id="btn-stok-add" class="btn btn-primary" type="button">+ Catat Mutasi</button>
        </div>
      </div>

      ${
        activeTab === 'posisi'
          ? `
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Produk</th>
                <th>SKU</th>
                <th class="num">Masuk</th>
                <th class="num">Titip</th>
                <th class="num">Terjual</th>
                <th class="num">Cacat/Retur</th>
                <th class="num">Dititip</th>
                <th class="num">Siap Jual</th>
              </tr>
            </thead>
            <tbody>
              ${
                posisiFiltered.length === 0
                  ? `<tr><td colspan="8" style="text-align: center; padding: 28px; color: var(--text-muted);">Belum ada data posisi stok.</td></tr>`
                  : posisiFiltered
                      .map((r) => {
                        const badgeClass = r.siap_jual <= 0 ? 'badge-danger' : r.siap_jual <= 10 ? 'badge-warning' : 'badge-success';
                        return `
                          <tr>
                            <td>
                              <div style="font-weight: 600;">${r.nama}</div>
                              <div style="font-size: 11px; color: var(--text-muted);">${r.kategori || '-'} · ${r.gramasi || '-'}</div>
                            </td>
                            <td><code>${r.sku}</code></td>
                            <td class="num">${r.stok_masuk}</td>
                            <td class="num">${r.titip_toko}</td>
                            <td class="num">${r.terjual + r.terjual_toko}</td>
                            <td class="num">${r.cacat + r.retur_supplier}</td>
                            <td class="num">${r.dititip}</td>
                            <td class="num"><span class="badge ${badgeClass}">${r.siap_jual} pcs</span></td>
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
          <table class="table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Jenis Mutasi</th>
                <th>Produk</th>
                <th class="num">Qty</th>
                <th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              ${
                riwayatFiltered.length === 0
                  ? `<tr><td colspan="5" style="text-align: center; padding: 28px; color: var(--text-muted);">Belum ada riwayat mutasi pada filter ini.</td></tr>`
                  : riwayatFiltered
                      .map((m) => {
                        const p = getProdukById(m.produk_id);
                        const meta = MUTASI_LABEL[m.jenis_mutasi] || { label: m.jenis_mutasi, badge: 'badge-neutral' };
                        return `
                          <tr>
                            <td style="white-space: nowrap;">${formatTanggal(m.created_at)}</td>
                            <td><span class="badge ${meta.badge}">${meta.label}</span></td>
                            <td>
                              <div style="font-weight: 600;">${p?.nama || m.produk_id}</div>
                              <div style="font-size: 11px; color: var(--text-muted);">${p?.sku || '-'}</div>
                            </td>
                            <td class="num"><strong>${m.qty}</strong></td>
                            <td>${m.catatan || '-'}</td>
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

  const jenisSelect = container.querySelector('#stok-filter-jenis');
  if (jenisSelect) {
    jenisSelect.addEventListener('change', (e) => {
      filterJenis = e.target.value;
      render(container);
    });
  }

  container.querySelector('#btn-stok-print').addEventListener('click', () => window.print());
  container.querySelector('#btn-stok-add').addEventListener('click', () => openMutasiModal(() => render(container)));
}
