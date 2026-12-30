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

function getCurrentRoute() {
  const hash = (window.location.hash || '#dashboard').replace('#', '').trim().toLowerCase();
  return ROUTES[hash] ? hash : 'dashboard';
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

function closeMobileSidebar() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (sidebar) sidebar.classList.remove('open');
  if (backdrop) backdrop.hidden = true;
}

// ==========================================================================
// ANIMASI SLIDING PILL SIDEBAR (ADOPSI DARI REFERENSI MARFA)
// ==========================================================================
function updateSidebarPill(activeLink) {
  const nav = document.getElementById('sidebar-nav');
  if (!nav || !activeLink) return;

  let pill = nav.querySelector('.sidebar-nav-pill');
  if (!pill) {
    pill = document.createElement('div');
    pill.className = 'sidebar-nav-pill';
    nav.prepend(pill);
  }

  const navRect = nav.getBoundingClientRect();
  const linkRect = activeLink.getBoundingClientRect();
  const offsetY = linkRect.top - navRect.top + nav.scrollTop;

  pill.style.height = `${linkRect.height}px`;
  pill.style.transform = `translateY(${offsetY}px)`;
  pill.style.opacity = '1';
}

// ==========================================================================
// EFEK SUARA KLIK HALUS (WEB AUDIO API — TANPA FILE MP3)
// ==========================================================================
let audioCtx = null;
function playClickSound(type = 'tap') {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    const now = audioCtx.currentTime;
    if (type === 'theme') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.095);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  } catch (_) {
    // Abaikan jika browser memblokir audio
  }
}

// Transisi Circular Wipe saat ganti tema (persis seperti referensi video)
function wipeTheme(originEl, changeFn) {
  if (!document.startViewTransition || !originEl) {
    changeFn();
    return;
  }
  const rect = originEl.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  const transition = document.startViewTransition(() => changeFn());
  transition.ready.then(() => {
    document.documentElement.animate(
      {
        clipPath: [
          `circle(0px at ${x}px ${y}px)`,
          `circle(${endRadius}px at ${x}px ${y}px)`
        ]
      },
      {
        duration: 480,
        easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
        pseudoElement: '::view-transition-new(root)'
      }
    );
  });
}

export async function navigate(forceRoute = null) {
  const routeKey = forceRoute && ROUTES[forceRoute] ? forceRoute : getCurrentRoute();
  const meta = ROUTES[routeKey];
  const view = document.getElementById('app-view');

  let activeLink = null;
  document.querySelectorAll('#sidebar-nav .nav-link').forEach((link) => {
    const isActive = link.dataset.route === routeKey;
    link.classList.toggle('active', isActive);
    if (isActive) activeLink = link;
  });
  requestAnimationFrame(() => updateSidebarPill(activeLink));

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

function bindShellEvents() {
  window.addEventListener('hashchange', () => navigate());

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

  // Toggle Mini-Sidebar (Icon-Only) di Desktop
  const shell = document.getElementById('app-shell');
  const btnCollapse = document.getElementById('btn-sidebar-collapse');
  if (shell && btnCollapse) {
    const isCollapsed = localStorage.getItem('janbo_btg_sidebar_collapsed') === '1';
    if (isCollapsed) shell.classList.add('sidebar-collapsed');

    btnCollapse.addEventListener('click', () => {
      const next = shell.classList.toggle('sidebar-collapsed');
      localStorage.setItem('janbo_btg_sidebar_collapsed', next ? '1' : '0');
      const activeLink = document.querySelector('#sidebar-nav .nav-link.active');
      requestAnimationFrame(() => updateSidebarPill(activeLink));
    });
  }

  // Tooltip otomatis saat sidebar dalam mode ramping
  document.querySelectorAll('#sidebar-nav .nav-link').forEach((link) => {
    const label = link.querySelector('.nav-label')?.textContent?.trim();
    if (label) link.setAttribute('title', label);
  });

  const btnTheme = document.getElementById('btn-theme-toggle');
  if (btnTheme) {
    btnTheme.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      const next = current === 'dark' ? 'light' : 'dark';
      playClickSound('theme');
      wipeTheme(btnTheme, () => applyTheme(next));
      toast(`Tema diubah ke ${next === 'dark' ? 'Dark Mode' : 'Light Mode'}`, 'info', 1800);
    });
  }

  // Suara klik halus global untuk tombol & link sidebar
  document.addEventListener('click', (e) => {
    if (e.target.closest('button:not(#btn-theme-toggle), .nav-link, [data-tab], [data-view]')) {
      playClickSound('tap');
    }
  });

  const periodeSelect = document.getElementById('periode-selector');
  if (periodeSelect) {
    periodeSelect.addEventListener('change', (e) => {
      setActivePeriodeId(e.target.value);
      toast(`Periode aktif: ${e.target.options[e.target.selectedIndex].text}`, 'success', 2000);
      navigate();
    });
  }

  document.querySelectorAll('[data-modal-close]').forEach((el) => {
    el.addEventListener('click', closeModal);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
}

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
