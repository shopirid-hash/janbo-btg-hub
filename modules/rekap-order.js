/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   modules/rekap-order.js (Rekap Order Reseller/Walk-in, Parser WA & Proses Nota)
   ========================================================================== */

import {
  db,
  saveDB,
  uid,
  getActivePeriodeId,
  getPosisiStok,
  getHargaPeriode,
  addOrderItems,
  konversiRekapKeNota,
  escapeHtml,
  formatRupiah,
  formatTanggal,
  openModal,
  closeModal,
  toast
} from '../assets/store.js';

let activeTab = 'antrian'; // 'antrian' | 'konversi' | 'nota'
let filterStatus = 'terbuka'; // 'terbuka' | 'dinota' | 'semua'
let filterZona = 'semua'; // 'semua' | 'dalam_kota' | 'luar_kota'
let searchQuery = '';
let selectedRekapIdForKonversi = null;

function getResellerById(id) {
  return db.reseller.find((r) => r.id === id);
}

function getProdukById(id) {
  return db.produk.find((p) => p.id === id);
}

function getPeriodeLabel(periodeId) {
  const p = db.periode.find((item) => item.id === periodeId);
  return p ? p.nama : periodeId;
}

/**
 * Parser cepat teks WhatsApp -> baris { produk_id, qty }
 * Contoh input: "hardtop super : 5pcs pkt 6 : 7 kastengel 4"
 */
function parseQuickOrderWA(rawText) {
  const text = (rawText || '').trim();
  if (!text) return { parsed: [], unmatched: 0 };
  const produkAktif = db.produk.filter((p) => p.aktif !== false);
  const parsed = [];
  let unmatched = 0;

  // Pecah berdasarkan baris baru, koma, atau titik koma terlebih dahulu
  const segments = text.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
  for (const seg of segments) {
    const match = seg.match(/^(.*?)[:=\-\s]+(\d+)\s*(?:pcs|toples|box|dus|btl)?$/i);
    if (!match) {
      unmatched += 1;
      continue;
    }
    const kw = match[1].trim().toLowerCase();
    const qty = Number(match[2]) || 0;
    if (!kw || qty <= 0) {
      unmatched += 1;
      continue;
    }

    // Cari produk yang paling cocok (SKU atau nama)
    const found =
      produkAktif.find((p) => p.sku.toLowerCase() === kw) ||
      produkAktif.find((p) => p.nama.toLowerCase().includes(kw)) ||
      produkAktif.find((p) => kw.split(/\s+/).every((word) => word.length > 2 && p.nama.toLowerCase().includes(word)));

    if (found) {
      parsed.push({ produk_id: found.id, qty, catatan: '' });
    } else {
      unmatched += 1;
    }
  }
  return { parsed, unmatched };
}

