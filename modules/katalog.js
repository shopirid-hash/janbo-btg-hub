/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   modules/katalog.js (Master SKU, Harga per Periode, Upload Foto & Share Pricelist)
   ========================================================================== */

import {
  db,
  saveDB,
  uid,
  getActivePeriodeId,
  getHargaPeriode,
  getPosisiStok,
  getPengaturanToko,
  uploadMedia,
  escapeHtml,
  formatRupiah,
  openModal,
  closeModal,
  toast
} from '../assets/store.js';

let searchQuery = '';
let selectedKategori = 'semua';
let selectedStatus = 'aktif';
let viewMode = 'table'; // 'table' | 'grid'
let sortBy = 'nama_asc'; // 'nama_asc' | 'harga_asc' | 'harga_desc' | 'stok_desc'

function getPeriodeLabel(periodeId) {
  const p = db.periode.find((item) => item.id === periodeId);
  return p ? p.nama : periodeId;
}

function getAllCategories() {
  const set = new Set();
  for (const p of db.produk || []) {
    if (p.kategori) set.add(p.kategori);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

function getHargaSafe(produkId, periodeId) {
  const hp = getHargaPeriode(produkId, periodeId);
  if (hp.harga_ecer || hp.harga_semi_grosir || hp.harga_reseller) return hp;
  // Fallback ke harga periode aktif (Ramadan 2027) jika periode historis tidak menyimpan rincian per SKU
  return getHargaPeriode(produkId, 'ramadan-2027');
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

function openSharePricelistModal(produkList, periodeId) {
  const toko = getPengaturanToko() || {};
  const namaToko = toko.nama_toko || 'janbo_btg';
  const tagline = toko.tagline || 'Purnama Butter Cookies · Batang';
  const periodeLabel = getPeriodeLabel(periodeId);

  const bodyEl = document.createElement('div');
  bodyEl.innerHTML = `
    <div class="form-group">
      <label class="form-label" for="pl-mode">Pilih Audiens / Mode Pricelist</label>
      <select id="pl-mode" class="select">
        <option value="reseller">Mode Reseller (Tanpa HPP &amp; Margin)</option>
        <option value="ecer">Mode Pelanggan / Ecer (Tanpa HPP &amp; Harga Reseller)</option>
        <option value="internal">Mode Internal / Owner (Lengkap dengan HPP &amp; Margin)</option>
      </select>
    </div>

    <div class="form-group">
      <label class="form-label" for="pl-custom-title">Nama Toko / Header (White-Label)</label>
      <input id="pl-custom-title" class="input" type="text" value="${escapeHtml(namaToko)}" placeholder="Contoh: Purnama Butter Cookies / Toko Anda" />
      <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">
        Kosongkan atau ubah jika ingin membagikan daftar harga dengan nama berbeda.
      </div>
    </div>

    <div class="form-group" style="margin-bottom: 0;">
      <label class="form-label" for="pl-preview-text">Pratinjau Teks WhatsApp (Siap Salin)</label>
      <textarea id="pl-preview-text" class="input" rows="8" readonly style="font-family: var(--font-mono); font-size: 12px; line-height: 1.5; resize: vertical;"></textarea>
    </div>
  `;

  function buildWAText(mode, customName) {
    const header = customName.trim() || namaToko;
    const lines = [
      `*DAFTAR HARGA — ${header.toUpperCase()}*`,
      `${tagline} | Periode: ${periodeLabel}`,
      `--------------------------------`
    ];
    produkList
      .filter((p) => p.aktif !== false)
      .forEach((p, idx) => {
        const hp = getHargaSafe(p.id, periodeId);
        lines.push(`${idx + 1}. *${p.nama}* (${p.gramasi || '-'})`);
        if (mode === 'ecer') {
          lines.push(`   Harga Ecer: ${formatRupiah(hp.harga_ecer)}`);
        } else if (mode === 'reseller') {
          lines.push(`   Ecer: ${formatRupiah(hp.harga_ecer)} | Semi-Grosir: ${formatRupiah(hp.harga_semi_grosir)} | Reseller: *${formatRupiah(hp.harga_reseller)}*`);
        } else {
          const margin = (Number(hp.harga_reseller) || 0) - (Number(p.hpp) || 0);
          lines.push(`   HPP: ${formatRupiah(p.hpp)} | Ecer: ${formatRupiah(hp.harga_ecer)} | Semi: ${formatRupiah(hp.harga_semi_grosir)} | Res: ${formatRupiah(hp.harga_reseller)} (Margin: ${formatRupiah(margin)})`);
        }
      });
    lines.push(`--------------------------------`);
    lines.push(toko.footer_cetak || `Terima kasih telah berbelanja di ${header}.`);
    return lines.join('\n');
  }

  function updatePreview() {
    const mode = bodyEl.querySelector('#pl-mode').value;
    const customName = bodyEl.querySelector('#pl-custom-title').value;
    bodyEl.querySelector('#pl-preview-text').value = buildWAText(mode, customName);
  }

  bodyEl.querySelector('#pl-mode').addEventListener('change', updatePreview);
  bodyEl.querySelector('#pl-custom-title').addEventListener('input', updatePreview);
  updatePreview();

  const footerEl = document.createElement('div');
  footerEl.style.cssText = 'display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; width: 100%;';
  footerEl.innerHTML = `
    <button type="button" class="btn" id="btn-pl-cancel">Tutup</button>
    <button type="button" class="btn" id="btn-pl-copy">Salin Teks WA</button>
    <button type="button" class="btn btn-primary" id="btn-pl-print">Cetak / Simpan PDF</button>
  `;

  openModal({
    title: 'Share & Cetak Pricelist',
    body: bodyEl,
    footer: footerEl
  });

  footerEl.querySelector('#btn-pl-cancel').addEventListener('click', closeModal);
  footerEl.querySelector('#btn-pl-copy').addEventListener('click', async () => {
    const text = bodyEl.querySelector('#pl-preview-text').value;
    try {
      await navigator.clipboard.writeText(text);
      toast('Teks pricelist berhasil disalin! Siap paste ke WhatsApp.', 'success');
    } catch (_) {
      bodyEl.querySelector('#pl-preview-text').select();
      document.execCommand('copy');
      toast('Teks pricelist berhasil disalin!', 'success');
    }
  });

  footerEl.querySelector('#btn-pl-print').addEventListener('click', () => {
    const mode = bodyEl.querySelector('#pl-mode').value;
    const customName = bodyEl.querySelector('#pl-custom-title').value.trim() || namaToko;
    const activeItems = produkList.filter((p) => p.aktif !== false);

    const rowsHtml = activeItems
      .map((p, idx) => {
        const hp = getHargaSafe(p.id, periodeId);
        const margin = (Number(hp.harga_reseller) || 0) - (Number(p.hpp) || 0);
        return `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td><strong>${escapeHtml(p.nama)}</strong><br><small style="color:#666;">${escapeHtml(p.gramasi || '-')}</small></td>
            <td>${escapeHtml(p.sku)}</td>
            <td>${escapeHtml(p.kategori || '-')}</td>
            ${mode === 'internal' ? `<td style="text-align:right;">${formatRupiah(p.hpp)}</td>` : ''}
            <td style="text-align:right;">${formatRupiah(hp.harga_ecer)}</td>
            ${mode !== 'ecer' ? `<td style="text-align:right;">${formatRupiah(hp.harga_semi_grosir)}</td>` : ''}
            ${mode !== 'ecer' ? `<td style="text-align:right;"><strong>${formatRupiah(hp.harga_reseller)}</strong></td>` : ''}
            ${mode === 'internal' ? `<td style="text-align:right;">${formatRupiah(margin)}</td>` : ''}
          </tr>
        `;
      })
      .join('');

    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      toast('Izinkan popup browser untuk mencetak Pricelist.', 'warning');
      return;
    }
    win.document.write(`
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8" />
        <title>Pricelist — ${escapeHtml(customName)}</title>
        <style>
          body { font-family: Arial, sans-serif; color: #0f172a; padding: 24px; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #00a896; padding-bottom: 12px; margin-bottom: 18px; }
          h1 { margin: 0; font-size: 22px; color: #0b1e3b; }
          .sub { font-size: 12px; color: #475569; margin-top: 4px; }
          table { width: 100%; border-collapse: collapse; font-size: 13px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px 10px; }
          th { background: #e6f7f5; color: #0b1e3b; text-align: left; font-size: 11.5px; text-transform: uppercase; }
          .footer { margin-top: 20px; font-size: 11.5px; color: #64748b; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1>${escapeHtml(customName)}</h1>
            <div class="sub">${escapeHtml(tagline)}</div>
          </div>
          <div style="text-align:right;">
            <strong>DAFTAR HARGA (${mode === 'ecer' ? 'PELANGGAN' : mode === 'reseller' ? 'RESELLER' : 'INTERNAL'})</strong>
            <div class="sub">Periode: ${escapeHtml(periodeLabel)}</div>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:36px;text-align:center;">No</th>
              <th>Produk</th>
              <th>SKU</th>
              <th>Kategori</th>
              ${mode === 'internal' ? '<th style="text-align:right;">HPP</th>' : ''}
              <th style="text-align:right;">Harga Ecer</th>
              ${mode !== 'ecer' ? '<th style="text-align:right;">Semi-Grosir</th>' : ''}
              ${mode !== 'ecer' ? '<th style="text-align:right;">Harga Reseller</th>' : ''}
              ${mode === 'internal' ? '<th style="text-align:right;">Margin</th>' : ''}
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="footer">${escapeHtml(toko.footer_cetak || `Terima kasih telah berbelanja di ${customName}.`)}</div>
        <script>window.onload = () => { window.print(); };</script>
      </body>
      </html>
    `);
    win.document.close();
  });
}

function openProdukModal(produk = null, onSaved = () => {}) {
  const periodeId = getActivePeriodeId();
  const isEdit = Boolean(produk);
  const harga = isEdit
    ? getHargaSafe(produk.id, periodeId)
    : { harga_ecer: 0, harga_semi_grosir: 0, harga_reseller: 0 };

  let currentFotoUrl = isEdit ? produk.foto_url || '' : '';

  const formEl = document.createElement('form');
  formEl.id = 'form-produk';
  formEl.innerHTML = `
    <div class="form-grid">
      <div class="form-group">
        <label class="form-label" for="inp-sku">SKU *</label>
        <input id="inp-sku" class="input" type="text" required placeholder="PRN-NEW" value="${isEdit ? escapeHtml(produk.sku) : ''}" />
      </div>
      <div class="form-group">
        <label class="form-label" for="inp-kategori">Kategori *</label>
        <input id="inp-kategori" class="input" type="text" required placeholder="Hardtop / Paket Lebaran" value="${isEdit ? escapeHtml(produk.kategori || '') : ''}" />
      </div>
    </div>

    <div class="form-group">
      <label class="form-label" for="inp-nama">Nama Produk *</label>
      <input id="inp-nama" class="input" type="text" required placeholder="Hardtop Super" value="${isEdit ? escapeHtml(produk.nama) : ''}" />
    </div>

    <div class="form-grid">
      <div class="form-group">
        <label class="form-label" for="inp-gramasi">Gramasi / Kemasan</label>
        <input id="inp-gramasi" class="input" type="text" placeholder="@800gr" value="${isEdit ? escapeHtml(produk.gramasi || '') : ''}" />
      </div>
      <div class="form-group">
        <label class="form-label" for="inp-hpp">HPP (Rp) *</label>
        <input id="inp-hpp" class="input" type="number" min="0" step="100" required value="${isEdit ? Number(produk.hpp) || 0 : 0}" />
      </div>
    </div>

    <div style="margin: 8px 0 12px; padding: 12px; border-radius: var(--radius-md); background: var(--bg-surface-alt); border: 1px solid var(--border-color);">
      <div style="font-size: 12px; font-weight: 700; color: var(--text-secondary); margin-bottom: 8px;">
        Harga Jual Periode: ${escapeHtml(getPeriodeLabel(periodeId))}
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
            ? `<img src="${escapeHtml(currentFotoUrl)}" alt="Preview foto produk" style="width: 72px; height: 72px; object-fit: cover; border-radius: var(--radius-md); border: 1px solid var(--border-color);" />`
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
        <img src="${escapeHtml(currentFotoUrl)}" alt="Preview foto produk" style="width: 72px; height: 72px; object-fit: cover; border-radius: var(--radius-md); border: 1px solid var(--border-color);" />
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
  const posisiStok = getPosisiStok(periodeId);
  const stokMap = new Map(posisiStok.map((s) => [s.produk_id, s]));

  const totalSku = db.produk.length;
  const totalAktif = db.produk.filter((p) => p.aktif !== false).length;

  let totalMarginPct = 0;
  let countMargin = 0;
  for (const p of db.produk.filter((item) => item.aktif !== false)) {
    const hp = getHargaSafe(p.id, periodeId);
    if (hp.harga_reseller > 0) {
      totalMarginPct += ((hp.harga_reseller - (Number(p.hpp) || 0)) / hp.harga_reseller) * 100;
      countMargin += 1;
    }
  }
  const avgMarginPct = countMargin > 0 ? Math.round(totalMarginPct / countMargin) : 0;

  let filtered = db.produk.filter((p) => {
    const matchStatus =
      selectedStatus === 'semua' ||
      (selectedStatus === 'aktif' && p.aktif !== false) ||
      (selectedStatus === 'nonaktif' && p.aktif === false);
    const matchKategori = selectedKategori === 'semua' || p.kategori === selectedKategori;
    const q = searchQuery.toLowerCase();
    const matchQuery = !q || p.sku.toLowerCase().includes(q) || p.nama.toLowerCase().includes(q) || (p.kategori || '').toLowerCase().includes(q);
    return matchStatus && matchKategori && matchQuery;
  });

  filtered = [...filtered].sort((a, b) => {
    const hpA = getHargaSafe(a.id, periodeId).harga_reseller || 0;
    const hpB = getHargaSafe(b.id, periodeId).harga_reseller || 0;
    const stA = stokMap.get(a.id)?.stok_ready ?? 0;
    const stB = stokMap.get(b.id)?.stok_ready ?? 0;
    if (sortBy === 'harga_asc') return hpA - hpB;
    if (sortBy === 'harga_desc') return hpB - hpA;
    if (sortBy === 'stok_desc') return stB - stA;
    return (a.nama || '').localeCompare(b.nama || '');
  });

  container.innerHTML = `
    <div class="kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));">
      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--accent-soft); color: var(--accent); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
        </div>
        <div>
          <div class="kpi-label">Total SKU</div>
          <div class="kpi-value">${totalSku}</div>
          <div class="kpi-sub">Semua produk terdaftar</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--success-soft); color: var(--success); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
        </div>
        <div>
          <div class="kpi-label">SKU Aktif</div>
          <div class="kpi-value">${totalAktif}</div>
          <div class="kpi-sub">Siap ditransaksikan</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--info-soft); color: var(--info); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
        </div>
        <div>
          <div class="kpi-label">Kategori</div>
          <div class="kpi-value">${categories.length}</div>
          <div class="kpi-sub">Periode: ${escapeHtml(getPeriodeLabel(periodeId))}</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--warning-soft); color: var(--warning); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
        </div>
        <div>
          <div class="kpi-label">Rata-rata Margin</div>
          <div class="kpi-value">${avgMarginPct}%</div>
          <div class="kpi-sub">Harga reseller aktif</div>
        </div>
      </div>
    </div>

    <!-- SWITCHER TAMPILAN MODERN (TABEL / KARTU) -->
    <div class="no-print" style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin: 18px 0 14px;">
      <div style="display: inline-flex; padding: 4px; border-radius: 12px; background: var(--bg-surface-alt); border: 1px solid var(--border-color); gap: 4px;">
        <button type="button" class="btn btn-sm ${viewMode === 'table' ? 'btn-primary' : ''}" data-view="table" style="border: none; box-shadow: none;">
          Tampilan Tabel <span class="badge badge-neutral" style="margin-left: 4px; font-size: 10.5px;">${filtered.length}</span>
        </button>
        <button type="button" class="btn btn-sm ${viewMode === 'grid' ? 'btn-primary' : ''}" data-view="grid" style="border: none; box-shadow: none;">
          Tampilan Kartu <span class="badge badge-neutral" style="margin-left: 4px; font-size: 10.5px;">${filtered.length}</span>
        </button>
      </div>
      <div class="toolbar-group">
        <button id="btn-kat-print" class="btn btn-sm" type="button">Share / Cetak Pricelist</button>
        <button id="btn-kat-add" class="btn btn-primary btn-sm" type="button">+ Tambah Produk</button>
      </div>
    </div>

    <!-- KARTU UTAMA KATALOG PRODUK -->
    <section class="card" style="padding: 20px; border-radius: 16px; border: 1px solid var(--border-color); box-shadow: var(--shadow-sm);">
      <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 14px;">
        <div>
          <h3 class="card-title" style="font-size: 15.5px; margin: 0;">Daftar Katalog &amp; Harga Periode</h3>
          <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px;">
            Periode aktif: <strong>${escapeHtml(getPeriodeLabel(periodeId))}</strong> &middot; Menampilkan <strong>${filtered.length}</strong> produk
          </div>
        </div>
      </div>

      <div class="no-print" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px; border-radius: 12px; background: var(--bg-surface-alt); border: 1px solid var(--border-color); margin-bottom: 16px;">
        <input id="kat-search" class="input" type="search" placeholder="Cari SKU, nama produk, atau kategori..." value="${escapeHtml(searchQuery)}" style="font-size: 12.5px; padding: 6px 12px; flex: 1; min-width: 220px;" />
        <select id="kat-filter-kategori" class="select-compact" style="font-size: 12px;">
          <option value="semua">Semua Kategori</option>
          ${categories.map((c) => `<option value="${escapeHtml(c)}" ${selectedKategori === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
        </select>
        <select id="kat-filter-status" class="select-compact" style="font-size: 12px;">
          <option value="aktif" ${selectedStatus === 'aktif' ? 'selected' : ''}>Status: Aktif</option>
          <option value="nonaktif" ${selectedStatus === 'nonaktif' ? 'selected' : ''}>Status: Nonaktif</option>
          <option value="semua" ${selectedStatus === 'semua' ? 'selected' : ''}>Semua Status</option>
        </select>
        <select id="kat-sort" class="select-compact" style="font-size: 12px;">
          <option value="nama_asc" ${sortBy === 'nama_asc' ? 'selected' : ''}>Urut: Nama (A-Z)</option>
          <option value="harga_asc" ${sortBy === 'harga_asc' ? 'selected' : ''}>Urut: Harga Termurah</option>
          <option value="harga_desc" ${sortBy === 'harga_desc' ? 'selected' : ''}>Urut: Harga Termahal</option>
          <option value="stok_desc" ${sortBy === 'stok_desc' ? 'selected' : ''}>Urut: Stok Terbanyak</option>
        </select>
      </div>

      ${
        viewMode === 'table'
          ? `
      <div class="table-wrap" style="border: 1px solid var(--border-color); border-radius: 12px; overflow: hidden;">
        <table class="table" style="font-size: 12.5px; margin: 0;">
          <thead>
            <tr>
              <th>Produk</th>
              <th>SKU</th>
              <th>Kategori</th>
              <th class="num">Stok</th>
              <th class="num">HPP</th>
              <th class="num">Ecer</th>
              <th class="num">Semi-Grosir</th>
              <th class="num">Reseller</th>
              <th class="num">Margin</th>
              <th>Status</th>
              <th class="no-print" style="text-align: right;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${
              filtered.length === 0
                ? `<tr><td colspan="11" style="text-align: center; padding: 32px; color: var(--text-muted);">Tidak ada produk yang sesuai filter.</td></tr>`
                : filtered
                    .map((p) => {
                      const hp = getHargaSafe(p.id, periodeId);
                      const isAktif = p.aktif !== false;
                      const st = stokMap.get(p.id) || { stok_ready: 0, siap_jual: 0, stok_terpesan: 0 };
                      const stokReady = st.stok_ready;
                      const marginRp = (Number(hp.harga_reseller) || 0) - (Number(p.hpp) || 0);
                      const marginPct = hp.harga_reseller > 0 ? Math.round((marginRp / hp.harga_reseller) * 100) : 0;
                      const stokBadge = stokReady < 0 ? 'badge-danger' : stokReady === 0 ? 'badge-danger' : stokReady <= 10 ? 'badge-warning' : 'badge-success';
                      return `
                        <tr>
                          <td>
                            <div style="display: flex; align-items: center; gap: 10px;">
                              ${
                                p.foto_url
                                  ? `<img src="${escapeHtml(p.foto_url)}" alt="${escapeHtml(p.nama)}" style="width: 34px; height: 34px; flex-shrink: 0; object-fit: cover; border-radius: 8px; border: 1px solid var(--border-color);" />`
                                  : `<div style="width: 34px; height: 34px; flex-shrink: 0; border-radius: 8px; background: var(--accent-soft); color: var(--accent-text); font-weight: 800; font-size: 11px; display: flex; align-items: center; justify-content: center;">${escapeHtml((p.nama || 'JB').slice(0, 2).toUpperCase())}</div>`
                              }
                              <div>
                                <strong>${escapeHtml(p.nama)}</strong>
                                <div style="font-size: 11px; color: var(--text-muted);">${escapeHtml(p.gramasi || '-')}</div>
                              </div>
                            </div>
                          </td>
                          <td><code>${escapeHtml(p.sku)}</code></td>
                          <td><span class="badge badge-neutral">${escapeHtml(p.kategori || '-')}</span></td>
                          <td class="num" title="Gudang: ${st.siap_jual} | PO: ${st.stok_terpesan}"><span class="badge ${stokBadge}">${stokReady} pcs</span></td>
                          <td class="num">${formatRupiah(p.hpp)}</td>
                          <td class="num">${formatRupiah(hp.harga_ecer)}</td>
                          <td class="num">${formatRupiah(hp.harga_semi_grosir)}</td>
                          <td class="num"><strong>${formatRupiah(hp.harga_reseller)}</strong></td>
                          <td class="num" style="color: ${marginRp >= 0 ? 'var(--success)' : 'var(--danger)'}; font-weight: 600;">
                            ${formatRupiah(marginRp)} <span style="font-size: 10.5px;">(${marginPct}%)</span>
                          </td>
                          <td><span class="badge ${isAktif ? 'badge-success' : 'badge-neutral'}">${isAktif ? 'Aktif' : 'Nonaktif'}</span></td>
                          <td class="no-print" style="text-align: right; white-space: nowrap;">
                            <button type="button" class="btn btn-sm" data-action="edit" data-id="${p.id}">Edit</button>
                            <button type="button" class="btn btn-sm" data-action="toggle" data-id="${p.id}">${isAktif ? 'Nonaktif' : 'Aktifkan'}</button>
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
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(225px, 1fr)); gap: 14px;">
        ${
          filtered.length === 0
            ? `<div style="grid-column: 1 / -1; text-align: center; padding: 32px; color: var(--text-muted);">Tidak ada produk yang sesuai filter.</div>`
            : filtered
                .map((p) => {
                  const hp = getHargaSafe(p.id, periodeId);
                  const isAktif = p.aktif !== false;
                  const st = stokMap.get(p.id) || { stok_ready: 0, siap_jual: 0, stok_terpesan: 0 };
                  const stokReady = st.stok_ready;
                  const stokBadge = stokReady <= 0 ? 'badge-danger' : stokReady <= 10 ? 'badge-warning' : 'badge-success';
                  return `
                    <div class="card" style="padding: 12px; display: flex; flex-direction: column; gap: 10px;">
                      <div style="position: relative; aspect-ratio: 4/3; border-radius: var(--radius-md); overflow: hidden; background: var(--accent-soft); display: flex; align-items: center; justify-content: center;">
                        ${
                          p.foto_url
                            ? `<img src="${escapeHtml(p.foto_url)}" alt="${escapeHtml(p.nama)}" style="width: 100%; height: 100%; object-fit: cover;" />`
                            : `<span style="font-size: 24px; font-weight: 800; color: var(--accent-text);">${escapeHtml((p.nama || 'JB').slice(0, 2).toUpperCase())}</span>`
                        }
                        <span class="badge ${stokBadge}" style="position: absolute; top: 8px; right: 8px;" title="Gudang: ${st.siap_jual} | PO: ${st.stok_terpesan}">${stokReady} pcs</span>
                      </div>
                      <div>
                        <div style="font-size: 11px; color: var(--text-muted);">${escapeHtml(p.sku)} · ${escapeHtml(p.kategori || '-')}</div>
                        <div style="font-weight: 700; font-size: 13.5px; margin-top: 2px;">${escapeHtml(p.nama)}</div>
                        <div style="font-size: 12px; color: var(--text-secondary); margin-top: 6px; display: flex; flex-direction: column; gap: 2px;">
                          <div style="display: flex; justify-content: space-between;"><span>Ecer:</span><strong>${formatRupiah(hp.harga_ecer)}</strong></div>
                          <div style="display: flex; justify-content: space-between;"><span>Semi-Grosir:</span><strong>${formatRupiah(hp.harga_semi_grosir)}</strong></div>
                          <div style="display: flex; justify-content: space-between;"><span>Reseller:</span><strong style="color: var(--accent-text);">${formatRupiah(hp.harga_reseller)}</strong></div>
                        </div>
                      </div>
                      <div class="no-print" style="display: flex; gap: 6px; margin-top: auto;">
                        <button type="button" class="btn btn-sm" style="flex: 1;" data-action="edit" data-id="${p.id}">Edit</button>
                        <button type="button" class="btn btn-sm" data-action="toggle" data-id="${p.id}">${isAktif ? 'Nonaktif' : 'Aktifkan'}</button>
                      </div>
                    </div>
                  `;
                })
                .join('')
        }
      </div>
      `
      }
    </section>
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
  container.querySelector('#kat-sort').addEventListener('change', (e) => {
    sortBy = e.target.value;
    render(container);
  });
  container.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewMode = btn.dataset.view;
      render(container);
    });
  });

  container.querySelector('#btn-kat-print').addEventListener('click', () => openSharePricelistModal(filtered, periodeId));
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
