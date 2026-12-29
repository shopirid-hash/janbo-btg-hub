/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   assets/router.js (Peta 10 Route Flat, Loader On-Demand & Event Shell)
   ========================================================================== */

import {
  IS_PREVIEW,
  db,
  getActivePeriodeId,
  setActivePeriodeId,
  getPengaturanToko,
  applyTheme,
  getSavedTheme,
  closeModal,
  toast,
  formatTanggal
} from './store.js';

// Peta tepat 10 menu flat sesuai urutan blueprint
const ROUTES = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Ringkasan operasional, stok & arus kas',
    module: '../modules/dashboard.js'
  },
  katalog: {
    title: 'Katalog Produk',
    subtitle: 'Master SKU, kategori, HPP & harga per periode',
    module: '../modules/katalog.js'
  },
  stok: {
    title: 'Stok Barang',
    subtitle: 'Ledger mutasi append-only & posisi stok siap jual',
    module: '../modules/stok.js'
  },
  'rekap-order': {
    title: 'Rekap Order',
    subtitle: 'Input order reseller & walk-in, konversi ke nota',
    module: '../modules/rekap-order.js'
  },
  reseller: {
    title: 'Reseller',
    subtitle: 'Data mitra reseller, zona & status dropship',
    module: '../modules/reseller.js'
  },
  konsinyasi: {
    title: 'Konsinyasi',
    subtitle: 'Mitra toko titipan, surat jalan & opname H-15',
    module: '../modules/konsinyasi.js'
  },
  keuangan: {
    title: 'Keuangan',
    subtitle: 'Tagihan nota, pembayaran, buku kas & OPEX',
    module: '../modules/keuangan.js'
  },
  konten: {
    title: 'Bank Konten',
    subtitle: 'Generator copywriting, prompt video & media promosi',
    module: '../modules/konten.js'
  },
  arsip: {
    title: 'Arsip & Cadangan',
    subtitle: 'Download Excel per periode & input global periode lalu',
    module: '../modules/arsip.js'
  },
  pengaturan: {
    title: 'Pengaturan',
    subtitle: 'Identitas toko, logo/banner, periode & akun kas',
    module: '../modules/pengaturan.js'
  }
};

// Ambil nama route aktif dari hash URL (#dashboard, #katalog, dll.)
function getCurrentRoute() {
  const hash = (window.location.hash || '#dashboard').replace('#', '').trim().toLowerCase();
  return ROUTES[hash] ? hash : 'dashboard';
}

// Perbarui identitas brand di sidebar & header cetak
export function syncBrandUI() {
  const toko = getPengaturanToko() || {};
  const nama = toko.nama_toko || 'janbo_btg';
  const tagline = toko.tagline || 'POS & Distribution Hub';

  const brandName = document.getElementById('brand-name');
  const brandTagline = document.getElementById('brand-tagline');
  const brandLogo = document.getElementById('brand-logo');
  const printName = document.getElementById('print-store-name');
  const printTagline = document.getElementById('print-store-tagline');

  if (brandName) brandName.textContent = nama;
  if (brandTagline) brandTagline.textContent = tagline;
  if (printName) printName.textContent = nama;
  if (printTagline) printTagline.textContent = tagline;

  if (brandLogo) {
    if (toko.logo_url) {
      brandLogo.innerHTML = `<img src="${toko.logo_url}" alt="Logo ${nama}" />`;
    } else {
      brandLogo.textContent = nama.slice(0, 2).toUpperCase();
    }
  }
}

// Isi dropdown pemilih periode aktif di topbar
export function syncPeriodeSelector() {
  const select = document.getElementById('periode-selector');
  if (!select) return;
  const activeId = getActivePeriodeId();
  select.innerHTML = db.periode
    .map(
      (p) =>
        `<option value="${p.id}" ${p.id === activeId ? 'selected' : ''}>${p.nama}${p.status === 'aktif' ? ' (Aktif)' : ''}</option>`
    )
    .join('');
}

// Perbarui badge mode PREVIEW vs LIVE
function syncModeBadge() {
  const badge = document.getElementById('mode-badge');
  const userLabel = document.getElementById('user-label');
  if (!badge) return;
  if (IS_PREVIEW) {
    badge.className = 'badge badge-warning';
    badge.textContent = 'MODE PREVIEW';
    if (userLabel) userLabel.textContent = 'Owner · Lokal';
  } else {
    badge.className = 'badge badge-success';
    badge.textContent = 'LIVE SUPABASE';
    if (userLabel) userLabel.textContent = 'Terhubung';
  }
}