function openTambahOrderModal(onSaved = () => {}, existingRekapId = null) {
  const periodeId = getActivePeriodeId();
  const produkAktif = db.produk.filter((p) => p.aktif !== false);
  const resellers = db.reseller || [];
  const existingRekap = existingRekapId ? db.rekap_order.find((r) => r.id === existingRekapId) : null;

  const bodyEl = document.createElement('div');
  bodyEl.innerHTML = `
    <div class="form-grid">
      <div class="form-group">
        <label class="form-label" for="ro-reseller">Mitra / Pelanggan *</label>
        <input id="ro-reseller" class="input" list="ro-reseller-list" ${existingRekap ? 'disabled' : ''} placeholder="Pilih atau ketik nama pelanggan baru..." value="${
          existingRekap
            ? (() => {
                const er = resellers.find((r) => r.id === existingRekap.reseller_id);
                return er ? escapeHtml(`${er.kode_reseller} — ${er.nama}`) : '';
              })()
            : 'WALK-IN — Walk-In / Pelanggan Umum'
        }" />
        <datalist id="ro-reseller-list">
          ${resellers
            .map(
              (r) =>
                `<option value="${escapeHtml(`${r.kode_reseller} — ${r.nama}`)}">${r.zona === 'luar_kota' ? 'Luar Kota' : 'Dalam Kota'}</option>`
            )
            .join('')}
        </datalist>
        <div style="font-size: 11px; color: var(--text-muted); margin-top: 3px;">
          Pilih dari daftar atau <strong>ketik manual nama baru</strong> (otomatis dibuatkan data pelanggan).
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="ro-catatan">Catatan Pesanan</label>
        <input id="ro-catatan" class="input" type="text" placeholder="Contoh: Kirim sore / titip kurir" value="${existingRekap ? escapeHtml(existingRekap.catatan || '') : ''}" />
      </div>
    </div>

    <div style="margin: 6px 0 12px; padding: 10px 12px; border-radius: 12px; background: var(--bg-surface-alt); border: 1px solid var(--border-color);">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px;">
        <label class="form-label" for="ro-wa-paste" style="margin: 0;">Quick Paste dari WhatsApp (Opsional)</label>
        <button id="btn-ro-parse" type="button" class="btn btn-sm">Ekstrak Otomatis</button>
      </div>
      <textarea id="ro-wa-paste" class="input" rows="2" placeholder="Contoh:&#10;Hardtop Super : 5 pcs&#10;Paket Lebaran Isi 6 : 7" style="font-size: 12px; font-family: monospace;"></textarea>
    </div>

    <div style="font-size: 12px; font-weight: 700; color: var(--text-secondary); margin-bottom: 8px;">
      Daftar Varian Pesanan (Multi-Varian)
    </div>
    <div id="ro-rows" style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px;"></div>
    <button id="btn-ro-add-row" type="button" class="btn btn-sm">+ Tambah Baris Varian</button>
  `;

  const rowsWrap = bodyEl.querySelector('#ro-rows');

  function addRow(defaultProdukId = '', defaultQty = 1, defaultCatatan = '') {
    const row = document.createElement('div');
    row.style.cssText = 'display: grid; grid-template-columns: 1fr 82px 130px 34px; gap: 6px; align-items: center;';
    row.innerHTML = `
      <select class="select ro-produk" style="font-size: 12.5px;">
        ${produkAktif
          .map(
            (p) =>
              `<option value="${p.id}" ${p.id === defaultProdukId ? 'selected' : ''}>${escapeHtml(p.sku)} — ${escapeHtml(p.nama)}</option>`
          )
          .join('')}
      </select>
      <input class="input ro-qty" type="number" min="1" value="${defaultQty}" placeholder="Qty" />
      <input class="input ro-item-note" type="text" value="${escapeHtml(defaultCatatan)}" placeholder="Catatan..." style="font-size: 12px;" />
      <button type="button" class="icon-btn btn-del-row" title="Hapus baris">&times;</button>
    `;
    row.querySelector('.btn-del-row').addEventListener('click', () => {
      if (rowsWrap.children.length > 1) row.remove();
    });
    rowsWrap.appendChild(row);
  }

  addRow(produkAktif[0]?.id || '', 1, '');
  bodyEl.querySelector('#btn-ro-add-row').addEventListener('click', () => addRow());

  bodyEl.querySelector('#btn-ro-parse').addEventListener('click', () => {
    const { parsed, unmatched } = parseQuickOrderWA(bodyEl.querySelector('#ro-wa-paste').value);
    if (!parsed.length) {
      toast('Tidak ditemukan pola "Nama Produk : Qty" yang cocok.', 'warning');
      return;
    }
    rowsWrap.innerHTML = '';
    parsed.forEach((it) => addRow(it.produk_id, it.qty, it.catatan));
    toast(
      unmatched > 0
        ? `${parsed.length} varian diekstrak (${unmatched} baris belum cocok, silakan cek manual).`
        : `${parsed.length} varian berhasil diekstrak dari teks WA.`,
      unmatched > 0 ? 'warning' : 'success'
    );
  });

  const footerEl = document.createElement('div');
  footerEl.style.cssText = 'display: flex; gap: 8px; justify-content: flex-end; width: 100%;';
  footerEl.innerHTML = `
    <button type="button" class="btn" id="btn-ro-cancel">Batal</button>
    <button type="button" class="btn btn-primary" id="btn-ro-save">${existingRekap ? 'Tambahkan ke PO' : 'Simpan Order'}</button>
  `;

  openModal({
    title: existingRekap ? 'Tambah Cicilan / Varian ke PO' : 'Tambah Rekap Order (Multi-Varian)',
    body: bodyEl,
    footer: footerEl
  });

  footerEl.querySelector('#btn-ro-cancel').addEventListener('click', closeModal);
  footerEl.querySelector('#btn-ro-save').addEventListener('click', () => {
    const rawReseller = bodyEl.querySelector('#ro-reseller').value.trim();
    const catatan = bodyEl.querySelector('#ro-catatan').value.trim();

    let reseller_id = existingRekap ? existingRekap.reseller_id : '';
    if (!existingRekap) {
      if (!rawReseller) {
        toast('Pilih atau ketik nama mitra / pelanggan terlebih dahulu.', 'warning');
        return;
      }
      const matched = resellers.find(
        (r) =>
          `${r.kode_reseller} — ${r.nama}`.toLowerCase() === rawReseller.toLowerCase() ||
          r.nama.toLowerCase() === rawReseller.toLowerCase() ||
          r.kode_reseller.toLowerCase() === rawReseller.toLowerCase()
      );
      if (matched) {
        reseller_id = matched.id;
      } else {
        // Buat data pelanggan baru otomatis dari input manual
        const newId = uid('res');
        const newKode = `PLG-${Math.floor(100 + Math.random() * 900)}`;
        db.reseller.push({
          id: newId,
          kode_reseller: newKode,
          nama: rawReseller,
          kontak: '-',
          alamat: '-',
          zona: 'dalam_kota',
          is_dropship: false
        });
        reseller_id = newId;
      }
    }

    const items = Array.from(rowsWrap.children)
      .map((row) => ({
        produk_id: row.querySelector('.ro-produk').value,
        qty: Number(row.querySelector('.ro-qty').value) || 0,
        catatan: row.querySelector('.ro-item-note').value.trim()
      }))
      .filter((it) => it.produk_id && it.qty > 0);

    if (!items.length) {
      toast('Tambahkan minimal 1 varian dengan jumlah > 0.', 'warning');
      return;
    }

    let rekapId = existingRekap?.id;
    if (!rekapId) {
      rekapId = uid('ro');
      db.rekap_order.unshift({
        id: rekapId,
        periode_id: periodeId,
        reseller_id,
        status: 'terbuka',
        catatan,
        created_at: new Date().toISOString()
      });
    } else if (existingRekap) {
      existingRekap.catatan = catatan;
    }

    addOrderItems(rekapId, items);
    saveDB();
    closeModal();
    toast(
      existingRekap
        ? `${items.length} varian berhasil ditambahkan ke PO.`
        : `Rekap order baru dengan ${items.length} varian tersimpan.`,
      'success'
    );
    onSaved();
  });
}

