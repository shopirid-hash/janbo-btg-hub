// ... existing code ...
let filterKondisi = 'semua'; // 'semua' | 'aman' | 'menipis' | 'habis'
let filterDateFrom = '';
let filterDateTo = '';
let targetStokAman = 20; // Default target stok aman per SKU untuk hitung restock supplier

const MUTASI_LABEL = {
// ... existing code ...
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
 * Modal Rekomendasi Pesan ke Supplier (otomatis hitung berdasarkan Target & PO Terbuka)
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

    bodyEl.querySelector('#rst-tbody').innerHTML = rowsHtml || `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);">Belum ada produk aktif.</td></tr>`;

    const lines = [
      `*ORDER RESTOCK SUPPLIER — ${escapeHtml(getPeriodeLabel(periodeId)).toUpperCase()}*`,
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
// ... existing code ...
export async function render(container) {
  const periodeId = getActivePeriodeId();
  const posisi = getPosisiStok(periodeId);
  const poMap = getPoTerbukaMap(periodeId);

  const totalSiapJual = posisi.reduce((a, r) => a + r.siap_jual, 0);
// ... existing code ...
          <div class="toolbar-group">
            <button id="btn-stok-restock" class="btn btn-sm" type="button" style="font-size: 12px; gap: 6px; padding: 7px 12px;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 14px; height: 14px;"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
              Hitung Restock
            </button>
            <button id="btn-stok-print" class="btn btn-sm" type="button" style="font-size: 12px; gap: 6px; padding: 7px 12px;">
// ... existing code ...
  container.querySelector('#btn-stok-restock').addEventListener('click', () => openRestockModal(posisi, poMap, periodeId));
  container.querySelector('#btn-stok-print').addEventListener('click', () => window.print());
  container.querySelector('#btn-stok-add').addEventListener('click', () => openMutasiModal(() => render(container)));
}
