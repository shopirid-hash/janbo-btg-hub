/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   modules/katalog.js (Master SKU, Harga per Periode & Upload Foto Produk)
   ========================================================================== */

import {
  db,
  saveDB,
  uid,
  getActivePeriodeId,
  getHargaPeriode,
  uploadMedia,
  formatRupiah,
  openModal,
  closeModal,
  toast
} from '../assets/store.js';

let searchQuery = '';
let selectedKategori = 'semua';
let selectedStatus = 'aktif';

function getPeriodeLabel(periodeId) {
  const p = db.periode.find((item) => item.id === periodeId);
  return p ? p.nama : periodeId;
}

function getAllCategories() {
  const set = new Set(db.produk.map((p) => (p.kategori || '').trim()).filter(Boolean));
  return Array.from(set).sort();
}

function upsertHargaPeriode(produkId, periodeId, { harga_ecer, harga_semi_grosir, harga_reseller }) {
  const existing = db.harga_periode.find((h) => h.produk_id === produkId && h.periode_id === periodeId);
  if (existing) {
    existing.harga_ecer = Number(harga_ecer) || 0;
    existing.harga_semi_grosir = Number(harga_semi_grosir) || 0;
    existing.harga_reseller = Number(harga_reseller) || 0;
  } else {
    db.harga_periode.push({
      id: uid('hp'),
      produk_id: produkId,
      periode_id: periodeId,
      harga_ecer: Number(harga_ecer) || 0,
      harga_semi_grosir: Number(harga_semi_grosir) || 0,
      harga_reseller: Number(harga_reseller) || 0
    });
  }
}

