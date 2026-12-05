/**
 * Shared Athar (أثر) Frontend Runtime
 * - Theme switcher (Light / Dark)
 * - Mobile menu drawer
 * - Reduced motion & weak device detection
 * - Lightweight 3D tilt & lazy-loaded 3D hero
 * - Dynamic hydration of site settings, colors, packages, and FAQs from /api/public
 */

export const DEFAULT_PALETTES = {
  photographer: { label: 'مصور / مصمم / مستقل', primary: '#2B2D42', accent: '#D4A373', secondary: '#4FA39A' },
  teacher: { label: 'مدرس / مركز دروس', primary: '#2F5D8A', accent: '#E9A15B', secondary: '#4FA39A' },
  store: { label: 'متجر إلكتروني', primary: '#2F6F62', accent: '#F2A65A', secondary: '#4FA39A' },
  other: { label: 'نشاط تجاري / مشروع آخر', primary: '#2F5D8A', accent: '#E9A15B', secondary: '#4FA39A' }
};

export function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 47, g: 93, b: 138 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const srgb = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

export function contrastRatio(hex1, hex2) {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

export function getReadableTextColor(bgHex) {
  const whiteContrast = contrastRatio(bgHex, '#FFFFFF');
  const darkContrast = contrastRatio(bgHex, '#1F2933');
  return whiteContrast >= darkContrast ? '#FFFFFF' : '#1F2933';
}

export function isReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isWeakDevice() {
  const mem = navigator.deviceMemory;
  const cores = navigator.hardwareConcurrency;
  const saveData = navigator.connection?.saveData;
  const lowMem = typeof mem === 'number' && mem < 4;
  const lowCores = typeof cores === 'number' && cores < 4;
  return Boolean(saveData || lowMem || lowCores);
}

export function applySiteColors(colors = {}) {
  const root = document.documentElement;
  if (colors.primary) {
    root.style.setProperty('--primary', colors.primary);
    root.style.setProperty('--on-primary', getReadableTextColor(colors.primary));
  }
  if (colors.secondary) {
    root.style.setProperty('--secondary', colors.secondary);
    root.style.setProperty('--on-secondary', getReadableTextColor(colors.secondary));
  }
  if (colors.accent) {
    root.style.setProperty('--accent', colors.accent);
    root.style.setProperty('--on-accent', getReadableTextColor(colors.accent));
  }
}

function initThemeToggle() {
  const saved = localStorage.getItem('athar_theme');
  const theme = saved || 'light';
  document.documentElement.setAttribute('data-theme', theme);

  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  const updateIcon = (current) => {
    btn.setAttribute('aria-label', current === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي');
    btn.innerHTML = current === 'dark'
      ? '<span aria-hidden="true">☀️</span>'
      : '<span aria-hidden="true">🌙</span>';
  };
  updateIcon(theme);
  btn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('athar_theme', next);
    updateIcon(next);
  });
}

function initMobileMenu() {
  const toggle = document.getElementById('nav-toggle');
  const drawer = document.getElementById('mobile-nav');
  if (!toggle || !drawer) return;

  toggle.addEventListener('click', () => {
    const isOpen = drawer.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(isOpen));
    document.body.style.overflow = isOpen ? 'hidden' : '';
  });

  drawer.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      drawer.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
    });
  });
}

function markActiveNav() {
  const path = window.location.pathname.replace(/\.html$/, '') || '/';
  document.querySelectorAll('.nav-link').forEach((link) => {
    const href = new URL(link.href).pathname.replace(/\.html$/, '') || '/';
    if (href === path || (path === '/index' && href === '/')) {
      link.classList.add('active');
    }
  });
}

export function initTiltCards() {
  if (isReducedMotion() || isWeakDevice()) return;
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  if (isTouch) return;

  document.querySelectorAll('.tilt-card').forEach((card) => {
    if (card.dataset.tiltBound) return;
    card.dataset.tiltBound = '1';
    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `perspective(900px) rotateX(${(-y * 6).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg) translateY(-4px)`;
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });
}