export async function render(container, ctx = {}) {
  const navigate = typeof ctx.navigate === 'function' ? ctx.navigate : () => {};
  const periodeId = getActivePeriodeId();
  const posisiStok = getPosisiStok(periodeId);
  const stokMap = new Map(posisiStok.map((s) => [s.produk_id, s]));

  const rekapList = (db.rekap_order || []).filter((r) => r.periode_id === periodeId);
  const notaList = (db.nota || []).filter((n) => n.periode_id === periodeId);

  const openRekap = rekapList.filter((r) => r.status === 'terbuka');
  const openItemsCount = (db.rekap_order_item || []).filter((it) =>
    openRekap.some((r) => r.id === it.rekap_order_id)
  ).length;
  const openQtyTotal = (db.rekap_order_item || [])
    .filter((it) => openRekap.some((r) => r.id === it.rekap_order_id))
    .reduce((a, it) => a + (Number(it.qty) || 0), 0);
  const kloterCount = posisiStok.filter((r) => r.aktif !== false && r.stok_ready < 0).length;

  const q = searchQuery.toLowerCase();
  const filteredRekap = rekapList.filter((r) => {
    const res = getResellerById(r.reseller_id);
    const matchStatus = filterStatus === 'semua' || r.status === filterStatus;
    const matchZona = filterZona === 'semua' || (res?.zona || 'dalam_kota') === filterZona;
    const hay = `${res?.nama || ''} ${res?.kode_reseller || ''} ${r.catatan || ''}`.toLowerCase();
    return matchStatus && matchZona && (!q || hay.includes(q));
  });

  if (selectedRekapIdForKonversi && !openRekap.some((r) => r.id === selectedRekapIdForKonversi)) {
    selectedRekapIdForKonversi = openRekap[0]?.id || null;
  } else if (!selectedRekapIdForKonversi && openRekap.length) {
    selectedRekapIdForKonversi = openRekap[0].id;
  }

  container.innerHTML = `
    <!-- STRIP KPI REKAP ORDER -->
    <div class="kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));">
      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--accent-soft); color: var(--accent); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/></svg>
        </div>
        <div>
          <div class="kpi-label">PO Terbuka</div>
          <div class="kpi-value">${openRekap.length} order</div>
          <div class="kpi-sub">${openItemsCount} baris varian</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--info-soft); color: var(--info); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
        </div>
        <div>
          <div class="kpi-label">Total Qty PO</div>
          <div class="kpi-value">${openQtyTotal} pcs</div>
          <div class="kpi-sub">Komitmen belum dinota</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: ${kloterCount > 0 ? 'var(--danger-soft)' : 'var(--success-soft)'}; color: ${kloterCount > 0 ? 'var(--danger)' : 'var(--success)'}; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>
        </div>
        <div>
          <div class="kpi-label">Menunggu Kloter</div>
          <div class="kpi-value">${kloterCount} SKU</div>
          <div class="kpi-sub">Stok Ready &lt; 0</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--success-soft); color: var(--success); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
        </div>
        <div>
          <div class="kpi-label">Nota Terbentuk</div>
          <div class="kpi-value">${notaList.length} nota</div>
          <div class="kpi-sub">Periode ${escapeHtml(getPeriodeLabel(periodeId))}</div>
        </div>
      </div>
    </div>

    <!-- SWITCHER PILL -->
    <div class="no-print" style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin: 18px 0 14px;">
      <div style="display: inline-flex; padding: 4px; border-radius: 12px; background: var(--bg-surface-alt); border: 1px solid var(--border-color); gap: 4px; flex-wrap: wrap;">
        <button type="button" class="btn btn-sm ${activeTab === 'antrian' ? 'btn-primary' : ''}" data-ro-tab="antrian" style="border: none; box-shadow: none;">
          Antrian PO <span class="badge badge-neutral" style="margin-left: 4px; font-size: 10.5px;">${filteredRekap.length}</span>
        </button>
        <button type="button" class="btn btn-sm ${activeTab === 'konversi' ? 'btn-primary' : ''}" data-ro-tab="konversi" style="border: none; box-shadow: none;">
          Proses Nota <span class="badge badge-neutral" style="margin-left: 4px; font-size: 10.5px;">${openRekap.length}</span>
        </button>
        <button type="button" class="btn btn-sm ${activeTab === 'nota' ? 'btn-primary' : ''}" data-ro-tab="nota" style="border: none; box-shadow: none;">
          Daftar Nota <span class="badge badge-neutral" style="margin-left: 4px; font-size: 10.5px;">${notaList.length}</span>
        </button>
      </div>
      <div class="toolbar-group">
        <button type="button" class="btn btn-sm" id="btn-ro-print">Cetak Rekap</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-ro-add">+ Tambah Order</button>
      </div>
    </div>

    <!-- TAB 1: ANTRIAN PO & CICILAN -->
    <section class="card" style="padding: 20px; border-radius: 16px; border: 1px solid var(--border-color); box-shadow: var(--shadow-sm); display: ${activeTab === 'antrian' ? 'block' : 'none'};">
      <div class="no-print" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px; border-radius: 12px; background: var(--bg-surface-alt); border: 1px solid var(--border-color); margin-bottom: 16px;">
        <input id="ro-search" class="input" type="search" placeholder="Cari reseller, kode, atau catatan..." value="${escapeHtml(searchQuery)}" style="font-size: 12.5px; padding: 6px 12px; flex: 1; min-width: 210px;" />
        <select id="ro-filter-status" class="select-compact" style="font-size: 12px;">
          <option value="terbuka" ${filterStatus === 'terbuka' ? 'selected' : ''}>Status: Terbuka</option>
          <option value="dinota" ${filterStatus === 'dinota' ? 'selected' : ''}>Status: Sudah Dinota</option>
          <option value="semua" ${filterStatus === 'semua' ? 'selected' : ''}>Semua Status</option>
        </select>
        <select id="ro-filter-zona" class="select-compact" style="font-size: 12px;">
          <option value="semua" ${filterZona === 'semua' ? 'selected' : ''}>Semua Zona</option>
          <option value="dalam_kota" ${filterZona === 'dalam_kota' ? 'selected' : ''}>Dalam Kota</option>
          <option value="luar_kota" ${filterZona === 'luar_kota' ? 'selected' : ''}>Luar Kota</option>
        </select>
      </div>

      ${
        filteredRekap.length === 0
          ? `<div style="text-align: center; padding: 36px 16px; color: var(--text-muted);">Belum ada rekap order pada filter ini.</div>`
          : filteredRekap
              .map((r) => {
                const res = getResellerById(r.reseller_id);
                const items = (db.rekap_order_item || []).filter((it) => it.rekap_order_id === r.id);
                const totalQty = items.reduce((a, it) => a + (Number(it.qty) || 0), 0);
                const isLuarKota = res?.zona === 'luar_kota';
                return `
                  <div style="border: 1px solid var(--border-color); border-radius: 12px; padding: 14px 16px; margin-bottom: 12px; background: var(--bg-surface-solid);">
                    <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px;">
                      <div>
                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                          <strong style="font-size: 14px;">${escapeHtml(res?.nama || r.reseller_id)}</strong>
                          <code style="font-size: 11px; color: var(--text-muted);">${escapeHtml(res?.kode_reseller || '')}</code>
                          <span class="badge ${isLuarKota ? 'badge-warning' : 'badge-info'}">${isLuarKota ? 'Luar Kota (Wajib Lunas)' : 'Dalam Kota'}</span>
                          <span class="badge ${r.status === 'terbuka' ? 'badge-success' : 'badge-neutral'}">${r.status === 'terbuka' ? 'PO Terbuka' : 'Dinota'}</span>
                        </div>
                        <div style="font-size: 11.5px; color: var(--text-muted); margin-top: 3px;">
                          ${escapeHtml(formatTanggal(r.created_at))} ${r.catatan ? `&middot; ${escapeHtml(r.catatan)}` : ''}
                        </div>
                      </div>
                      <div class="no-print" style="display: flex; gap: 6px; flex-wrap: wrap;">
                        ${
                          r.status === 'terbuka'
                            ? `
                          <button type="button" class="btn btn-sm" data-append-ro="${r.id}">+ Tambah Varian</button>
                          <button type="button" class="btn btn-primary btn-sm" data-go-konversi="${r.id}">Proses Nota</button>
                        `
                            : ''
                        }
                      </div>
                    </div>

                    <div class="table-wrap" style="border: 1px solid var(--border-color); border-radius: 10px; overflow: hidden;">
                      <table class="table" style="font-size: 12.5px; margin: 0;">
                        <thead>
                          <tr>
                            <th>Produk</th>
                            <th class="num">Qty PO</th>
                            <th class="num">Stok Ready</th>
                            <th>Alokasi</th>
                            <th>Catatan</th>
                            ${r.status === 'terbuka' ? '<th class="no-print" style="text-align:right;">Aksi</th>' : ''}
                          </tr>
                        </thead>
                        <tbody>
                          ${
                            items.length === 0
                              ? `<tr><td colspan="${r.status === 'terbuka' ? 6 : 5}" style="text-align:center;color:var(--text-muted);padding:14px;">Semua item sudah dikonversi menjadi nota.</td></tr>`
                              : items
                                  .map((it) => {
                                    const p = getProdukById(it.produk_id);
                                    const st = stokMap.get(it.produk_id) || { stok_ready: 0 };
                                    const isKloter = st.stok_ready < 0;
                                    return `
                                      <tr>
                                        <td><strong>${escapeHtml(p?.nama || it.produk_id)}</strong><div style="font-size:11px;color:var(--text-muted);">${escapeHtml(p?.sku || '')}</div></td>
                                        <td class="num"><strong>${it.qty} pcs</strong></td>
                                        <td class="num">${st.stok_ready} pcs</td>
                                        <td><span class="badge ${isKloter ? 'badge-danger' : 'badge-success'}">${isKloter ? 'menunggu_kloter' : 'terpenuhi'}</span></td>
                                        <td style="color:var(--text-secondary);">${escapeHtml(it.catatan || '-')}</td>
                                        ${
                                          r.status === 'terbuka'
                                            ? `<td class="no-print" style="text-align:right;">
                                                <button type="button" class="btn btn-sm" data-del-item="${it.id}">Hapus</button>
                                              </td>`
                                            : ''
                                        }
                                      </tr>
                                    `;
                                  })
                                  .join('')
                          }
                        </tbody>
                      </table>
                    </div>
                    <div style="display:flex;justify-content:flex-end;font-size:12px;color:var(--text-muted);margin-top:8px;">
                      Total baris terbuka: <strong style="margin-left:4px;color:var(--text-primary);">${totalQty} pcs</strong>
                    </div>
                  </div>
                `;
              })
              .join('')
      }
    </section>

    <!-- TAB 2: PROSES NOTA (KONVERSI PARSIAL) -->
    <section class="card" style="padding: 20px; border-radius: 16px; border: 1px solid var(--border-color); box-shadow: var(--shadow-sm); display: ${activeTab === 'konversi' ? 'block' : 'none'};">
      <div style="margin-bottom: 14px;">
        <h3 class="card-title" style="font-size: 15.5px; margin: 0;">Proses Nota (Konversi Parsial PO &rarr; Nota)</h3>
        <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px;">
          Centang varian yang siap kirim untuk diterbitkan menjadi nota resmi. Harga tier (Ecer / Reseller &ge;10 pcs) dikunci otomatis sebagai snapshot.
        </div>
      </div>

      ${
        openRekap.length === 0
          ? `<div style="text-align: center; padding: 36px 16px; color: var(--text-muted);">Tidak ada PO terbuka yang siap diproses menjadi nota.</div>`
          : `
        <div class="form-grid" style="margin-bottom: 14px;">
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label" for="kv-select-ro">Pilih PO Terbuka</label>
            <select id="kv-select-ro" class="select">
              ${openRekap
                .map((r) => {
                  const res = getResellerById(r.reseller_id);
                  return `<option value="${r.id}" ${r.id === selectedRekapIdForKonversi ? 'selected' : ''}>${escapeHtml(res?.nama || r.reseller_id)} (${escapeHtml(res?.kode_reseller || '')})</option>`;
                })
                .join('')}
            </select>
          </div>
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label" for="kv-nomor-nota">Nomor Nota (Opsional)</label>
            <input id="kv-nomor-nota" class="input" type="text" placeholder="Otomatis jika dikosongkan (INV-...)" />
          </div>
        </div>

        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 12px;">
          <button type="button" class="btn btn-sm" id="btn-kv-select-all">Pilih Semua</button>
          <button type="button" class="btn btn-sm" id="btn-kv-unselect-all">Batal Pilih</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-kv-submit" style="margin-left: auto;">Terbitkan Nota Resmi</button>
        </div>

        <div class="table-wrap" style="border: 1px solid var(--border-color); border-radius: 12px; overflow: hidden;">
          <table class="table" style="font-size: 12.5px; margin: 0;">
            <thead>
              <tr>
                <th style="width: 40px; text-align: center;">Pilih</th>
                <th>Produk</th>
                <th class="num">Qty</th>
                <th class="num">Est. Ecer</th>
                <th class="num">Est. Reseller</th>
                <th>Status Stok</th>
              </tr>
            </thead>
            <tbody>
              ${
                (db.rekap_order_item || [])
                  .filter((it) => it.rekap_order_id === selectedRekapIdForKonversi)
                  .map((it) => {
                    const p = getProdukById(it.produk_id);
                    const hp = getHargaPeriode(it.produk_id, periodeId);
                    const st = stokMap.get(it.produk_id) || { stok_ready: 0 };
                    const isKloter = st.stok_ready < 0;
                    return `
                      <tr>
                        <td style="text-align: center;">
                          <input type="checkbox" class="kv-check" value="${it.id}" ${isKloter ? '' : 'checked'} />
                        </td>
                        <td><strong>${escapeHtml(p?.nama || it.produk_id)}</strong><div style="font-size:11px;color:var(--text-muted);">${escapeHtml(p?.sku || '')}</div></td>
                        <td class="num"><strong>${it.qty} pcs</strong></td>
                        <td class="num">${formatRupiah(hp.harga_ecer)}</td>
                        <td class="num">${formatRupiah(hp.harga_reseller)}</td>
                        <td><span class="badge ${isKloter ? 'badge-danger' : 'badge-success'}">${isKloter ? 'menunggu_kloter' : 'Siap Kirim'}</span></td>
                      </tr>
                    `;
                  })
                  .join('') || `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--text-muted);">Tidak ada item tersisa pada PO ini.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      `
      }
    </section>

    <!-- TAB 3: DAFTAR NOTA TERBENTUK -->
    <section class="card" style="padding: 20px; border-radius: 16px; border: 1px solid var(--border-color); box-shadow: var(--shadow-sm); display: ${activeTab === 'nota' ? 'block' : 'none'};">
      <div class="card-header" style="margin-bottom: 12px;">
        <div>
          <h3 class="card-title" style="font-size: 15.5px; margin: 0;">Daftar Nota Periode Aktif</h3>
          <div style="font-size: 12px; color: var(--text-muted); margin-top: 2px;">Pembayaran DP / pelunasan dikelola di menu Keuangan.</div>
        </div>
        <button type="button" class="btn btn-sm no-print" id="btn-go-keuangan">Kelola Pembayaran</button>
      </div>
      <div class="table-wrap" style="border: 1px solid var(--border-color); border-radius: 12px; overflow: hidden;">
        <table class="table" style="font-size: 12.5px; margin: 0;">
          <thead>
            <tr>
              <th>No. Nota</th>
              <th>Reseller / Pelanggan</th>
              <th>Zona</th>
              <th class="num">Total Tagihan</th>
              <th class="num">Dibayar</th>
              <th>Status Bayar</th>
            </tr>
          </thead>
          <tbody>
            ${
              notaList.length === 0
                ? `<tr><td colspan="6" style="text-align: center; padding: 28px; color: var(--text-muted);">Belum ada nota yang diterbitkan pada periode ini.</td></tr>`
                : notaList
                    .map((n) => {
                      const res = getResellerById(n.reseller_id);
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
                      return `
                        <tr>
                          <td><strong>${escapeHtml(n.nomor_nota)}</strong><div style="font-size:11px;color:var(--text-muted);">${escapeHtml(formatTanggal(n.created_at))}</div></td>
                          <td>${escapeHtml(res?.nama || n.reseller_id)}</td>
                          <td><span class="badge ${n.zona_snapshot === 'luar_kota' ? 'badge-warning' : 'badge-info'}">${n.zona_snapshot === 'luar_kota' ? 'Luar Kota' : 'Dalam Kota'}</span></td>
                          <td class="num"><strong>${formatRupiah(n.total_tagihan)}</strong></td>
                          <td class="num">${formatRupiah(n.total_dibayar)}</td>
                          <td><span class="badge ${badge}">${label}</span></td>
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

  // Event Switcher Tab
  container.querySelectorAll('[data-ro-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.roTab;
      render(container, ctx);
    });
  });

  // Event Toolbar
  container.querySelector('#btn-ro-print')?.addEventListener('click', () => window.print());
  container.querySelector('#btn-ro-add')?.addEventListener('click', () => openTambahOrderModal(() => render(container, ctx)));
  container.querySelector('#btn-go-keuangan')?.addEventListener('click', () => {
    window.location.hash = '#keuangan';
    navigate('keuangan');
  });

  // Event Filter
  container.querySelector('#ro-search')?.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    render(container, ctx);
  });
  container.querySelector('#ro-filter-status')?.addEventListener('change', (e) => {
    filterStatus = e.target.value;
    render(container, ctx);
  });
  container.querySelector('#ro-filter-zona')?.addEventListener('change', (e) => {
    filterZona = e.target.value;
    render(container, ctx);
  });

  // Event Aksi Antrian PO
  container.querySelectorAll('[data-append-ro]').forEach((btn) => {
    btn.addEventListener('click', () => openTambahOrderModal(() => render(container, ctx), btn.dataset.appendRo));
  });
  container.querySelectorAll('[data-go-konversi]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedRekapIdForKonversi = btn.dataset.goKonversi;
      activeTab = 'konversi';
      render(container, ctx);
    });
  });
  container.querySelectorAll('[data-del-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delItem;
      db.rekap_order_item = db.rekap_order_item.filter((it) => it.id !== id);
      saveDB();
      toast('Baris item PO berhasil dihapus.', 'info');
      render(container, ctx);
    });
  });

  // Event Proses Nota
  container.querySelector('#kv-select-ro')?.addEventListener('change', (e) => {
    selectedRekapIdForKonversi = e.target.value;
    render(container, ctx);
  });
  container.querySelector('#btn-kv-select-all')?.addEventListener('click', () => {
    container.querySelectorAll('.kv-check').forEach((chk) => {
      chk.checked = true;
    });
  });
  container.querySelector('#btn-kv-unselect-all')?.addEventListener('click', () => {
    container.querySelectorAll('.kv-check').forEach((chk) => {
      chk.checked = false;
    });
  });
  container.querySelector('#btn-kv-submit')?.addEventListener('click', async () => {
    const item_ids = Array.from(container.querySelectorAll('.kv-check:checked')).map((c) => c.value);
    const nomor_nota = container.querySelector('#kv-nomor-nota')?.value.trim() || '';
    if (!item_ids.length) {
      toast('Pilih minimal 1 item untuk dikonversi menjadi nota.', 'warning');
      return;
    }
    try {
      const nota = await konversiRekapKeNota({
        rekap_id: selectedRekapIdForKonversi,
        item_ids,
        nomor_nota
      });
      toast(`Nota ${nota.nomor_nota} berhasil diterbitkan!`, 'success');
      activeTab = 'nota';
      render(container, ctx);
    } catch (err) {
      toast(err.message || 'Gagal mengonversi PO menjadi nota.', 'error');
    }
  });
}
