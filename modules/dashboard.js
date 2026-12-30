/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   modules/dashboard.js (Dashboard Eksekutif, Tren Multi-Periode & Aksi Cepat)
   ========================================================================== */

import {
  db,
  getActivePeriodeId,
  getActivePeriodeConfig,
  getPosisiStok,
  getRingkasanKas,
  getPiutangNota,
  formatRupiah,
  formatOpex,
  formatTanggal
} from '../assets/store.js';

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

const MUTASI_META = {
  Stok_Masuk: { label: 'Stok Masuk', badge: 'badge-success', sign: '+' },
  Cacat: { label: 'Cacat / Rusak', badge: 'badge-danger', sign: '−' },
  Titip_Toko: { label: 'Titip Toko', badge: 'badge-info', sign: '−' },
  Retur_Toko: { label: 'Retur Toko', badge: 'badge-success', sign: '+' },
  Terjual_Toko: { label: 'Terjual Toko', badge: 'badge-warning', sign: '−' },
  Terjual: { label: 'Terjual', badge: 'badge-warning', sign: '−' },
  retur_supplier: { label: 'Retur Supplier', badge: 'badge-danger', sign: '−' }
};

export async function render(container, ctx = {}) {
  const navigate = typeof ctx.navigate === 'function' ? ctx.navigate : () => {};
  const periodeId = getActivePeriodeId();
  const cfg = getActivePeriodeConfig(periodeId);

  const posisi = getPosisiStok(periodeId);
  const kas = getRingkasanKas(periodeId);
  const piutang = getPiutangNota(periodeId);

  const totalSiapJual = posisi.reduce((a, r) => a + r.siap_jual, 0);
  const totalTerpesan = posisi.reduce((a, r) => a + r.stok_terpesan, 0);
  const totalReady = posisi.reduce((a, r) => a + r.stok_ready, 0);
  const totalDititip = posisi.reduce((a, r) => a + r.dititip, 0);

  const peringatanStok = posisi
    .filter((r) => r.aktif !== false && r.stok_ready <= 10)
    .sort((a, b) => a.stok_ready - b.stok_ready)
    .slice(0, 6);

  const mutasiTerbaru = (db.mutasi_stok || [])
    .filter((m) => m.periode_id === periodeId)
    .slice(0, 5);

  const snapshots = [...(db.tutup_musim_snapshot || [])];
  const maxOmzet = Math.max(
    1,
    ...snapshots.map((s) => Number(s.omzet) || 0)
  );

  const totalOmzetHist = snapshots.reduce((a, s) => a + (Number(s.omzet) || 0), 0);
  const totalLabaHist = snapshots.reduce((a, s) => a + (Number(s.laba_kotor) || 0), 0);
  const totalQtyHist = snapshots.reduce((a, s) => a + (Number(s.total_qty) || 0), 0);
  const marginHistPct = totalOmzetHist > 0 ? ((totalLabaHist / totalOmzetHist) * 100).toFixed(1) : '0.0';

  container.innerHTML = `
    <!-- Strip KPI Utama Periode Aktif -->
    <div class="kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));">
      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--success-soft); color: var(--success); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
        </div>
        <div>
          <div class="kpi-label">Stok Ready</div>
          <div class="kpi-value">${totalReady} pcs</div>
          <div class="kpi-sub">Gudang ${totalSiapJual} &minus; PO ${totalTerpesan}</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--info-soft); color: var(--info); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
        </div>
        <div>
          <div class="kpi-label">Dititip di Toko</div>
          <div class="kpi-value">${totalDititip} pcs</div>
          <div class="kpi-sub">Target sweep: ${escapeHtml(cfg.target_sweep || 'H-15')}</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--accent-soft); color: var(--accent); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
        </div>
        <div>
          <div class="kpi-label">Saldo Kas</div>
          <div class="kpi-value">${formatRupiah(kas.saldoAkhir)}</div>
          <div class="kpi-sub">Masuk ${formatRupiah(kas.totalMasuk)}</div>
        </div>
      </div>

      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px; padding: 14px 16px;">
        <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--warning-soft); color: var(--warning); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 20px; height: 20px;"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/></svg>
        </div>
        <div>
          <div class="kpi-label">Piutang Nota</div>
          <div class="kpi-value">${formatRupiah(piutang.sisaPiutang)}</div>
          <div class="kpi-sub">${piutang.jumlahNota} nota periode ini</div>
        </div>
      </div>
    </div>

    <!-- Aksi Cepat -->
    <div class="card no-print" style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 14px 16px;">
      <div>
        <div style="font-weight: 700; font-size: 13.5px;">Aksi Cepat Operasional — ${escapeHtml(getPeriodeLabel(periodeId))}</div>
        <div style="font-size: 12px; color: var(--text-muted);">
          Cashback: ${escapeHtml(cfg.nominal_cashback ? formatRupiah(cfg.nominal_cashback) : 'Rp50.000')} / ${cfg.ambang_cashback_pcs || 35} pcs · Tutup Gudang: ${escapeHtml(cfg.target_tutup || 'H-10')} (Pay-As-Sold)
        </div>
      </div>
      <div class="toolbar-group">
        <button type="button" class="btn btn-sm" data-go="stok">+ Mutasi Stok</button>
        <button type="button" class="btn btn-sm" data-go="rekap-order">+ Rekap Order</button>
        <button type="button" class="btn btn-sm" data-go="konsinyasi">Konsinyasi</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-dash-print">Cetak Ringkasan</button>
      </div>
    </div>

    <!-- Grid Analitik 2 Kolom -->
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px;">
      <!-- Panel Peringatan Stok & Menunggu Kloter -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Peringatan Stok &amp; Menunggu Kloter</h3>
          <button type="button" class="btn btn-sm no-print" data-go="stok">Lihat Stok</button>
        </div>
        <div class="table-wrap">
          <table class="table" style="font-size: 12.5px;">
            <thead>
              <tr>
                <th>Produk</th>
                <th class="num">Gudang</th>
                <th class="num">PO</th>
                <th class="num">Ready</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${
                peringatanStok.length === 0
                  ? `<tr><td colspan="5" style="text-align: center; padding: 20px; color: var(--text-muted);">Semua stok aktif dalam kondisi aman.</td></tr>`
                  : peringatanStok
                      .map((r) => {
                        const isKloter = r.stok_ready < 0;
                        const badge = isKloter ? 'badge-danger' : 'badge-warning';
                        const label = isKloter ? 'menunggu_kloter' : r.stok_ready === 0 ? 'Habis' : 'Menipis';
                        return `
                          <tr>
                            <td><strong>${escapeHtml(r.nama)}</strong><div style="font-size:11px;color:var(--text-muted);">${escapeHtml(r.sku)}</div></td>
                            <td class="num">${r.siap_jual}</td>
                            <td class="num">${r.stok_terpesan}</td>
                            <td class="num"><strong>${r.stok_ready}</strong></td>
                            <td><span class="badge ${badge}">${label}</span></td>
                          </tr>
                        `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Panel 5 Mutasi Terbaru -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">5 Mutasi Stok Terbaru</h3>
          <button type="button" class="btn btn-sm no-print" data-go="stok">Riwayat</button>
        </div>
        <div class="table-wrap">
          <table class="table" style="font-size: 12.5px;">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Produk</th>
                <th>Jenis</th>
                <th class="num">Qty</th>
              </tr>
            </thead>
            <tbody>
              ${
                mutasiTerbaru.length === 0
                  ? `<tr><td colspan="4" style="text-align: center; padding: 20px; color: var(--text-muted);">Belum ada mutasi pada periode ini.</td></tr>`
                  : mutasiTerbaru
                      .map((m) => {
                        const p = getProdukById(m.produk_id);
                        const meta = MUTASI_META[m.jenis_mutasi] || { label: m.jenis_mutasi, badge: 'badge-neutral', sign: '' };
                        return `
                          <tr>
                            <td style="white-space: nowrap;">${escapeHtml(formatTanggal(m.created_at))}</td>
                            <td><strong>${escapeHtml(p?.nama || m.produk_id)}</strong></td>
                            <td><span class="badge ${meta.badge}">${escapeHtml(meta.label)}</span></td>
                            <td class="num"><strong>${meta.sign}${Number(m.qty) || 0}</strong></td>
                          </tr>
                        `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Perbandingan Multi-Periode (Audit 2024-2026) -->
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Perbandingan Kinerja Multi-Periode (Snapshot Resmi)</h3>
          <div style="font-size: 12px; color: var(--text-muted);">
            Akumulasi: <strong>${totalQtyHist.toLocaleString('id-ID')} pcs</strong> · Omzet <strong>${formatRupiah(totalOmzetHist)}</strong> · Laba Kotor <strong>${formatRupiah(totalLabaHist)}</strong> (${marginHistPct}%)
          </div>
        </div>
        <button type="button" class="btn btn-sm no-print" data-go="arsip">Kelola Arsip</button>
      </div>

      <!-- Grafik Batang Sederhana Omzet per Periode -->
      <div style="display: flex; flex-direction: column; gap: 10px; margin-bottom: 16px;">
        ${snapshots
          .map((s) => {
            const pct = Math.max(4, Math.round(((Number(s.omzet) || 0) / maxOmzet) * 100));
            return `
              <div style="display: grid; grid-template-columns: 120px 1fr 120px; gap: 10px; align-items: center; font-size: 12.5px;">
                <strong>${escapeHtml(s.label || s.periode_id)}</strong>
                <div style="height: 12px; border-radius: 999px; background: var(--bg-surface-alt); overflow: hidden;">
                  <div style="width: ${pct}%; height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--accent), #f59e0b);"></div>
                </div>
                <span style="text-align: right; font-variant-numeric: tabular-nums;">${formatRupiah(s.omzet)}</span>
              </div>
            `;
          })
          .join('')}
      </div>

      <div class="table-wrap">
        <table class="table" style="font-size: 12.5px;">
          <thead>
            <tr>
              <th>Periode</th>
              <th class="num">Qty Terjual</th>
              <th class="num">Omzet Bersih</th>
              <th class="num">Laba Kotor</th>
              <th class="num">OPEX</th>
              <th class="num">Margin %</th>
              <th>Catatan</th>
            </tr>
          </thead>
          <tbody>
            ${
              snapshots.length === 0
                ? `<tr><td colspan="7" style="text-align: center; padding: 20px; color: var(--text-muted);">Belum ada snapshot periode tersimpan.</td></tr>`
                : snapshots
                    .map((s) => {
                      const omzet = Number(s.omzet) || 0;
                      const laba = Number(s.laba_kotor) || 0;
                      const margin = omzet > 0 ? ((laba / omzet) * 100).toFixed(1) + '%' : '0.0%';
                      return `
                        <tr>
                          <td><strong>${escapeHtml(s.label || s.periode_id)}</strong></td>
                          <td class="num">${(Number(s.total_qty) || 0).toLocaleString('id-ID')} pcs</td>
                          <td class="num">${formatRupiah(omzet)}</td>
                          <td class="num"><strong>${formatRupiah(laba)}</strong></td>
                          <td class="num" style="color: var(--text-muted);">${escapeHtml(formatOpex(s.total_opex))}</td>
                          <td class="num">${margin}</td>
                          <td style="color: var(--text-secondary);">${escapeHtml(s.catatan || '-')}</td>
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

  container.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.go;
      window.location.hash = `#${target}`;
      navigate(target);
    });
  });

  container.querySelector('#btn-dash-print')?.addEventListener('click', () => window.print());
}
