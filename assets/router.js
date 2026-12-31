/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   assets/router.js (Router 10 Menu Flat, Collapsible Sidebar & Circular Wipe)
   ========================================================================== */

import {
  db,
  getActivePeriodeId,
  setActivePeriodeId,
  getPengaturanToko,
  applyTheme,
  getSavedTheme,
  closeModal,
  toast,
  escapeHtml,
  syncFromSupabase,
  IS_PREVIEW
} from './store.js';

const SIDEBAR_COLLAPSE_KEY = 'janbo_btg_sidebar_collapsed';

const ROUTES = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Ringkasan operasional, stok ready & tren multi-periode',
    file: '../modules/dashboard.js'
  },
  katalog: {
    title: 'Katalog Produk',
    subtitle: 'Master SKU, harga per periode & share pricelist',
    file: '../modules/katalog.js'
  },
  stok: {
    title: 'Stok Barang',
    subtitle: 'Ledger mutasi multi-varian & kalkulator restock',
    file: '../modules/stok.js'
  },
  'rekap-order': {
    title: 'Rekap Order',
    subtitle: 'Input PO Reseller / Walk-in & konversi ke nota',
    file: '../modules/rekap-order.js'
  },
  reseller: {
    title: 'Reseller',
    subtitle: 'Data mitra reseller, zona & histori order',
    file: '../modules/reseller.js'
  },
  konsinyasi: {
    title: 'Konsinyasi',
    subtitle: 'Mitra toko titipan & opname sweep H-15',
    file: '../modules/konsinyasi.js'
  },
  keuangan: {
    title: 'Keuangan',
    subtitle: 'Tagihan nota, buku kas harian & OPEX',
    file: '../modules/keuangan.js'
  },
  konten: {
    title: 'Bank Konten',
    subtitle: 'Draf copywriting WA & prompt video promosi',
    file: '../modules/konten.js'
  },
  arsip: {
    title: 'Arsip & Cadangan',
    subtitle: 'Snapshot periode, ekspor Excel & backup lokal',
    file: '../modules/arsip.js'
  },
  pengaturan: {
    title: 'Pengaturan',
    subtitle: 'Identitas toko, parameter periode & akun kas',
    file: '../modules/pengaturan.js'
  }
};

let currentRoute = 'dashboard';
let pillEl = null;

/**
 * Memastikan elemen indikator sliding pill tersedia di dalam navigasi sidebar.
 */
function ensurePill() {
  const nav = document.getElementById('sidebar-nav');
  if (!nav) return null;
  if (!pillEl) {
    pillEl = document.createElement('div');
    pillEl.className = 'sidebar-nav-pill';
    nav.prepend(pillEl);
  }
  return pillEl;
}

/**
 * Menggerakkan sliding pill mengikuti item menu yang sedang aktif.
 */
function updateActivePill() {
  const nav = document.getElementById('sidebar-nav');
  const pill = ensurePill();
  if (!nav || !pill) return;
  const activeLink = nav.querySelector('.nav-link.active, .nav-item.is-active');
  if (!activeLink) {
    pill.style.opacity = '0';
    return;
  }
  pill.style.opacity = '1';
  pill.style.height = `${activeLink.offsetHeight}px`;
  pill.style.transform = `translateY(${activeLink.offsetTop}px)`;
}

/**
 * Sinkronisasi identitas toko (nama, tagline, logo, badge mode) di shell & header cetak.
 */
export function syncBrandUI() {
  const toko = getPengaturanToko() || {};
  const nama = toko.nama_toko || 'janbo_btg';
  const tagline = toko.tagline || 'POS & Distribution Hub';

  const brandName = document.getElementById('brand-name');
  const brandTagline = document.getElementById('brand-tagline');
  const brandLogo = document.getElementById('brand-logo');
  const printName = document.getElementById('print-store-name');
  const printTagline = document.getElementById('print-store-tagline');
  const modeBadge = document.getElementById('mode-badge');

  if (brandName) brandName.textContent = nama;
  if (brandTagline) brandTagline.textContent = tagline;
  if (printName) printName.textContent = nama;
  if (printTagline) printTagline.textContent = tagline;

  if (brandLogo) {
    if (toko.logo_url) {
      brandLogo.innerHTML = `<img src="${escapeHtml(toko.logo_url)}" alt="${escapeHtml(nama)}" />`;
    } else {
      brandLogo.textContent = nama.slice(0, 2).toUpperCase();
    }
  }

  if (modeBadge) {
    modeBadge.textContent = IS_PREVIEW ? 'MODE PREVIEW' : 'LIVE SUPABASE';
    modeBadge.className = `badge ${IS_PREVIEW ? 'badge-warning' : 'badge-success'}`;
  }
}