// Render fallback yang rapi apabila file modul belum di-upload
function renderModulePlaceholder(container, routeKey, meta, errMessage = '') {
  container.innerHTML = `
    <div class="card" style="max-width: 640px;">
      <div class="card-header">
        <h2 class="card-title">${meta.title}</h2>
        <span class="badge badge-info">Segera Hadir</span>
      </div>
      <p style="margin-top: 0; color: var(--text-secondary);">
        Shell navigasi untuk menu <strong>${meta.title}</strong> sudah aktif dan terhubung ke router.
        File modul <code>modules/${routeKey}.js</code> belum dibuat pada batch ini.
      </p>
      ${
        errMessage
          ? `<div style="margin-top: 10px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--bg-surface-alt); font-size: 12px; color: var(--text-muted);">Detail teknis: ${errMessage}</div>`
          : ''
      }
    </div>
  `;
}

// Tutup drawer sidebar pada layar mobile
function closeMobileSidebar() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (sidebar) sidebar.classList.remove('open');
  if (backdrop) backdrop.hidden = true;
}

// Loader utama setiap kali route berubah
export async function navigate(forceRoute = null) {
  const routeKey = forceRoute && ROUTES[forceRoute] ? forceRoute : getCurrentRoute();
  const meta = ROUTES[routeKey];
  const view = document.getElementById('app-view');

  // Tandai menu aktif di sidebar
  document.querySelectorAll('#sidebar-nav .nav-link').forEach((link) => {
    link.classList.toggle('active', link.dataset.route === routeKey);
  });

  // Update judul & subjudul di topbar serta header cetak
  const titleEl = document.getElementById('page-title');
  const subtitleEl = document.getElementById('page-subtitle');
  const printTitle = document.getElementById('print-doc-title');
  const printDate = document.getElementById('print-doc-date');

  if (titleEl) titleEl.textContent = meta.title;
  if (subtitleEl) subtitleEl.textContent = meta.subtitle;
  if (printTitle) printTitle.textContent = meta.title;
  if (printDate) printDate.textContent = `Dicetak: ${formatTanggal(new Date().toISOString())}`;

  closeMobileSidebar();

  if (!view) return;
  view.innerHTML = `
    <div class="loading-state">
      <div class="spinner" aria-hidden="true"></div>
      <p>Memuat ${meta.title}...</p>
    </div>
  `;

  try {
    const mod = await import(`${meta.module}?v=${Date.now()}`);
    if (typeof mod.render === 'function') {
      await mod.render(view, { navigate, syncBrandUI, syncPeriodeSelector });
    } else if (typeof mod.default === 'function') {
      await mod.default(view, { navigate, syncBrandUI, syncPeriodeSelector });
    } else {
      renderModulePlaceholder(view, routeKey, meta, 'Modul tidak mengekspor fungsi render(container).');
    }
  } catch (err) {
    renderModulePlaceholder(view, routeKey, meta, err?.message || 'File modul belum ditemukan.');
  }
}

// Pasang event listener global shell
function bindShellEvents() {
  // Hash change (navigasi sidebar)
  window.addEventListener('hashchange', () => navigate());

  // Buka/tutup sidebar di layar mobile
  const btnOpen = document.getElementById('btn-sidebar-open');
  const btnClose = document.getElementById('btn-sidebar-close');
  const backdrop = document.getElementById('sidebar-backdrop');
  const sidebar = document.getElementById('sidebar');

  if (btnOpen && sidebar && backdrop) {
    btnOpen.addEventListener('click', () => {
      sidebar.classList.add('open');
      backdrop.hidden = false;
    });
  }
  if (btnClose) btnClose.addEventListener('click', closeMobileSidebar);
  if (backdrop) backdrop.addEventListener('click', closeMobileSidebar);

  // Tombol ganti tema Light/Dark
  const btnTheme = document.getElementById('btn-theme-toggle');
  if (btnTheme) {
    btnTheme.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      const next = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      toast(`Tema diubah ke ${next === 'dark' ? 'Dark Mode' : 'Light Mode'}`, 'info', 1800);
    });
  }

  // Dropdown pemilih periode aktif
  const periodeSelect = document.getElementById('periode-selector');
  if (periodeSelect) {
    periodeSelect.addEventListener('change', (e) => {
      setActivePeriodeId(e.target.value);
      toast(`Periode aktif: ${e.target.options[e.target.selectedIndex].text}`, 'success', 2000);
      navigate();
    });
  }

  // Penutup modal global
  document.querySelectorAll('[data-modal-close]').forEach((el) => {
    el.addEventListener('click', closeModal);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
}

// Inisialisasi awal aplikasi
function bootstrap() {
  applyTheme(getSavedTheme());
  syncBrandUI();
  syncPeriodeSelector();
  syncModeBadge();
  bindShellEvents();
  navigate();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
