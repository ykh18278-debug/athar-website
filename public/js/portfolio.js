/**
 * 3D Perspective Gallery & Interactive Live Demo Previews
 */
import { escapeHtml, initTiltCards, isReducedMotion, isWeakDevice } from '/js/app.js';

function init3DGallery(items) {
  const stage = document.getElementById('gallery-3d-stage');
  if (!stage || !items.length) return;

  let active = 0;
  stage.innerHTML = items.map((item, i) => `
    <div class="gallery-3d-slide" data-index="${i}" data-demo-slug="${escapeHtml(item.slug || item.category)}">
      <img class="gallery-3d-img" src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}" width="800" height="520" loading="lazy">
      <div class="gallery-3d-caption">
        <div>
          <strong>${escapeHtml(item.title)}</strong>
          <div style="font-size:0.84rem;color:var(--text-muted)">${escapeHtml(item.badge || 'نموذج تجريبي - Demo')}</div>
        </div>
        <button type="button" class="btn btn-sm btn-accent open-demo-btn" data-slug="${escapeHtml(item.slug || item.category)}">
          معاينة تفاعلية
        </button>
      </div>
    </div>
  `).join('');

  const slides = Array.from(stage.querySelectorAll('.gallery-3d-slide'));

  function updatePositions() {
    if (isReducedMotion() || isWeakDevice()) return;
    const total = slides.length;
    slides.forEach((slide, i) => {
      let diff = i - active;
      if (diff > total / 2) diff -= total;
      if (diff < -total / 2) diff += total;
      if (diff === 0) slide.setAttribute('data-pos', '0');
      else if (diff === -1) slide.setAttribute('data-pos', '-1');
      else if (diff === 1) slide.setAttribute('data-pos', '1');
      else slide.setAttribute('data-pos', 'hidden');
    });
  }
  updatePositions();

  slides.forEach((slide, i) => {
    slide.addEventListener('click', (e) => {
      if (e.target.closest('.open-demo-btn')) return;
      active = i;
      updatePositions();
    });
  });

  document.getElementById('gallery-prev')?.addEventListener('click', () => {
    active = (active - 1 + slides.length) % slides.length;
    updatePositions();
  });
  document.getElementById('gallery-next')?.addEventListener('click', () => {
    active = (active + 1) % slides.length;
    updatePositions();
  });
}

function renderPortfolioGrid(items) {
  const grid = document.getElementById('portfolio-grid');
  if (!grid || !items.length) return;

  grid.innerHTML = items.map((item) => `
    <article class="card portfolio-card tilt-card">
      <div class="portfolio-thumb">
        <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}" width="800" height="520" loading="lazy">
        <span class="demo-ribbon">${escapeHtml(item.badge || 'نموذج تجريبي (Demo)')}</span>
      </div>
      <div class="portfolio-body">
        <div class="portfolio-meta">
          <span>${escapeHtml(item.category_label || item.category)}</span>
          <span style="display:inline-flex;gap:4px;align-items:center;">
            <span style="width:12px;height:12px;border-radius:50%;background:${escapeHtml(item.primary_color || '#2F5D8A')}"></span>
            <span style="width:12px;height:12px;border-radius:50%;background:${escapeHtml(item.accent_color || '#E9A15B')}"></span>
          </span>
        </div>
        <h3>${escapeHtml(item.title)}</h3>
        <p>${escapeHtml(item.description)}</p>
        <div class="portfolio-actions">
          <button type="button" class="btn btn-sm btn-primary open-demo-btn" data-slug="${escapeHtml(item.slug || item.category)}">
            تجربة النموذج الحي
          </button>
          <a class="btn btn-sm btn-outline" href="/order?type=${encodeURIComponent(item.business_type || 'other')}">
            اطلب موقعاً مشابهاً
          </a>
        </div>
      </div>
    </article>
  `).join('');
  initTiltCards();
}

