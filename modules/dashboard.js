/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   modules/dashboard.js (Dashboard Eksekutif V66 Style & Audit 2024-2026)
   ========================================================================== */

import {
  db,
  getActivePeriodeId,
  getActivePeriodeConfig,
  getPosisiStok,
  getRingkasanKas,
  getPiutangNota,
  escapeHtml,
  formatRupiah,
  formatOpex,
  formatTanggal
} from '../assets/store.js';

let activeDashTab = 'semua'; // 'semua' | 'operasional' | 'audit'

function getPeriodeLabel(periodeId) {
  const p = (db.periode || []).find((item) => item.id === periodeId);
  return p ? p.nama : periodeId;
}

function getProdukById(id) {
  return (db.produk || []).find((p) => p.id === id);
}

/**
 * Guard pembagian nol (#DIV/0!) untuk perhitungan margin & persentase.
 */
function safePct(numerator, denominator) {
  const num = Number(numerator) || 0;
  const den = Number(denominator) || 0;
  if (den <= 0) return '0.0%';
  return `${((num / den) * 100).toFixed(1)}%`;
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
  const totalKloter = posisi.filter((r) => r.aktif !== false && r.stok_ready < 0).length;

  const peringatanStok = posisi
    .filter((r) => r.aktif !== false && r.stok_ready <= 10)
    .sort((a, b) => a.stok_ready - b.stok_ready)
    .slice(0, 6);

  const mutasiTerbaru = (db.mutasi_stok || [])
    .filter((m) => m.periode_id === periodeId)
    .slice(0, 5);

  const snapshots = [...(db.tutup_musim_snapshot || [])];
  const maxOmzet = Math.max(1, ...snapshots.map((s) => Number(s.omzet) || 0));

  const totalOmzetHist = snapshots.reduce((a, s) => a + (Number(s.omzet) || 0), 0);
  const totalLabaHist = snapshots.reduce((a, s) => a + (Number(s.laba_kotor) || 0), 0);
  const totalQtyHist = snapshots.reduce((a, s) => a + (Number(s.total_qty) || 0), 0);
  const totalCashbackHist = snapshots.reduce((a, s) => a + (Number(s.cashback_est) || 0), 0);
  const totalHppHist = Math.max(0, totalOmzetHist - totalLabaHist);
  const hasNullOpex = snapshots.some((s) => s.total_opex === null || s.total_opex === undefined || s.total_opex === '');

  // Persentase kesiapan stok untuk kartu goal amber ala V66
  const totalPool = Math.max(1, totalSiapJual + totalDititip);
  const readyPct = Math.min(100, Math.max(0, Math.round((Math.max(0, totalReady) / totalPool) * 100)));

  // Data donut sederhana SVG (Ready vs Dititip vs Terpesan)
  const donutTotal = Math.max(1, Math.max(0, totalReady) + Math.max(0, totalDititip) + Math.max(0, totalTerpesan));
  const segReady = Math.round((Math.max(0, totalReady) / donutTotal) * 100);
  const segDititip = Math.round((Math.max(0, totalDititip) / donutTotal) * 100);
  const segPo = Math.max(0, 100 - segReady - segDititip);

  container.innerHTML = `
    <!-- HEADER SWITCHER GAYA V66 + AKSI CEPAT -->
    <div class="no-print" style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 16px;">
      <div style="display: inline-flex; padding: 4px; border-radius: 12px; background: var(--bg-surface-alt); border: 1px solid var(--border-color); gap: 4px; flex-wrap: wrap;">
        <button type="button" class="btn btn-sm ${activeDashTab === 'semua' ? 'btn-primary' : ''}" data-dash-tab="semua" style="border: none; box-shadow: none;">
          Ringkasan Lengkap
        </button>
        <button type="button" class="btn btn-sm ${activeDashTab === 'operasional' ? 'btn-primary' : ''}" data-dash-tab="operasional" style="border: none; box-shadow: none;">
          Operasional &amp; Stok <span class="badge badge-neutral" style="margin-left: 4px; font-size: 10.5px;">${peringatanStok.length}</span>
        </button>
        <button type="button" class="btn btn-sm ${activeDashTab === 'audit' ? 'btn-primary' : ''}" data-dash-tab="audit" style="border: none; box-shadow: none;">
          Audit 2024–2026 <span class="badge badge-neutral" style="margin-left: 4px; font-size: 10.5px;">${snapshots.length}</span>
        </button>
      </div>
      <div class="toolbar-group">
        <button type="button" class="btn btn-sm" data-go="stok">+ Mutasi Stok</button>
        <button type="button" class="btn btn-sm" data-go="rekap-order">+ Rekap Order</button>
        <button type="button" class="btn btn-sm" data-go="konsinyasi">Konsinyasi</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-dash-print">Cetak Ringkasan</button>
      </div>
    </div>

    <div style="display: flex; flex-direction: column; gap: 18px;">
      <!-- HERO ROW V66: KARTU SALDO/OMZET (KIRI) + KARTU TARGET AMBER (KANAN) -->
      <div style="display: ${activeDashTab === 'audit' ? 'none' : 'grid'}; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px;">
        <!-- Kartu Hero Kiri: Saldo Kas & Tren Mini -->
        <section class="card" style="padding: 20px; border-radius: 18px; grid-column: span 2; display: flex; flex-direction: column; justify-content: space-between; gap: 14px;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap;">
            <div>
              <div class="kpi-label">Saldo Kas Berjalan — ${escapeHtml(getPeriodeLabel(periodeId))}</div>
              <div style="font-size: 30px; font-weight: 800; letter-spacing: -0.02em; margin-top: 4px; font-variant-numeric: tabular-nums;">
                ${formatRupiah(kas.saldoAkhir)}
              </div>
              <div style="font-size: 12px; color: var(--text-muted); margin-top: 2px;">
                Kas Masuk <strong>${formatRupiah(kas.totalMasuk)}</strong> &middot;
                Piutang Nota <strong>${formatRupiah(piutang.sisaPiutang)}</strong> (${piutang.jumlahNota} nota)
              </div>
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap;">
              <span class="badge badge-info">Sweep ${escapeHtml(cfg.target_sweep || 'H-15')}</span>
              <span class="badge badge-warning">Tutup ${escapeHtml(cfg.target_tutup || 'H-10')}</span>
            </div>
          </div>

          <!-- Grafik Batang Mini Perbandingan Omzet Historis -->
          <div style="display: grid; grid-template-columns: repeat(${Math.max(1, snapshots.length)}, 1fr); gap: 10px; align-items: end; height: 92px; padding-top: 8px; border-top: 1px dashed var(--border-color);">
            ${snapshots
              .map((s) => {
                const pct = Math.max(18, Math.round(((Number(s.omzet) || 0) / maxOmzet) * 100));
                return `
                  <div style="display: flex; flex-direction: column; align-items: center; gap: 5px; height: 100%; justify-content: flex-end;">
                    <div title="${escapeHtml(s.label)}: ${formatRupiah(s.omzet)}" style="width: 100%; max-width: 72px; height: ${pct}%; border-radius: 8px 8px 3px 3px; background: linear-gradient(180deg, var(--accent), rgba(245, 158, 11, 0.35));"></div>
                    <span style="font-size: 10.5px; color: var(--text-muted); font-weight: 600; white-space: nowrap;">${escapeHtml((s.label || s.periode_id).replace('Ramadan ', ''))}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
        </section>

        <!-- Kartu Goal Kanan (Amber Glow Card ala V66) -->
        <section style="padding: 20px; border-radius: 18px; background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color: #1c1917; display: flex; flex-direction: column; justify-content: space-between; gap: 12px; box-shadow: 0 12px 28px rgba(217, 119, 6, 0.25);">
          <div>
            <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; opacity: 0.85;">Rasio Stok Ready</div>
            <div style="font-size: 40px; font-weight: 800; line-height: 1.05; margin-top: 6px; font-variant-numeric: tabular-nums;">
              ${readyPct}%
            </div>
            <div style="font-size: 12.5px; font-weight: 600; margin-top: 4px; opacity: 0.9;">
              ${totalReady} pcs ready dari ${totalSiapJual} gudang
            </div>
          </div>

          <div style="padding-top: 10px; border-top: 1px solid rgba(28, 25, 23, 0.16); font-size: 12px; display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
            <span>Dititip: <strong>${totalDititip} pcs</strong></span>
            <span>PO: <strong>${totalTerpesan} pcs</strong></span>
          </div>
        </section>
      </div>

      <!-- ROW TENGAH V66: 3 KOLOM (MUTASI TERBARU + DONUT KOMPOSISI + PANEL GELAP PERINGATAN STOK) -->
      <div style="display: ${activeDashTab === 'audit' ? 'none' : 'grid'}; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 16px;">
        <!-- Kolom 1: 5 Mutasi Stok Terbaru -->
        <section class="card" style="padding: 18px; border-radius: 16px;">
          <div class="card-header" style="margin-bottom: 10px;">
            <div>
              <h3 class="card-title" style="font-size: 14.5px; margin: 0;">5 Mutasi Terbaru</h3>
              <div style="font-size: 11.5px; color: var(--text-muted);">Ledger append-only</div>
            </div>
            <button type="button" class="btn btn-sm no-print" data-go="stok">Riwayat</button>
          </div>
          <div class="table-wrap" style="border: 1px solid var(--border-color); border-radius: 12px; overflow: hidden;">
            <table class="table" style="font-size: 12px; margin: 0;">
              <thead>
                <tr>
                  <th>Produk</th>
                  <th>Jenis</th>
                  <th class="num">Qty</th>
                </tr>
              </thead>
              <tbody>
                ${
                  mutasiTerbaru.length === 0
                    ? `<tr><td colspan="3" style="text-align: center; padding: 20px; color: var(--text-muted);">Belum ada mutasi.</td></tr>`
                    : mutasiTerbaru
                        .map((m) => {
                          const p = getProdukById(m.produk_id);
                          const meta = MUTASI_META[m.jenis_mutasi] || { label: m.jenis_mutasi, badge: 'badge-neutral', sign: '' };
                          return `
                            <tr>
                              <td><strong>${escapeHtml(p?.nama || m.produk_id)}</strong><div style="font-size:10.5px;color:var(--text-muted);">${escapeHtml(formatTanggal(m.created_at))}</div></td>
                              <td><span class="badge ${meta.badge}" style="font-size:10px;">${escapeHtml(meta.label)}</span></td>
                              <td class="num"><strong>${meta.sign}${Number(m.qty) || 0}</strong></td>
                            </tr>
                          `;
                        })
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </section>

        <!-- Kolom 2: Komposisi Stok (Donut SVG) -->
        <section class="card" style="padding: 18px; border-radius: 16px; display: flex; flex-direction: column; justify-content: space-between; gap: 12px;">
          <div>
            <h3 class="card-title" style="font-size: 14.5px; margin: 0;">Komposisi Stok Aktif</h3>
            <div style="font-size: 11.5px; color: var(--text-muted);">Cashback ${escapeHtml(formatRupiah(cfg.nominal_cashback || 50000))} / ${cfg.ambang_cashback_pcs || 35} pcs</div>
          </div>

          <div style="display: flex; align-items: center; gap: 18px; justify-content: center; flex-wrap: wrap;">
            <svg viewBox="0 0 36 36" style="width: 116px; height: 116px; transform: rotate(-90deg);">
              <circle cx="18" cy="18" r="15.915" fill="none" stroke="var(--bg-surface-alt)" stroke-width="4.2"></circle>
              <circle cx="18" cy="18" r="15.915" fill="none" stroke="#10b981" stroke-width="4.2" stroke-dasharray="${segReady} ${100 - segReady}" stroke-dashoffset="0"></circle>
              <circle cx="18" cy="18" r="15.915" fill="none" stroke="#0ea5e9" stroke-width="4.2" stroke-dasharray="${segDititip} ${100 - segDititip}" stroke-dashoffset="${-segReady}"></circle>
              <circle cx="18" cy="18" r="15.915" fill="none" stroke="#f59e0b" stroke-width="4.2" stroke-dasharray="${segPo} ${100 - segPo}" stroke-dashoffset="${-(segReady + segDititip)}"></circle>
            </svg>
            <div style="display: flex; flex-direction: column; gap: 6px; font-size: 12px;">
              <div><span style="display:inline-block;width:9px;height:9px;border-radius:999px;background:#10b981;margin-right:6px;"></span>Ready: <strong>${totalReady} pcs</strong></div>
              <div><span style="display:inline-block;width:9px;height:9px;border-radius:999px;background:#0ea5e9;margin-right:6px;"></span>Dititip: <strong>${totalDititip} pcs</strong></div>
              <div><span style="display:inline-block;width:9px;height:9px;border-radius:999px;background:#f59e0b;margin-right:6px;"></span>PO Terbuka: <strong>${totalTerpesan} pcs</strong></div>
            </div>
          </div>
        </section>

        <!-- Kolom 3: Panel Gelap Kontras Peringatan Stok (ala "Viewings today" V66) -->
        <section style="padding: 18px; border-radius: 16px; background: #141210; color: #f7f2e8; border: 1px solid rgba(245, 158, 11, 0.22); display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div>
              <h3 style="margin: 0; font-size: 14.5px; color: #f7f2e8;">Peringatan Stok</h3>
              <div style="font-size: 11px; color: #a89f91;">Ready &le; 10 pcs atau menunggu kloter</div>
            </div>
            ${totalKloter > 0 ? `<span class="badge badge-danger">${totalKloter} Kloter</span>` : `<span class="badge badge-success">Aman</span>`}
          </div>

          <div style="display: flex; flex-direction: column; gap: 8px;">
            ${
              peringatanStok.length === 0
                ? `<div style="font-size: 12px; color: #a89f91; padding: 14px 0;">Semua stok aktif dalam kondisi aman.</div>`
                : peringatanStok
                    .map((r) => {
                      const isKloter = r.stok_ready < 0;
                      return `
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.08);">
                          <div style="min-width: 0;">
                            <div style="font-size: 12px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(r.nama)}</div>
                            <div style="font-size: 10.5px; color: #a89f91;">Gudang ${r.siap_jual} &middot; PO ${r.stok_terpesan}</div>
                          </div>
                          <span class="badge ${isKloter ? 'badge-danger' : 'badge-warning'}">${r.stok_ready} pcs</span>
                        </div>
                      `;
                    })
                    .join('')
            }
          </div>
        </section>
      </div>

      <!-- BAGIAN AUDIT & REKONSILIASI MULTI-PERIODE (2024-2026) -->
      <section class="card" style="padding: 20px; border-radius: 16px; display: ${activeDashTab === 'operasional' ? 'none' : 'block'};">
        <div class="card-header" style="margin-bottom: 14px; flex-wrap: wrap;">
          <div>
            <h3 class="card-title" style="font-size: 15.5px; margin: 0;">Rekonsiliasi Kinerja Multi-Periode (2024–2026)</h3>
            <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px;">
              Konsolidasi: <strong>${totalQtyHist.toLocaleString('id-ID')} pcs</strong> &middot;
              Omzet Bersih <strong>${formatRupiah(totalOmzetHist)}</strong> &middot;
              Laba Kotor <strong>${formatRupiah(totalLabaHist)}</strong> (${safePct(totalLabaHist, totalOmzetHist)}) &middot;
              Est. Cashback <strong>${formatRupiah(totalCashbackHist)}</strong>
            </div>
          </div>
          <button type="button" class="btn btn-sm no-print" data-go="arsip">Kelola Arsip</button>
        </div>

        ${
          hasNullOpex
            ? `
        <div style="padding: 10px 14px; border-radius: 12px; background: var(--warning-soft); border: 1px solid rgba(217, 119, 6, 0.25); font-size: 12px; color: var(--text-primary); margin-bottom: 16px; display: flex; align-items: center; gap: 10px;">
          <span class="badge badge-warning">Transparansi OPEX</span>
          <span>Data <strong>OPEX historis 2024–2026</strong> belum terpisah penuh sehingga ditampilkan sebagai <strong>Belum dicatat</strong> (guard pengganti <code>#REF!</code>). Pemisahan Buku Kas &amp; OPEX aktif penuh mulai musim 2027.</span>
        </div>
        `
            : ''
        }

        <div class="kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); margin-bottom: 16px;">
          <div style="padding: 12px 14px; border-radius: 12px; background: var(--bg-surface-alt); border: 1px solid var(--border-color);">
            <div class="kpi-label">Omzet Bersih (24–26)</div>
            <div style="font-size: 17px; font-weight: 800; margin-top: 3px;">${formatRupiah(totalOmzetHist)}</div>
            <div style="font-size: 11px; color: var(--text-muted);">${totalQtyHist.toLocaleString('id-ID')} pcs terjual final</div>
          </div>
          <div style="padding: 12px 14px; border-radius: 12px; background: var(--bg-surface-alt); border: 1px solid var(--border-color);">
            <div class="kpi-label">HPP Dibayar</div>
            <div style="font-size: 17px; font-weight: 800; margin-top: 3px;">${formatRupiah(totalHppHist)}</div>
            <div style="font-size: 11px; color: var(--text-muted);">Skema Pay-As-Sold</div>
          </div>
          <div style="padding: 12px 14px; border-radius: 12px; background: var(--bg-surface-alt); border: 1px solid var(--border-color);">
            <div class="kpi-label">Laba Kotor (24–26)</div>
            <div style="font-size: 17px; font-weight: 800; margin-top: 3px; color: var(--success);">${formatRupiah(totalLabaHist)}</div>
            <div style="font-size: 11px; color: var(--text-muted);">Margin rata-rata ${safePct(totalLabaHist, totalOmzetHist)}</div>
          </div>
          <div style="padding: 12px 14px; border-radius: 12px; background: var(--bg-surface-alt); border: 1px solid var(--border-color);">
            <div class="kpi-label">OPEX (24–26)</div>
            <div style="font-size: 17px; font-weight: 800; margin-top: 3px; color: var(--text-muted);">Belum dicatat</div>
            <div style="font-size: 11px; color: var(--text-muted);">Guard zero-division aktif</div>
          </div>
        </div>

        <div class="table-wrap" style="border: 1px solid var(--border-color); border-radius: 12px; overflow: hidden;">
          <table class="table" style="font-size: 12.5px; margin: 0;">
            <thead>
              <tr>
                <th>Periode</th>
                <th class="num">Qty Terjual</th>
                <th class="num">Omzet Bersih</th>
                <th class="num">Laba Kotor</th>
                <th class="num">Est. Cashback</th>
                <th class="num">OPEX</th>
                <th class="num">Margin %</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${
                snapshots.length === 0
                  ? `<tr><td colspan="8" style="text-align: center; padding: 24px; color: var(--text-muted);">Belum ada snapshot periode tersimpan.</td></tr>`
                  : snapshots
                      .map((s) => {
                        const omzet = Number(s.omzet) || 0;
                        const laba = Number(s.laba_kotor) || 0;
                        return `
                          <tr>
                            <td><strong>${escapeHtml(s.label || s.periode_id)}</strong></td>
                            <td class="num">${(Number(s.total_qty) || 0).toLocaleString('id-ID')} pcs</td>
                            <td class="num">${formatRupiah(omzet)}</td>
                            <td class="num"><strong>${formatRupiah(laba)}</strong></td>
                            <td class="num">${formatRupiah(s.cashback_est || 0)}</td>
                            <td class="num" style="color: var(--text-muted);">${escapeHtml(formatOpex(s.total_opex))}</td>
                            <td class="num">${safePct(laba, omzet)}</td>
                            <td><span class="badge badge-success">OK</span></td>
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

  container.querySelectorAll('[data-dash-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeDashTab = btn.dataset.dashTab;
      render(container, ctx);
    });
  });

  container.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.go;
      window.location.hash = `#${target}`;
      navigate(target);
    });
  });

  container.querySelector('#btn-dash-print')?.addEventListener('click', () => window.print());
}