/**
 * Sinkronisasi dropdown pemilih periode aktif di topbar.
 */
export function syncPeriodeSelector() {
  const sel = document.getElementById('periode-selector');
  if (!sel) return;
  const activeId = getActivePeriodeId();
  sel.innerHTML = (db.periode || [])
    .map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === activeId ? 'selected' : ''}>${escapeHtml(p.nama)}</option>`)
    .join('');
}

/**
 * Menutup drawer sidebar pada layar mobile.
 */
function closeMobileSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('app-shell')?.classList.remove('is-mobile-open');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (backdrop) backdrop.hidden = true;
}

/**
 * Memasang atribut data-tooltip pada setiap link navigasi agar muncul saat sidebar diciutkan.
 */
function hydrateNavTooltips() {
  document.querySelectorAll('#sidebar-nav .nav-link, #sidebar-nav .nav-item').forEach((link) => {
    const label = link.querySelector('.nav-label')?.textContent?.trim();
    if (label && !link.getAttribute('data-tooltip')) {
      link.setAttribute('data-tooltip', label);
    }
  });
}

/**
 * Navigasi SPA ke salah satu dari 10 menu flat dengan pemuatan modul dinamis.
 */
export async function navigate(routeKey) {
  const key = ROUTES[routeKey] ? routeKey : 'dashboard';
  currentRoute = key;
  const meta = ROUTES[key];

  const titleEl = document.getElementById('page-title');
  const subtitleEl = document.getElementById('page-subtitle');
  const printTitleEl = document.getElementById('print-doc-title');
  const printDateEl = document.getElementById('print-doc-date');

  if (titleEl) titleEl.textContent = meta.title;
  if (subtitleEl) subtitleEl.textContent = meta.subtitle;
  if (printTitleEl) printTitleEl.textContent = `Laporan ${meta.title}`;
  if (printDateEl) {
    printDateEl.textContent = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    }).format(new Date());
  }

  document.querySelectorAll('#sidebar-nav .nav-link, #sidebar-nav .nav-item').forEach((link) => {
    const isActive = link.dataset.route === key;
    link.classList.toggle('active', isActive);
    link.classList.toggle('is-active', isActive);
  });

  updateActivePill();
  closeMobileSidebar();

  const view = document.getElementById('app-view');
  if (!view) return;

  view.innerHTML = `
    <div class="loading-state">
      <div class="spinner" aria-hidden="true"></div>
      <p>Memuat ${escapeHtml(meta.title)}...</p>
    </div>
  `;

  try {
    const mod = await import(meta.file);
    if (typeof mod.render === 'function') {
      await mod.render(view, { navigate, syncBrandUI, syncPeriodeSelector });
    } else {
      view.innerHTML = `<div class="surface-card"><p>Modul <strong>${escapeHtml(meta.title)}</strong> belum mengekspor fungsi <code>render()</code>.</p></div>`;
    }
  } catch (err) {
    console.warn(`Gagal memuat modul ${meta.file}:`, err);
    view.innerHTML = `
      <div class="surface-card" style="text-align: center; padding: 36px 20px;">
        <h3 style="margin: 0 0 8px;">Modul "${escapeHtml(meta.title)}" Belum Tersedia</h3>
        <p style="margin: 0 0 14px; color: var(--ink-muted, var(--text-muted)); font-size: 13px;">
          File <code>${escapeHtml(meta.file.replace('../', ''))}</code> sedang dalam tahap pembangunan berikutnya.
        </p>
        <button type="button" class="btn btn-primary btn-sm" id="btn-back-dashboard">Kembali ke Dashboard</button>
      </div>
    `;
    view.querySelector('#btn-back-dashboard')?.addEventListener('click', () => {
      window.location.hash = '#dashboard';
      navigate('dashboard');
    });
  }
}

/**
 * Mengganti tema Light (Teal/Navy) <-> Dark (Warm Charcoal & Amber)
 * dengan animasi Circular Theme Reveal dari titik koordinat tombol.
 */
function handleThemeToggle(event) {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const btn = event?.currentTarget;
  if (btn) {
    const rect = btn.getBoundingClientRect();
    const x = Math.round(rect.left + rect.width / 2);
    const y = Math.round(rect.top + rect.height / 2);
    document.documentElement.style.setProperty('--wipe-x', `${x}px`);
    document.documentElement.style.setProperty('--wipe-y', `${y}px`);
  }

  if (document.startViewTransition && !prefersReduced) {
    document.startViewTransition(() => applyTheme(next));
  } else {
    applyTheme(next);
  }
}

/**
 * Inisialisasi shell aplikasi, state collapse sidebar, sync Supabase opsional, dan route awal.
 */
async function initShell() {
  applyTheme(getSavedTheme());
  syncBrandUI();
  syncPeriodeSelector();
  hydrateNavTooltips();

  const appShell = document.getElementById('app-shell');

  // Pulihkan status collapse sidebar desktop dari localStorage
  if (localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === '1') {
    appShell?.classList.add('is-collapsed', 'sidebar-collapsed');
  }

  // Navigasi Sidebar
  document.querySelectorAll('#sidebar-nav .nav-link, #sidebar-nav .nav-item').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const route = link.dataset.route;
      if (window.location.hash !== `#${route}`) {
        window.location.hash = `#${route}`;
      }
      navigate(route);
    });
  });

  // Collapse Sidebar Desktop (sinkron dua nama class agar kompatibel)
  document.getElementById('btn-sidebar-collapse')?.addEventListener('click', () => {
    const willCollapse = !(appShell?.classList.contains('is-collapsed') || appShell?.classList.contains('sidebar-collapsed'));
    appShell?.classList.toggle('is-collapsed', willCollapse);
    appShell?.classList.toggle('sidebar-collapsed', willCollapse);
    try {
      localStorage.setItem(SIDEBAR_COLLAPSE_KEY, willCollapse ? '1' : '0');
    } catch (_) {
      // Abaikan jika penyimpanan lokal diblokir
    }
    setTimeout(updateActivePill, 260);
  });

  // Sidebar Mobile
  document.getElementById('btn-sidebar-open')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.add('open');
    appShell?.classList.add('is-mobile-open');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (backdrop) backdrop.hidden = false;
  });
  document.getElementById('btn-sidebar-close')?.addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

  // Switcher Periode Global
  document.getElementById('periode-selector')?.addEventListener('change', (e) => {
    setActivePeriodeId(e.target.value);
    const label = e.target.options[e.target.selectedIndex]?.text || e.target.value;
    toast(`Periode aktif diganti ke ${label}`, 'info');
    navigate(currentRoute);
  });

  // Toggle Tema Light / Dark dengan Circular Wipe
  document.getElementById('btn-theme-toggle')?.addEventListener('click', handleThemeToggle);

  // Tutup Modal Global
  document.querySelectorAll('[data-modal-close]').forEach((el) => {
    el.addEventListener('click', closeModal);
  });

  // Hashchange & Resize
  window.addEventListener('hashchange', () => {
    const hash = window.location.hash.replace('#', '') || 'dashboard';
    if (hash !== currentRoute) navigate(hash);
  });
  window.addEventListener('resize', updateActivePill);

  // Jika mode produksi (IS_PREVIEW = false), sinkronkan data dari Supabase terlebih dahulu
  if (!IS_PREVIEW) {
    const res = await syncFromSupabase();
    if (res?.ok) {
      syncBrandUI();
      syncPeriodeSelector();
    } else if (res?.error) {
      toast(res.error, 'warning');
    }
  }

  const initialRoute = window.location.hash.replace('#', '') || 'dashboard';
  navigate(initialRoute);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initShell);
} else {
  initShell();
}