function initHero3DLazy() {
  const stage = document.getElementById('hero-3d-stage');
  if (!stage) return;
  if (isReducedMotion() || isWeakDevice()) return;

  const fallbackImg = stage.querySelector('.hero-fallback-img');
  const load = () => {
    import('/js/hero3d.js')
      .then((mod) => mod.initHero3D(stage, fallbackImg))
      .catch(() => {});
  };

  if ('requestIdleCallback' in window) {
    requestIdleCallback(load, { timeout: 1200 });
  } else {
    setTimeout(load, 250);
  }
}

export async function fetchSiteData() {
  try {
    const res = await fetch('/api/public/site');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function hydrateSiteTextsAndColors(data) {
  if (!data) return;
  if (data.settings) {
    const s = data.settings;
    applySiteColors({
      primary: s.primary_color,
      secondary: s.secondary_color,
      accent: s.accent_color
    });
    document.querySelectorAll('[data-setting]').forEach((el) => {
      const key = el.dataset.setting;
      if (s[key]) {
        if (el.tagName === 'A' && el.dataset.hrefPrefix) {
          el.href = el.dataset.hrefPrefix + s[key];
          el.textContent = s[key];
        } else {
          el.textContent = s[key];
        }
      }
    });
  }
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function initDynamicPages(data) {
  // Services / Packages grid hydration
  const packagesContainer = document.getElementById('packages-grid');
  if (packagesContainer && data?.packages?.length) {
    packagesContainer.innerHTML = data.packages.map((pkg) => {
      const features = Array.isArray(pkg.features) ? pkg.features : [];
      return `
        <article class="card package-card tilt-card ${pkg.is_featured ? 'featured' : ''}">
          ${pkg.is_featured ? '<span class="package-badge">الأكثر طلباً</span>' : ''}
          <h3>${escapeHtml(pkg.name)}</h3>
          <p>${escapeHtml(pkg.description)}</p>
          <div class="package-price">${escapeHtml(pkg.price_label)}</div>
          <div class="package-delivery">⏱ مدة التسليم التقديرية: ${escapeHtml(pkg.delivery_time)}</div>
          <ul class="package-list">
            ${features.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}
          </ul>
          <a class="btn ${pkg.is_featured ? 'btn-accent' : 'btn-primary'}" href="/order?package=${encodeURIComponent(pkg.slug || pkg.id)}">
            اطلب هذه الباقة
          </a>
        </article>
      `;
    }).join('');
    initTiltCards();
  }

  // FAQ accordion hydration
  const faqContainer = document.getElementById('faq-list');
  if (faqContainer && data?.faqs?.length) {
    faqContainer.innerHTML = data.faqs.map((item, idx) => `
      <div class="faq-item ${idx === 0 ? 'open' : ''}">
        <button type="button" class="faq-question" aria-expanded="${idx === 0 ? 'true' : 'false'}">
          <span>${escapeHtml(item.question)}</span>
          <span class="faq-icon" aria-hidden="true">+</span>
        </button>
        <div class="faq-answer">
          <div class="faq-answer-inner">${escapeHtml(item.answer)}</div>
        </div>
      </div>
    `).join('');
  }

  // Bind FAQ accordion clicks
  document.querySelectorAll('.faq-question').forEach((btn) => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => {
      const item = btn.closest('.faq-item');
      const isOpen = item.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(isOpen));
    });
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  if (isReducedMotion()) document.documentElement.classList.add('reduced-motion');
  if (isWeakDevice()) document.documentElement.classList.add('weak-device');

  initThemeToggle();
  initMobileMenu();
  markActiveNav();
  initTiltCards();
  initHero3DLazy();

  const siteData = await fetchSiteData();
  window.__ATHAR_SITE_DATA__ = siteData;
  hydrateSiteTextsAndColors(siteData);
  initDynamicPages(siteData);
  window.dispatchEvent(new CustomEvent('athar:data-ready', { detail: siteData }));
});