function openProdukModal(produk = null, onSaved = () => {}) {
  const periodeId = getActivePeriodeId();
  const isEdit = Boolean(produk);
  const harga = isEdit
    ? getHargaPeriode(produk.id, periodeId)
    : { harga_ecer: 0, harga_semi_grosir: 0, harga_reseller: 0 };

  let currentFotoUrl = isEdit ? produk.foto_url || '' : '';

  const formEl = document.createElement('form');
  formEl.id = 'form-produk';
  formEl.innerHTML = `
    <div class="form-grid">
      <div class="form-group">
        <label class="form-label" for="inp-sku">SKU *</label>
        <input id="inp-sku" class="input" type="text" required placeholder="JB-KRM-03" value="${isEdit ? produk.sku : ''}" />
      </div>
      <div class="form-group">
        <label class="form-label" for="inp-kategori">Kategori *</label>
        <input id="inp-kategori" class="input" type="text" required placeholder="Kurma / Kue Kering" value="${isEdit ? produk.kategori || '' : ''}" />
      </div>
    </div>

    <div class="form-group">
      <label class="form-label" for="inp-nama">Nama Produk *</label>
      <input id="inp-nama" class="input" type="text" required placeholder="Kurma Ajwa 500g" value="${isEdit ? produk.nama : ''}" />
    </div>

    <div class="form-grid">
      <div class="form-group">
        <label class="form-label" for="inp-gramasi">Gramasi / Kemasan</label>
        <input id="inp-gramasi" class="input" type="text" placeholder="500g / 1 Toples" value="${isEdit ? produk.gramasi || '' : ''}" />
      </div>
      <div class="form-group">
        <label class="form-label" for="inp-hpp">HPP (Rp) *</label>
        <input id="inp-hpp" class="input" type="number" min="0" step="100" required value="${isEdit ? Number(produk.hpp) || 0 : 0}" />
      </div>
    </div>

    <div style="margin: 8px 0 12px; padding: 12px; border-radius: var(--radius-md); background: var(--bg-surface-alt); border: 1px solid var(--border-color);">
      <div style="font-size: 12px; font-weight: 700; color: var(--text-secondary); margin-bottom: 8px;">
        Harga Jual Periode: ${getPeriodeLabel(periodeId)}
      </div>
      <div class="form-grid" style="grid-template-columns: repeat(3, minmax(0, 1fr));">
        <div class="form-group" style="margin-bottom: 0;">
          <label class="form-label" for="inp-ecer">Harga Ecer</label>
          <input id="inp-ecer" class="input" type="number" min="0" step="100" value="${Number(harga.harga_ecer) || 0}" />
        </div>
        <div class="form-group" style="margin-bottom: 0;">
          <label class="form-label" for="inp-semi">Semi-Grosir</label>
          <input id="inp-semi" class="input" type="number" min="0" step="100" value="${Number(harga.harga_semi_grosir) || 0}" />
        </div>
        <div class="form-group" style="margin-bottom: 0;">
          <label class="form-label" for="inp-reseller">Reseller</label>
          <input id="inp-reseller" class="input" type="number" min="0" step="100" value="${Number(harga.harga_reseller) || 0}" />
        </div>
      </div>
    </div>

    <div class="form-group">
      <label class="form-label" for="inp-foto">Foto Produk (opsional, maks 5MB)</label>
      <input id="inp-foto" class="input" type="file" accept="image/*" />
      <div id="foto-preview" style="margin-top: 8px;">
        ${
          currentFotoUrl
            ? `<img src="${currentFotoUrl}" alt="Preview foto produk" style="width: 72px; height: 72px; object-fit: cover; border-radius: var(--radius-md); border: 1px solid var(--border-color);" />`
            : `<span style="font-size: 12px; color: var(--text-muted);">Belum ada foto diunggah.</span>`
        }
      </div>
    </div>
  `;

  const footerEl = document.createElement('div');
  footerEl.style.display = 'flex';
  footerEl.style.gap = '8px';
  footerEl.innerHTML = `
    <button type="button" class="btn" id="btn-modal-cancel">Batal</button>
    <button type="button" class="btn btn-primary" id="btn-modal-save">${isEdit ? 'Simpan Perubahan' : 'Tambah Produk'}</button>
  `;

  openModal({
    title: isEdit ? `Edit Produk — ${produk.sku}` : 'Tambah Produk Baru',
    body: formEl,
    footer: footerEl
  });

  formEl.querySelector('#inp-foto').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast('Ukuran foto maksimal 5 MB.', 'warning');
      e.target.value = '';
      return;
    }
    try {
      currentFotoUrl = await uploadMedia(file, 'produk');
      formEl.querySelector('#foto-preview').innerHTML = `
        <img src="${currentFotoUrl}" alt="Preview foto produk" style="width: 72px; height: 72px; object-fit: cover; border-radius: var(--radius-md); border: 1px solid var(--border-color);" />
      `;
    } catch (err) {
      toast(err.message || 'Gagal membaca foto.', 'error');
    }
  });

  footerEl.querySelector('#btn-modal-cancel').addEventListener('click', closeModal);
  footerEl.querySelector('#btn-modal-save').addEventListener('click', () => {
    const sku = formEl.querySelector('#inp-sku').value.trim().toUpperCase();
    const nama = formEl.querySelector('#inp-nama').value.trim();
    const kategori = formEl.querySelector('#inp-kategori').value.trim();
    const gramasi = formEl.querySelector('#inp-gramasi').value.trim();
    const hpp = Number(formEl.querySelector('#inp-hpp').value) || 0;
    const harga_ecer = Number(formEl.querySelector('#inp-ecer').value) || 0;
    const harga_semi_grosir = Number(formEl.querySelector('#inp-semi').value) || 0;
    const harga_reseller = Number(formEl.querySelector('#inp-reseller').value) || 0;

    if (!sku || !nama || !kategori) {
      toast('SKU, Nama Produk, dan Kategori wajib diisi.', 'warning');
      return;
    }

    const dup = db.produk.find((p) => p.sku.toUpperCase() === sku && (!isEdit || p.id !== produk.id));
    if (dup) {
      toast(`SKU "${sku}" sudah digunakan produk lain.`, 'error');
      return;
    }

    let produkId;
    if (isEdit) {
      produk.sku = sku;
      produk.nama = nama;
      produk.kategori = kategori;
      produk.gramasi = gramasi;
      produk.hpp = hpp;
      produk.foto_url = currentFotoUrl;
      produkId = produk.id;
    } else {
      produkId = uid('p');
      db.produk.unshift({
        id: produkId,
        sku,
        nama,
        kategori,
        gramasi,
        hpp,
        foto_url: currentFotoUrl,
        aktif: true
      });
    }

    upsertHargaPeriode(produkId, periodeId, { harga_ecer, harga_semi_grosir, harga_reseller });
    saveDB();
    closeModal();
    toast(isEdit ? 'Produk berhasil diperbarui.' : 'Produk baru berhasil ditambahkan.', 'success');
    onSaved();
  });
}