function getDemoTemplate(slug) {
  if (slug.includes('photographer')) {
    return {
      title: 'استوديو عدسة — نموذج تجريبي (Demo)',
      html: `
        <div style="background:#2B2D42;color:#fff;padding:1.25rem;border-radius:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
            <strong>استوديو عدسة للتصوير الفوتوغرافي</strong>
            <span style="background:#D4A373;color:#1F2933;padding:0.2rem 0.7rem;border-radius:999px;font-size:0.8rem;font-weight:700;">Demo تجريبي</span>
          </div>
          <p style="opacity:0.88;margin:0 0 1rem;">معرض أعمال احترافي يبرز جلسات التصوير مع حجز سريع عبر واتساب.</p>
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:0.75rem;">
            <img src="/images/demo-photographer.webp" alt="لقطة تجريبية 1" style="border-radius:10px;width:100%;" loading="lazy">
            <img src="/images/demo-photographer-2.webp" alt="لقطة تجريبية 2" style="border-radius:10px;width:100%;" loading="lazy">
          </div>
          <div style="margin-top:1rem;display:flex;gap:0.6rem;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" style="background:#D4A373;color:#1F2933;" onclick="this.textContent='تم إرسال طلب حجز تجريبي ✓'">احجز جلسة تصوير (تجريبي)</button>
          </div>
        </div>
      `
    };
  }
  if (slug.includes('teacher')) {
    return {
      title: 'أكاديمية النخبة — نموذج تجريبي (Demo)',
      html: `
        <div style="border:1px solid var(--border);border-radius:14px;overflow:hidden;">
          <div style="background:#2F5D8A;color:#fff;padding:1rem 1.25rem;display:flex;justify-content:space-between;align-items:center;">
            <strong>منصة أ. كريم للرياضيات — نموذج تجريبي</strong>
            <span style="background:#E9A15B;color:#1F2933;padding:0.2rem 0.7rem;border-radius:999px;font-size:0.8rem;font-weight:700;">Demo</span>
          </div>
          <div style="padding:1.15rem;">
            <h4 style="margin:0 0 0.65rem;">جدول الحصص الأسبوعي</h4>
            <div style="display:grid;gap:0.5rem;margin-bottom:1rem;">
              <div style="display:flex;justify-content:space-between;padding:0.6rem;background:var(--surface-alt);border-radius:8px;">
                <span>الأحد & الأربعاء — 4:00 م (الصف الثالث الثانوي)</span>
                <button type="button" class="btn btn-sm btn-accent" onclick="this.textContent='تم الحجز تجريبياً ✓'">احجز مقعد</button>
              </div>
              <div style="display:flex;justify-content:space-between;padding:0.6rem;background:var(--surface-alt);border-radius:8px;">
                <span>الاثنين & الخميس — 6:00 م (مراجعة شاملة)</span>
                <button type="button" class="btn btn-sm btn-accent" onclick="this.textContent='تم الحجز تجريبياً ✓'">احجز مقعد</button>
              </div>
            </div>
            <h4 style="margin:0 0 0.5rem;">المذكرات الدراسية المتاحة للتحميل</h4>
            <button type="button" id="demo-download-note" class="btn btn-sm btn-primary">تحميل مذكرة المراجعة (ملف تجريبي)</button>
          </div>
        </div>
      `
    };
  }
  return {
    title: 'متجر نسمة — نموذج تجريبي (Demo)',
    html: `
      <div style="border:1px solid var(--border);border-radius:14px;overflow:hidden;">
        <div style="background:#2F6F62;color:#fff;padding:1rem 1.25rem;display:flex;justify-content:space-between;align-items:center;">
          <strong>متجر نسمة للمنتجات اليدوية</strong>
          <span id="demo-cart-count" style="background:#F2A65A;color:#1F2933;padding:0.25rem 0.8rem;border-radius:999px;font-weight:800;">السلة: 0 منتج</span>
        </div>
        <div style="padding:1.15rem;display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:0.85rem;">
          <div style="padding:0.85rem;border:1px solid var(--border);border-radius:12px;">
            <strong>شمعة عطرية طبيعية</strong>
            <div style="color:#2F6F62;font-weight:800;margin:0.35rem 0;">180 ج.م (مثال)</div>
            <button type="button" class="btn btn-sm btn-primary demo-add-cart">أضف للسلة</button>
          </div>
          <div style="padding:0.85rem;border:1px solid var(--border);border-radius:12px;">
            <strong>حقيبة قماشية مطرزة</strong>
            <div style="color:#2F6F62;font-weight:800;margin:0.35rem 0;">320 ج.م (مثال)</div>
            <button type="button" class="btn btn-sm btn-primary demo-add-cart">أضف للسلة</button>
          </div>
        </div>
      </div>
    `
  };
}

function bindDemoModal() {
  const modal = document.getElementById('demo-modal');
  const titleEl = document.getElementById('demo-modal-title');
  const bodyEl = document.getElementById('demo-modal-body');
  if (!modal || !titleEl || !bodyEl) return;

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.open-demo-btn');
    if (!btn) return;
    const tpl = getDemoTemplate(btn.dataset.slug || '');
    titleEl.textContent = tpl.title;
    bodyEl.innerHTML = tpl.html;
    modal.classList.add('open');

    // Interactive handlers inside demo modal
    let count = 0;
    bodyEl.querySelectorAll('.demo-add-cart').forEach((addBtn) => {
      addBtn.addEventListener('click', () => {
        count += 1;
        const badge = document.getElementById('demo-cart-count');
        if (badge) badge.textContent = `السلة: ${count} منتج`;
      });
    });

    const dlBtn = document.getElementById('demo-download-note');
    if (dlBtn) {
      dlBtn.addEventListener('click', () => {
        const blob = new Blob(
          ['مذكرة تجريبية - أكاديمية النخبة (نموذج عرض من منصة أثر Athar)\nالموضوع: ملخص القوانين الأساسية\nهذا الملف مثال توضيحي لإمكانية تحميل المذكرات لطلابك.'],
          { type: 'text/plain;charset=utf-8' }
        );
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'sample-study-note-demo.txt';
        a.click();
        URL.revokeObjectURL(url);
      });
    }
  });

  modal.querySelectorAll('[data-close-modal]').forEach((closeBtn) => {
    closeBtn.addEventListener('click', () => modal.classList.remove('open'));
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.remove('open');
  });
}

window.addEventListener('athar:data-ready', (e) => {
  const items = e.detail?.portfolio || [];
  if (items.length) {
    init3DGallery(items);
    renderPortfolioGrid(items);
  }
});

document.addEventListener('DOMContentLoaded', () => {
  bindDemoModal();
});
