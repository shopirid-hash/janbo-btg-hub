/* ==========================================================================
   JANBO_BTG — POS & DISTRIBUTION HUB
   assets/router.js (Router 10 Menu Flat, Mini-Sidebar, Sliding Pill & Tema)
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
  IS_PREVIEW
} from './store.js';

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

function updateActivePill() {
  const nav = document.getElementById('sidebar-nav');
  const pill = ensurePill();
  if (!nav || !pill) return;
  const activeLink = nav.querySelector('.nav-link.active');
  if (!activeLink) {
    pill.style.opacity = '0';
    return;
  }
  pill.style.opacity = '1';
  pill.style.height = `${activeLink.offsetHeight}px`;
  pill.style.transform = `translateY(${activeLink.offsetTop}px)`;
}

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
      brandLogo.innerHTML = `<img src="${toko.logo_url}" alt="${nama}" />`;
    } else {
      brandLogo.textContent = nama.slice(0, 2).toUpperCase();
    }
  }
  if (modeBadge) {
    modeBadge.textContent = IS_PREVIEW ? 'MODE PREVIEW' : 'LIVE SUPABASE';
    modeBadge.className = `badge ${IS_PREVIEW ? 'badge-warning' : 'badge-success'}`;
  }
}

export function syncPeriodeSelector() {
  const sel = document.getElementById('periode-selector');
  if (!sel) return;
  const activeId = getActivePeriodeId();
  sel.innerHTML = (db.periode || [])
    .map((p) => `<option value="${p.id}" ${p.id === activeId ? 'selected' : ''}>${p.nama}</option>`)
    .join('');
}

function closeMobileSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (backdrop) backdrop.hidden = true;
}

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

  document.querySelectorAll('#sidebar-nav .nav-link').forEach((link) => {
    link.classList.toggle('active', link.dataset.route === key);
  });
  updateActivePill();
  closeMobileSidebar();

  const view = document.getElementById('app-view');
  if (!view) return;

  view.innerHTML = `
    <div class="loading-state">
      <div class="spinner" aria-hidden="true"></div>
      <p>Memuat ${meta.title}...</p>
    </div>
  `;

  try {
    const mod = await import(meta.file);
    if (typeof mod.render === 'function') {
      await mod.render(view, { navigate, syncBrandUI, syncPeriodeSelector });
    } else {
      view.innerHTML = `<div class="card"><p>Modul <strong>${meta.title}</strong> belum mengekspor fungsi <code>render()</code>.</p></div>`;
    }
  } catch (err) {
    console.warn(`Gagal memuat modul ${meta.file}:`, err);
    view.innerHTML = `
      <div class="card" style="text-align: center; padding: 36px 20px;">
        <h3 style="margin: 0 0 8px;">Modul "${meta.title}" Belum Tersedia</h3>
        <p style="margin: 0 0 14px; color: var(--text-muted); font-size: 13px;">
          File <code>${meta.file.replace('../', '')}</code> sedang dalam tahap pembangunan berikutnya.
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

function initShell() {
  applyTheme(getSavedTheme());
  syncBrandUI();
  syncPeriodeSelector();

  // Navigasi Sidebar
  document.querySelectorAll('#sidebar-nav .nav-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const route = link.dataset.route;
      if (window.location.hash !== `#${route}`) {
        window.location.hash = `#${route}`;
      }
      navigate(route);
    });
  });

  // Collapse Sidebar Desktop
  const appShell = document.getElementById('app-shell');
  document.getElementById('btn-sidebar-collapse')?.addEventListener('click', () => {
    appShell?.classList.toggle('sidebar-collapsed');
    setTimeout(updateActivePill, 240);
  });

  // Sidebar Mobile
  document.getElementById('btn-sidebar-open')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.add('open');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (backdrop) backdrop.hidden = false;
  });
  document.getElementById('btn-sidebar-close')?.addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

  // Switcher Periode Global
  document.getElementById('periode-selector')?.addEventListener('change', (e) => {
    setActivePeriodeId(e.target.value);
    toast(`Periode aktif diganti ke ${e.target.options[e.target.selectedIndex].text}`, 'info');
    navigate(currentRoute);
  });

  // Toggle Tema Light / Dark dengan Circular Wipe
  document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    if (document.startViewTransition) {
      document.startViewTransition(() => applyTheme(next));
    } else {
      applyTheme(next);
    }
  });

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

  const initialRoute = window.location.hash.replace('#', '') || 'dashboard';
  navigate(initialRoute);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initShell);
} else {
  initShell();
}