export async function render(container) {
  const periodeId = getActivePeriodeId();
  const categories = getAllCategories();

  const totalSku = db.produk.length;
  const totalAktif = db.produk.filter((p) => p.aktif !== false).length;

  const filtered = db.produk.filter((p) => {
    const matchStatus =
      selectedStatus === 'semua' ||
      (selectedStatus === 'aktif' && p.aktif !== false) ||
      (selectedStatus === 'nonaktif' && p.aktif === false);
    const matchKategori = selectedKategori === 'semua' || p.kategori === selectedKategori;
    const q = searchQuery.toLowerCase();
    const matchQuery = !q || p.sku.toLowerCase().includes(q) || p.nama.toLowerCase().includes(q) || (p.kategori || '').toLowerCase().includes(q);
    return matchStatus && matchKategori && matchQuery;
  });

  container.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Total SKU</div>
        <div class="kpi-value">${totalSku}</div>
        <div class="kpi-sub">Semua produk terdaftar</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">SKU Aktif</div>
        <div class="kpi-value">${totalAktif}</div>
        <div class="kpi-sub">Siap ditransaksikan</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Kategori</div>
        <div class="kpi-value">${categories.length}</div>
        <div class="kpi-sub">Periode: ${getPeriodeLabel(periodeId)}</div>
      </div>
    </div>

    <div class="card">
      <div class="toolbar no-print">
        <div class="toolbar-group" style="flex: 1; min-width: 240px;">
          <input id="kat-search" class="input" type="search" placeholder="Cari SKU atau nama produk..." value="${searchQuery}" style="max-width: 260px;" />
          <select id="kat-filter-kategori" class="select-compact">
            <option value="semua">Semua Kategori</option>
            ${categories.map((c) => `<option value="${c}" ${selectedKategori === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
          <select id="kat-filter-status" class="select-compact">
            <option value="aktif" ${selectedStatus === 'aktif' ? 'selected' : ''}>Aktif</option>
            <option value="nonaktif" ${selectedStatus === 'nonaktif' ? 'selected' : ''}>Nonaktif</option>
            <option value="semua" ${selectedStatus === 'semua' ? 'selected' : ''}>Semua Status</option>
          </select>
        </div>
        <div class="toolbar-group">
          <button id="btn-kat-print" class="btn" type="button">Cetak Pricelist</button>
          <button id="btn-kat-add" class="btn btn-primary" type="button">+ Tambah Produk</button>
        </div>
      </div>

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Produk</th>
              <th>SKU</th>
              <th>Kategori</th>
              <th class="num">HPP</th>
              <th class="num">Ecer</th>
              <th class="num">Semi-Grosir</th>
              <th class="num">Reseller</th>
              <th>Status</th>
              <th class="no-print" style="text-align: right;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${
              filtered.length === 0
                ? `<tr><td colspan="9" style="text-align: center; padding: 28px; color: var(--text-muted);">Tidak ada produk yang sesuai filter.</td></tr>`
                : filtered
                    .map((p) => {
                      const hp = getHargaPeriode(p.id, periodeId);
                      const isAktif = p.aktif !== false;
                      return `
                        <tr>
                          <td>
                            <div style="display: flex; align-items: center; gap: 10px;">
                              ${
                                p.foto_url
                                  ? `<img src="${p.foto_url}" alt="${p.nama}" style="width: 38px; height: 38px; object-fit: cover; border-radius: var(--radius-sm); border: 1px solid var(--border-color); flex-shrink: 0;" />`
                                  : `<div style="width: 38px; height: 38px; border-radius: var(--radius-sm); background: var(--accent-soft); color: var(--accent-text); font-weight: 700; font-size: 11px; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${(p.nama || 'JB').slice(0, 2).toUpperCase()}</div>`
                              }
                              <div>
                                <div style="font-weight: 600;">${p.nama}</div>
                                <div style="font-size: 11px; color: var(--text-muted);">${p.gramasi || '-'}</div>
                              </div>
                            </div>
                          </td>
                          <td><code>${p.sku}</code></td>
                          <td>${p.kategori || '-'}</td>
                          <td class="num">${formatRupiah(p.hpp)}</td>
                          <td class="num">${formatRupiah(hp.harga_ecer)}</td>
                          <td class="num">${formatRupiah(hp.harga_semi_grosir)}</td>
                          <td class="num"><strong>${formatRupiah(hp.harga_reseller)}</strong></td>
                          <td>
                            <span class="badge ${isAktif ? 'badge-success' : 'badge-neutral'}">${isAktif ? 'Aktif' : 'Nonaktif'}</span>
                          </td>
                          <td class="no-print" style="text-align: right; white-space: nowrap;">
                            <button type="button" class="btn btn-sm" data-action="edit" data-id="${p.id}">Edit</button>
                            <button type="button" class="btn btn-sm" data-action="toggle" data-id="${p.id}">${isAktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
                          </td>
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

  container.querySelector('#kat-search').addEventListener('input', (e) => {
    searchQuery = e.target.value;
    render(container);
  });

  container.querySelector('#kat-filter-kategori').addEventListener('change', (e) => {
    selectedKategori = e.target.value;
    render(container);
  });

  container.querySelector('#kat-filter-status').addEventListener('change', (e) => {
    selectedStatus = e.target.value;
    render(container);
  });

  container.querySelector('#btn-kat-print').addEventListener('click', () => window.print());
  container.querySelector('#btn-kat-add').addEventListener('click', () => openProdukModal(null, () => render(container)));

  container.querySelectorAll('[data-action="edit"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const prod = db.produk.find((item) => item.id === btn.dataset.id);
      if (prod) openProdukModal(prod, () => render(container));
    });
  });

  container.querySelectorAll('[data-action="toggle"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const prod = db.produk.find((item) => item.id === btn.dataset.id);
      if (!prod) return;
      prod.aktif = prod.aktif === false;
      saveDB();
      toast(`Produk ${prod.nama} ${prod.aktif ? 'diaktifkan' : 'dinonaktifkan'}.`, 'info');
      render(container);
    });
  });
}
