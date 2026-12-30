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

/**
 * Modal Share / Cetak Pricelist (Aman: Bisa sembunyikan HPP & Margin)
 */
function openSharePricelistModal(produkList, periodeId) {
  const toko = getPengaturanToko() || {};
  const namaToko = toko.nama_toko || 'janbo_btg';
  const tagline = toko.tagline || 'POS & Distribution Hub';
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
      <input id="pl-custom-title" class="input" type="text" value="${escapeHtml(namaToko)}" placeholder="Contoh: Kurma Berkah / Toko Anda" />
      <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">
        Kosongkan atau ubah jika ingin membagikan daftar harga dengan nama berbeda.
      </div>
    </div>

    <div class="form-group" style="margin-bottom: 0;">
      <label class="form-label" for="pl-preview-text">Pratinjau Teks WhatsApp (Siap Salin)</label>
      <textarea id="pl-preview-text" class="input" rows="8" readonly style="font-family: monospace; font-size: 12px; line-height: 1.5; resize: vertical;"></textarea>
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
        const hp = getHargaPeriode(p.id, periodeId);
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
    <button type="button" class="btn" id="btn-pl-copy">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 14px; height: 14px;"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
      Salin Teks WA
    </button>
    <button type="button" class="btn btn-primary" id="btn-pl-print">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 14px; height: 14px;"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
      Cetak / Simpan PDF
    </button>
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
        const hp = getHargaPeriode(p.id, periodeId);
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
          body { font-family: Arial, sans-serif; color: #1c1917; padding: 24px; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #d97706; padding-bottom: 12px; margin-bottom: 18px; }
          h1 { margin: 0; font-size: 22px; color: #1c1917; }
          .sub { font-size: 12px; color: #57534e; margin-top: 4px; }
          table { width: 100%; border-collapse: collapse; font-size: 13px; }
          th, td { border: 1px solid #d6d3d1; padding: 8px 10px; }
          th { background: #fef3c7; text-align: left; font-size: 11.5px; text-transform: uppercase; }
          .footer { margin-top: 20px; font-size: 11.5px; color: #78716c; text-align: center; }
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
    ? getHargaPeriode(produk.id, periodeId)
    : { harga_ecer: 0, harga_semi_grosir: 0, harga_reseller: 0 };

  let currentFotoUrl = isEdit ? produk.foto_url || '' : '';

  const formEl = document.createElement('form');
  formEl.id = 'form-produk';
  formEl.innerHTML = `
    <div class="form-grid">
      <div class="form-group">
        <label class="form-label" for="inp-sku">SKU *</label>
        <input id="inp-sku" class="input" type="text" required placeholder="JB-KRM-03" value="${isEdit ? escapeHtml(produk.sku) : ''}" />
      </div>
      <div class="form-group">
        <label class="form-label" for="inp-kategori">Kategori *</label>
        <input id="inp-kategori" class="input" type="text" required placeholder="Kurma / Kue Kering" value="${isEdit ? escapeHtml(produk.kategori || '') : ''}" />
      </div>
    </div>

    <div class="form-group">
      <label class="form-label" for="inp-nama">Nama Produk *</label>
      <input id="inp-nama" class="input" type="text" required placeholder="Kurma Ajwa 500g" value="${isEdit ? escapeHtml(produk.nama) : ''}" />
    </div>

    <div class="form-grid">
      <div class="form-group">
        <label class="form-label" for="inp-gramasi">Gramasi / Kemasan</label>
        <input id="inp-gramasi" class="input" type="text" placeholder="500g / 1 Toples" value="${isEdit ? escapeHtml(produk.gramasi || '') : ''}" />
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
  const stokMap = new Map(posisiStok.map((s) => [s.produk_id, s.siap_jual]));

  const totalSku = db.produk.length;
  const totalAktif = db.produk.filter((p) => p.aktif !== false).length;

  let totalMarginPct = 0;
  let countMargin = 0;
  for (const p of db.produk.filter((item) => item.aktif !== false)) {
    const hp = getHargaPeriode(p.id, periodeId);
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
    const hpA = getHargaPeriode(a.id, periodeId).harga_reseller || 0;
    const hpB = getHargaPeriode(b.id, periodeId).harga_reseller || 0;
    const stA = stokMap.get(a.id) ?? 0;
    const stB = stokMap.get(b.id) ?? 0;
    if (sortBy === 'harga_asc') return hpA - hpB;
    if (sortBy === 'harga_desc') return hpB - hpA;
    if (sortBy === 'stok_desc') return stB - stA;
    return (a.nama || '').localeCompare(b.nama || '');
  });

  container.innerHTML = `
    <div class="kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));">
      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, var(--accent-soft), rgba(245,158,11,0.28)); color: var(--accent); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.5);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
        </div>
        <div>
          <div class="kpi-label" style="font-size: 11px;">Total SKU</div>
          <div class="kpi-value" style="font-size: 20px; margin-top: 2px;">${totalSku}</div>
          <div class="kpi-sub" style="font-size: 11px; margin-top: 1px;">Semua produk terdaftar</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, var(--success-soft), rgba(16,185,129,0.28)); color: var(--success); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.5);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
        </div>
        <div>
          <div class="kpi-label" style="font-size: 11px;">SKU Aktif</div>
          <div class="kpi-value" style="font-size: 20px; margin-top: 2px;">${totalAktif}</div>
          <div class="kpi-sub" style="font-size: 11px; margin-top: 1px;">Siap ditransaksikan</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, var(--info-soft), rgba(56,189,248,0.28)); color: var(--info); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.5);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
        </div>
        <div>
          <div class="kpi-label" style="font-size: 11px;">Kategori</div>
          <div class="kpi-value" style="font-size: 20px; margin-top: 2px;">${categories.length}</div>
          <div class="kpi-sub" style="font-size: 11px; margin-top: 1px;">Periode: ${escapeHtml(getPeriodeLabel(periodeId))}</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, var(--warning-soft), rgba(245,158,11,0.28)); color: var(--warning); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.5);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
        </div>
        <div>
          <div class="kpi-label" style="font-size: 11px;">Rata-rata Margin</div>
          <div class="kpi-value" style="font-size: 20px; margin-top: 2px;">${avgMarginPct}%</div>
          <div class="kpi-sub" style="font-size: 11px; margin-top: 1px;">Harga reseller aktif</div>
        </div>
      </div>
    </div>

    <div class="card" style="padding: 16px;">
      <div class="toolbar no-print" style="flex-direction: column; align-items: stretch; gap: 12px; padding-bottom: 14px; border-bottom: 1px solid var(--border-color); margin-bottom: 14px;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
          <div style="position: relative; flex: 1; min-width: 240px; max-width: 380px;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="position: absolute; left: 10px; top: 50%; transform: translateY(-50%); width: 15px; height: 15px; color: var(--text-muted); pointer-events: none;"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input id="kat-search" class="input" type="search" placeholder="Cari SKU, nama produk, atau kategori..." value="${escapeHtml(searchQuery)}" style="padding-left: 34px; font-size: 13px;" />
          </div>
          <div class="toolbar-group">
            <div style="display: inline-flex; border: 1px solid var(--border-strong); border-radius: var(--radius-md); overflow: hidden; background: var(--bg-surface-alt);">
              <button type="button" class="btn btn-sm ${viewMode === 'table' ? 'btn-primary' : ''}" data-view="table" style="border: none; border-radius: 0; font-size: 12px; gap: 5px;">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 14px; height: 14px;"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
                Tabel
              </button>
              <button type="button" class="btn btn-sm ${viewMode === 'grid' ? 'btn-primary' : ''}" data-view="grid" style="border: none; border-radius: 0; font-size: 12px; gap: 5px;">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 14px; height: 14px;"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
                Kartu
              </button>
            </div>
            <button id="btn-kat-print" class="btn btn-sm" type="button" style="font-size: 12px; gap: 6px; padding: 7px 12px;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 14px; height: 14px;"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
              Share / Cetak Pricelist
            </button>
            <button id="btn-kat-add" class="btn btn-primary btn-sm" type="button" style="font-size: 12px; gap: 6px; padding: 7px 14px;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="width: 14px; height: 14px;"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              Tambah Produk
            </button>
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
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
          <span style="margin-left: auto; font-size: 12px; color: var(--text-muted);">
            Menampilkan <strong>${filtered.length}</strong> produk
          </span>
        </div>
      </div>

      ${
        viewMode === 'table'
          ? `
      <div class="table-wrap">
        <table class="table" style="font-size: 12.5px;">
          <thead>
            <tr>
              <th style="font-size: 11px; padding: 9px 10px;">Produk</th>
              <th style="white-space: nowrap; font-size: 11px; padding: 9px 8px;">SKU</th>
              <th style="white-space: nowrap; font-size: 11px; padding: 9px 8px;">Kategori</th>
              <th class="num" style="font-size: 11px; padding: 9px 8px;">Stok</th>
              <th class="num" style="font-size: 11px; padding: 9px 8px;">HPP</th>
              <th class="num" style="font-size: 11px; padding: 9px 8px;">Ecer</th>
              <th class="num" style="font-size: 11px; padding: 9px 8px;">Semi-Grosir</th>
              <th class="num" style="font-size: 11px; padding: 9px 8px;">Reseller</th>
              <th class="num" style="font-size: 11px; padding: 9px 8px;">Margin</th>
              <th style="white-space: nowrap; font-size: 11px; padding: 9px 8px;">Status</th>
              <th class="no-print" style="text-align: right; white-space: nowrap; font-size: 11px; padding: 9px 10px;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${
              filtered.length === 0
                ? `<tr><td colspan="11" style="text-align: center; padding: 32px; color: var(--text-muted);">Tidak ada produk yang sesuai filter.</td></tr>`
                : filtered
                    .map((p) => {
                      const hp = getHargaPeriode(p.id, periodeId);
                      const isAktif = p.aktif !== false;
                      const siapJual = stokMap.get(p.id) ?? 0;
                      const marginRp = (Number(hp.harga_reseller) || 0) - (Number(p.hpp) || 0);
                      const marginPct = hp.harga_reseller > 0 ? Math.round((marginRp / hp.harga_reseller) * 100) : 0;
                      const stokBadge = siapJual <= 0 ? 'badge-danger' : siapJual <= 10 ? 'badge-warning' : 'badge-success';
                      return `
                        <tr>
                          <td style="white-space: nowrap; padding: 10px;">
                            <div style="display: flex; align-items: center; gap: 10px;">
                              ${
                                p.foto_url
                                  ? `<img src="${escapeHtml(p.foto_url)}" alt="${escapeHtml(p.nama)}" style="width: 36px; height: 36px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border-color); flex-shrink: 0;" />`
                                  : `<div style="width: 36px; height: 36px; border-radius: 8px; background: linear-gradient(135deg, var(--accent-soft), rgba(245,158,11,0.32)); color: var(--accent-text); font-weight: 800; font-size: 11px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.5);">${escapeHtml((p.nama || 'JB').slice(0, 2).toUpperCase())}</div>`
                              }
                              <div>
                                <div style="font-weight: 600; font-size: 12.5px; color: var(--text-primary);">${escapeHtml(p.nama)}</div>
                                <div style="font-size: 11px; color: var(--text-muted);">${escapeHtml(p.gramasi || '-')}</div>
                              </div>
                            </div>
                          </td>
                          <td style="white-space: nowrap; padding: 10px 8px;">
                            <code style="padding: 2px 6px; border-radius: 5px; background: var(--bg-surface-alt); border: 1px solid var(--border-color); font-size: 11px; font-weight: 600;">${escapeHtml(p.sku)}</code>
                          </td>
                          <td style="white-space: nowrap; padding: 10px 8px;">
                            <span class="badge badge-neutral" style="font-size: 11px;">${escapeHtml(p.kategori || '-')}</span>
                          </td>
                          <td class="num" style="padding: 10px 8px;"><span class="badge ${stokBadge}" style="font-size: 11px;">${siapJual} pcs</span></td>
                          <td class="num" style="padding: 10px 8px; color: var(--text-secondary);">${formatRupiah(p.hpp)}</td>
                          <td class="num" style="padding: 10px 8px;">${formatRupiah(hp.harga_ecer)}</td>
                          <td class="num" style="padding: 10px 8px; color: var(--text-secondary);">${formatRupiah(hp.harga_semi_grosir)}</td>
                          <td class="num" style="padding: 10px 8px;"><strong style="color: var(--text-primary);">${formatRupiah(hp.harga_reseller)}</strong></td>
                          <td class="num" style="padding: 10px 8px; color: ${marginRp >= 0 ? 'var(--success)' : 'var(--danger)'}; font-weight: 600;">
                            ${formatRupiah(marginRp)} <span style="font-size: 10.5px; font-weight: 500; opacity: 0.9;">(${marginPct}%)</span>
                          </td>
                          <td style="white-space: nowrap; padding: 10px 8px;">
                            <span class="badge ${isAktif ? 'badge-success' : 'badge-neutral'}" style="font-size: 11px;">${isAktif ? 'Aktif' : 'Nonaktif'}</span>
                          </td>
                          <td class="no-print" style="text-align: right; white-space: nowrap; padding: 10px;">
                            <div style="display: inline-flex; gap: 6px;">
                              <button type="button" class="btn btn-sm" data-action="edit" data-id="${p.id}" title="Edit produk" style="padding: 5px 8px; gap: 4px; font-size: 11.5px;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 13px; height: 13px;"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                Edit
                              </button>
                              <button type="button" class="btn btn-sm" data-action="toggle" data-id="${p.id}" title="${isAktif ? 'Nonaktifkan produk' : 'Aktifkan produk'}" style="padding: 5px 8px; font-size: 11.5px; color: ${isAktif ? 'var(--text-secondary)' : 'var(--success)'};">
                                ${isAktif ? 'Nonaktif' : 'Aktifkan'}
                              </button>
                            </div>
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
            ? `<div style="grid-column: 1 / -1; text-align: center; padding: 28px; color: var(--text-muted);">Tidak ada produk yang sesuai filter.</div>`
            : filtered
                .map((p) => {
                  const hp = getHargaPeriode(p.id, periodeId);
                  const isAktif = p.aktif !== false;
                  const siapJual = stokMap.get(p.id) ?? 0;
                  const stokBadge = siapJual <= 0 ? 'badge-danger' : siapJual <= 10 ? 'badge-warning' : 'badge-success';
                  return `
                    <div class="card" style="padding: 12px; display: flex; flex-direction: column; gap: 10px; background: linear-gradient(145deg, var(--bg-surface) 0%, var(--bg-surface-alt) 100%); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1px solid var(--border-color); box-shadow: 0 6px 20px rgba(0,0,0,0.06), inset 0 1px 0 rgba(255,255,255,0.45); transition: transform 180ms ease, box-shadow 180ms ease;">
                      <div style="position: relative; aspect-ratio: 4/3; border-radius: var(--radius-md); overflow: hidden; background: linear-gradient(135deg, var(--accent-soft), rgba(245,158,11,0.22)); display: flex; align-items: center; justify-content: center; box-shadow: inset 0 1px 0 rgba(255,255,255,0.5);">
                        ${
                          p.foto_url
                            ? `<img src="${escapeHtml(p.foto_url)}" alt="${escapeHtml(p.nama)}" style="width: 100%; height: 100%; object-fit: cover;" />`
                            : `<span style="font-size: 24px; font-weight: 800; color: var(--accent-text);">${escapeHtml((p.nama || 'JB').slice(0, 2).toUpperCase())}</span>`
                        }
                        <span class="badge ${stokBadge}" style="position: absolute; top: 8px; right: 8px; font-size: 11px; backdrop-filter: blur(6px);">${siapJual} pcs</span>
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
                        <button type="button" class="btn btn-sm" style="flex: 1; font-size: 12px;" data-action="edit" data-id="${p.id}">Edit</button>
                        <button type="button" class="btn btn-sm" style="font-size: 12px;" data-action="toggle" data-id="${p.id}">${isAktif ? 'Nonaktif' : 'Aktifkan'}</button>
                      </div>
                    </div>
                  `;
                })
                .join('')
        }
      </div>
      `
      }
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
