/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   modules/stok.js (Ledger Multi-Varian, Stok Ready, Anti-XSS & Restock WA)
   ========================================================================== */

import {
  db,
  JENIS_MUTASI_BAKU,
  getActivePeriodeId,
  getActivePeriodeConfig,
  getPosisiStok,
  createMutasiBatch,
  escapeHtml,
  formatRupiah,
  formatTanggal,
  openModal,
  closeModal,
  toast
} from '../assets/store.js';

let searchQuery = '';
let filterJenis = 'semua';
let filterKondisi = 'semua'; // 'semua' | 'aman' | 'menipis' | 'habis' | 'kloter'
let filterDateFrom = '';
let filterDateTo = '';
let targetStokAman = 20;
let activeTab = 'semua'; // 'semua' | 'posisi' | 'riwayat'

const MUTASI_LABEL = {
  Stok_Masuk: { label: 'Stok Masuk', badge: 'badge-success', sign: '+' },
  Cacat: { label: 'Cacat / Rusak', badge: 'badge-danger', sign: '−' },
  Titip_Toko: { label: 'Titip Toko', badge: 'badge-info', sign: '−' },
  Retur_Toko: { label: 'Retur Toko', badge: 'badge-success', sign: '+' },
  Terjual_Toko: { label: 'Terjual Toko', badge: 'badge-warning', sign: '−' },
  Terjual: { label: 'Terjual', badge: 'badge-warning', sign: '−' },
  retur_supplier: { label: 'Retur Supplier', badge: 'badge-danger', sign: '−' }
};

function getPeriodeLabel(periodeId) {
  const p = db.periode.find((item) => item.id === periodeId);
  return p ? p.nama : periodeId;
}

function getProdukById(id) {
  return db.produk.find((p) => p.id === id);
}

function openRestockModal(posisi, periodeId) {
  const cfg = getActivePeriodeConfig(periodeId);
  const bodyEl = document.createElement('div');
  bodyEl.innerHTML = `
    <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 14px; flex-wrap: wrap;">
      <div style="flex: 1; min-width: 180px;">
        <label class="form-label" for="rst-target">Target Stok Aman per SKU (pcs)</label>
        <input id="rst-target" class="input" type="number" min="0" value="${targetStokAman}" />
      </div>
      <div style="flex: 1.4; min-width: 240px; font-size: 12px; color: var(--text-muted); padding-top: 18px;">
        Rumus: <strong>Target &minus; Stok Ready</strong> <span style="opacity:0.85;">(Ready = Gudang &minus; PO Terbuka)</span><br/>
        SOP Tutup Gudang: <strong>${escapeHtml(cfg.target_tutup || 'H-10')} (Pay-As-Sold)</strong>
      </div>
    </div>

    <div id="rst-summary" style="display: flex; justify-content: space-between; gap: 10px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--bg-surface-alt); border: 1px solid var(--border-color); margin-bottom: 12px; font-size: 12.5px;"></div>

    <div class="table-wrap" style="max-height: 240px; overflow-y: auto; margin-bottom: 12px;">
      <table class="table" style="font-size: 12.5px;">
        <thead>
          <tr>
            <th>Produk</th>
            <th class="num">Ready</th>
            <th class="num">PO</th>
            <th class="num">Saran</th>
            <th class="num">Est. HPP</th>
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
    let totalQty = 0;
    let totalHpp = 0;

    const rowsHtml = posisi
      .filter((r) => r.aktif !== false)
      .map((r) => {
        const saran = Math.max(0, target - r.stok_ready);
        const estHpp = saran * (Number(r.hpp) || 0);
        if (saran > 0) {
          perluPesan.push({ ...r, saran, estHpp });
          totalQty += saran;
          totalHpp += estHpp;
        }
        const badgeStatus = r.stok_ready < 0
          ? `<span class="badge badge-danger">menunggu_kloter</span>`
          : saran > 0
            ? `<span class="badge badge-warning">+${saran}</span>`
            : `<span class="badge badge-success">Aman</span>`;
        return `
          <tr>
            <td><strong>${escapeHtml(r.nama)}</strong><div style="font-size:11px;color:var(--text-muted);">${escapeHtml(r.sku)}</div></td>
            <td class="num">${r.stok_ready}</td>
            <td class="num">${r.stok_terpesan}</td>
            <td class="num">${badgeStatus}</td>
            <td class="num">${saran > 0 ? formatRupiah(estHpp) : '-'}</td>
          </tr>
        `;
      })
      .join('');

    bodyEl.querySelector('#rst-tbody').innerHTML =
      rowsHtml || `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">Belum ada produk aktif.</td></tr>`;

    bodyEl.querySelector('#rst-summary').innerHTML = `
      <span>Total Saran Restock: <strong>${totalQty} pcs</strong></span>
      <span>Estimasi Modal HPP: <strong>${formatRupiah(totalHpp)}</strong></span>
    `;

    const lines = [
      `*ORDER RESTOCK SUPPLIER — ${getPeriodeLabel(periodeId).toUpperCase()}*`,
      `Mohon bantuannya menyiapkan stok (skema ${cfg.target_tutup || 'H-10'} Pay-As-Sold):`,
      `--------------------------------`
    ];
    if (perluPesan.length === 0) {
      lines.push(`Semua stok saat ini masih aman di atas target (${target} pcs).`);
    } else {
      perluPesan.forEach((it, idx) => {
        lines.push(`${idx + 1}. *${it.nama}* (${it.sku}) — *${it.saran} pcs* (Est. HPP ${formatRupiah(it.estHpp)})`);
      });
      lines.push(`--------------------------------`);
      lines.push(`Total: *${totalQty} pcs* | Estimasi HPP: *${formatRupiah(totalHpp)}*`);
    }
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
        <input id="mut-catatan" class="input" type="text" placeholder="Contoh: Barang masuk batch 2 / retur H-10" />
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

  const totalSiapJual = posisi.reduce((a, r) => a + r.siap_jual, 0);
  const totalTerpesan = posisi.reduce((a, r) => a + r.stok_terpesan, 0);
  const totalReady = posisi.reduce((a, r) => a + r.stok_ready, 0);
  const totalDititip = posisi.reduce((a, r) => a + r.dititip, 0);
  const totalKloter = posisi.filter((r) => r.aktif !== false && r.stok_ready < 0).length;

  const q = searchQuery.toLowerCase();
  const filteredPosisi = posisi.filter((r) => {
    const matchQ =
      !q ||
      r.sku.toLowerCase().includes(q) ||
      r.nama.toLowerCase().includes(q) ||
      (r.kategori || '').toLowerCase().includes(q);
    const matchKondisi =
      filterKondisi === 'semua' ||
      (filterKondisi === 'kloter' && r.stok_ready < 0) ||
      (filterKondisi === 'habis' && r.stok_ready <= 0) ||
      (filterKondisi === 'menipis' && r.stok_ready > 0 && r.stok_ready <= 10) ||
      (filterKondisi === 'aman' && r.stok_ready > 10);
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
    <div class="kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(195px, 1fr));">
      <div class="kpi-card" style="display: flex; align-items: center; gap: 12px; padding: 14px 16px;">
        <div style="width: 42px; height: 42px; border-radius: 12px; background: var(--success-soft); color: var(--success); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
        </div>
        <div>
          <div class="kpi-label">Stok Ready</div>
          <div class="kpi-value">${totalReady} pcs</div>
          <div class="kpi-sub">Gudang (${totalSiapJual}) &minus; PO (${totalTerpesan})</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 12px; padding: 14px 16px;">
        <div style="width: 42px; height: 42px; border-radius: 12px; background: var(--accent-soft); color: var(--accent); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/></svg>
        </div>
        <div>
          <div class="kpi-label">PO Terbuka</div>
          <div class="kpi-value">${totalTerpesan} pcs</div>
          <div class="kpi-sub">Komitmen pesanan aktif</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 12px; padding: 14px 16px;">
        <div style="width: 42px; height: 42px; border-radius: 12px; background: var(--info-soft); color: var(--info); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
        </div>
        <div>
          <div class="kpi-label">Dititip di Toko</div>
          <div class="kpi-value">${totalDititip} pcs</div>
          <div class="kpi-sub">Pantau sweep H-15</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 12px; padding: 14px 16px;">
        <div style="width: 42px; height: 42px; border-radius: 12px; background: var(--warning-soft); color: var(--warning); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>
        </div>
        <div>
          <div class="kpi-label">Menunggu Kloter</div>
          <div class="kpi-value">${totalKloter} SKU</div>
          <div class="kpi-sub">Stok Ready &lt; 0</div>
        </div>
      </div>
    </div>

    <!-- SWITCHER TAMPILAN MODERN (SEMUA / POSISI STOK / RIWAYAT MUTASI) -->
    <div class="no-print" style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin: 18px 0 14px;">
      <div style="display: inline-flex; padding: 4px; border-radius: 12px; background: var(--bg-surface-alt); border: 1px solid var(--border-color); gap: 4px;">
        <button type="button" class="btn btn-sm ${activeTab === 'semua' ? 'btn-primary' : ''}" data-stok-tab="semua" style="border: none; box-shadow: none;">
          Semua Tampilan
        </button>
        <button type="button" class="btn btn-sm ${activeTab === 'posisi' ? 'btn-primary' : ''}" data-stok-tab="posisi" style="border: none; box-shadow: none;">
          Posisi Stok <span class="badge badge-neutral" style="margin-left: 4px; font-size: 10.5px;">${filteredPosisi.length}</span>
        </button>
        <button type="button" class="btn btn-sm ${activeTab === 'riwayat' ? 'btn-primary' : ''}" data-stok-tab="riwayat" style="border: none; box-shadow: none;">
          Riwayat Mutasi <span class="badge badge-neutral" style="margin-left: 4px; font-size: 10.5px;">${riwayat.length}</span>
        </button>
      </div>
      <div class="toolbar-group">
        <button id="btn-stok-restock" class="btn btn-sm" type="button">Hitung Restock</button>
        <button id="btn-stok-print" class="btn btn-sm" type="button">Cetak Stok</button>
        <button id="btn-stok-add" class="btn btn-primary btn-sm" type="button">+ Catat Mutasi</button>
      </div>
    </div>

    <div style="display: flex; flex-direction: column; gap: 22px;">
      <!-- KARTU 1: POSISI STOK GUDANG & READY -->
      <section class="card" style="padding: 20px; border-radius: 16px; border: 1px solid var(--border-color); box-shadow: var(--shadow-sm); display: ${activeTab === 'riwayat' ? 'none' : 'block'};">
        <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 14px;">
          <div>
            <h3 class="card-title" style="font-size: 15.5px; margin: 0;">Posisi Stok Gudang &amp; Ready</h3>
            <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px;">
              Periode aktif: <strong>${escapeHtml(getPeriodeLabel(periodeId))}</strong> &middot; Menampilkan <strong>${filteredPosisi.length}</strong> SKU
            </div>
          </div>
          <div class="no-print" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <input id="stok-search" class="input" type="search" placeholder="Cari SKU, produk, atau catatan..." value="${escapeHtml(searchQuery)}" style="font-size: 12.5px; padding: 6px 12px; min-width: 220px;" />
            <select id="stok-filter-kondisi" class="select-compact" style="font-size: 12px;">
              <option value="semua" ${filterKondisi === 'semua' ? 'selected' : ''}>Semua Kondisi</option>
              <option value="kloter" ${filterKondisi === 'kloter' ? 'selected' : ''}>Menunggu Kloter (Ready &lt; 0)</option>
              <option value="aman" ${filterKondisi === 'aman' ? 'selected' : ''}>Stok Ready Aman (&gt;10)</option>
              <option value="menipis" ${filterKondisi === 'menipis' ? 'selected' : ''}>Menipis (1–10)</option>
              <option value="habis" ${filterKondisi === 'habis' ? 'selected' : ''}>Habis (&le;0)</option>
            </select>
          </div>
        </div>

        <div class="table-wrap" style="max-height: ${activeTab === 'posisi' ? '560px' : '400px'}; overflow-y: auto; border: 1px solid var(--border-color); border-radius: 12px;">
          <table class="table" style="font-size: 12.5px; margin: 0;">
            <thead style="position: sticky; top: 0; background: var(--bg-surface-solid); z-index: 2;">
              <tr>
                <th>Produk</th>
                <th>SKU</th>
                <th class="num">Gudang</th>
                <th class="num">Dititip</th>
                <th class="num">PO Terbuka</th>
                <th class="num">Stok Ready</th>
                <th>Status</th>
                <th class="no-print" style="text-align: right;">Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${
                filteredPosisi.length === 0
                  ? `<tr><td colspan="8" style="text-align: center; padding: 28px; color: var(--text-muted);">Tidak ada produk yang sesuai filter.</td></tr>`
                  : filteredPosisi
                      .map((r) => {
                        const isKloter = r.stok_ready < 0;
                        const badge = isKloter ? 'badge-danger' : r.stok_ready <= 10 ? 'badge-warning' : 'badge-success';
                        const statusLabel = isKloter ? 'menunggu_kloter' : r.stok_ready <= 10 ? 'Menipis' : 'Ready';
                        return `
                          <tr>
                            <td>
                              <strong>${escapeHtml(r.nama)}</strong>
                              <div style="font-size: 11px; color: var(--text-muted);">${escapeHtml(r.kategori || '-')} &middot; ${escapeHtml(r.gramasi || '-')}</div>
                            </td>
                            <td><code style="font-size: 11.5px; color: var(--text-secondary);">${escapeHtml(r.sku)}</code></td>
                            <td class="num">${r.siap_jual}</td>
                            <td class="num">${r.dititip}</td>
                            <td class="num">${r.stok_terpesan > 0 ? `<span class="badge badge-info">${r.stok_terpesan}</span>` : '-'}</td>
                            <td class="num"><strong>${r.stok_ready} pcs</strong></td>
                            <td><span class="badge ${badge}">${statusLabel}</span></td>
                            <td class="no-print" style="text-align: right;">
                              <button type="button" class="btn btn-sm" data-quick-mut="${r.produk_id}">+ Mutasi</button>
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

      <!-- KARTU 2: RIWAYAT MUTASI (APPEND-ONLY LEDGER) -->
      <section class="card" style="padding: 20px; border-radius: 16px; border: 1px solid var(--border-color); box-shadow: var(--shadow-sm); display: ${activeTab === 'posisi' ? 'none' : 'block'};">
        <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 14px;">
          <div>
            <h3 class="card-title" style="font-size: 15.5px; margin: 0;">Riwayat Mutasi <span style="font-weight: 500; color: var(--text-muted); font-size: 13px;">(Append-Only Ledger)</span></h3>
            <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px;">
              Menampilkan <strong>${riwayat.length}</strong> catatan pergerakan stok pada periode ini
            </div>
          </div>
          <span class="badge badge-info">Log Permanen</span>
        </div>

        <div class="no-print" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px; border-radius: 12px; background: var(--bg-surface-alt); border: 1px solid var(--border-color); margin-bottom: 14px;">
          <select id="stok-filter-jenis" class="select-compact" style="font-size: 12px;">
            <option value="semua">Semua Jenis Mutasi</option>
            ${JENIS_MUTASI_BAKU.map(
              (j) => `<option value="${j}" ${filterJenis === j ? 'selected' : ''}>${escapeHtml(MUTASI_LABEL[j]?.label || j)}</option>`
            ).join('')}
          </select>
          <input id="stok-date-from" class="select-compact" type="date" value="${escapeHtml(filterDateFrom)}" style="font-size: 12px;" title="Dari tanggal" />
          <span style="font-size: 12px; color: var(--text-muted);">s.d.</span>
          <input id="stok-date-to" class="select-compact" type="date" value="${escapeHtml(filterDateTo)}" style="font-size: 12px;" title="Sampai tanggal" />
          <button id="btn-stok-reset-filter" type="button" class="btn btn-sm" style="margin-left: auto;">Reset Filter</button>
        </div>

        <div class="table-wrap" style="max-height: ${activeTab === 'riwayat' ? '560px' : '420px'}; overflow-y: auto; border: 1px solid var(--border-color); border-radius: 12px;">
          <table class="table" style="font-size: 12.5px; margin: 0;">
            <thead style="position: sticky; top: 0; background: var(--bg-surface-solid); z-index: 2;">
              <tr>
                <th>Tanggal</th>
                <th>Produk</th>
                <th>Jenis Mutasi</th>
                <th class="num">Qty</th>
                <th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              ${
                riwayat.length === 0
                  ? `<tr><td colspan="5" style="text-align: center; padding: 28px; color: var(--text-muted);">Belum ada riwayat mutasi pada filter ini.</td></tr>`
                  : riwayat
                      .map((m) => {
                        const p = getProdukById(m.produk_id);
                        const meta = MUTASI_LABEL[m.jenis_mutasi] || { label: m.jenis_mutasi, badge: 'badge-neutral', sign: '' };
                        return `
                          <tr>
                            <td style="white-space: nowrap; color: var(--text-secondary);">${escapeHtml(formatTanggal(m.created_at))}</td>
                            <td>
                              <strong>${escapeHtml(p?.nama || m.produk_id)}</strong>
                              <div style="font-size: 11px; color: var(--text-muted);">${escapeHtml(p?.sku || '')}</div>
                            </td>
                            <td><span class="badge ${meta.badge}">${escapeHtml(meta.label)}</span></td>
                            <td class="num"><strong>${meta.sign}${Number(m.qty) || 0}</strong></td>
                            <td style="color: var(--text-secondary);">${escapeHtml(m.catatan || '-')}</td>
                          </tr>
                        `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;

  container.querySelectorAll('[data-stok-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.stokTab;
      render(container);
    });
  });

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

  container.querySelector('#btn-stok-restock').addEventListener('click', () => openRestockModal(posisi, periodeId));
  container.querySelector('#btn-stok-print').addEventListener('click', () => window.print());
  container.querySelector('#btn-stok-add').addEventListener('click', () => openMutasiModal(() => render(container)));

  container.querySelectorAll('[data-quick-mut]').forEach((btn) => {
    btn.addEventListener('click', () => openMutasiModal(() => render(container), btn.dataset.quickMut));
  });
}
