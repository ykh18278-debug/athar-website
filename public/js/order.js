/**
 * Athar (أثر) Order Form: Dynamic Colors, Contrast Check, Live Preview, Validation, Summary & Submit
 */
import {
  DEFAULT_PALETTES,
  applySiteColors,
  contrastRatio,
  escapeHtml,
  getReadableTextColor
} from '/js/app.js';

const MAX_FILE_BYTES = 3 * 1024 * 1024; // 3 MB
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

let activeColorSets = { ...DEFAULT_PALETTES };
let customColorsTouched = false;

function getContrastStatus(primary, accent) {
  const onPrimary = getReadableTextColor(primary);
  const onAccent = getReadableTextColor(accent);
  const ratioPrimary = contrastRatio(primary, onPrimary);
  const ratioAccent = contrastRatio(accent, onAccent);
  const minRatio = Math.min(ratioPrimary, ratioAccent);
  return { onPrimary, onAccent, minRatio };
}

function updateLivePreview() {
  const businessType = document.getElementById('business_type')?.value || 'other';
  const primary = document.getElementById('color_primary')?.value || '#2F5D8A';
  const accent = document.getElementById('color_accent')?.value || '#E9A15B';
  const secondary = document.getElementById('color_secondary')?.value || '#4FA39A';

  document.getElementById('hex_primary').textContent = primary.toUpperCase();
  document.getElementById('hex_accent').textContent = accent.toUpperCase();
  document.getElementById('hex_secondary').textContent = secondary.toUpperCase();

  // Apply dynamic colors to the order page accents + mini preview card
  applySiteColors({ primary, secondary, accent });

  const preview = document.getElementById('mini-site-preview');
  const { onPrimary, onAccent, minRatio } = getContrastStatus(primary, accent);
  if (preview) {
    preview.style.setProperty('--preview-primary', primary);
    preview.style.setProperty('--preview-accent', accent);
    preview.style.setProperty('--preview-on-primary', onPrimary);
    preview.style.setProperty('--preview-on-accent', onAccent);

    const titles = {
      photographer: { brand: 'عدسة للإبداع', hero: 'معرض أعمال احترافي يبرز صورك', cta: 'احجز جلسة الآن' },
      teacher: { brand: 'أكاديمية النخبة', hero: 'جداول الحصص والمذكرات في مكان واحد', cta: 'احجز مكانك' },
      store: { brand: 'متجر نسمة', hero: 'تسوّق أحدث المنتجات بسهولة وأمان', cta: 'تصفح المنتجات' },
      other: { brand: 'مشروعك المميز', hero: 'واجهة عصرية تعرّف عملاءك بخدماتك', cta: 'تواصل معنا' }
    };
    const info = titles[businessType] || titles.other;
    document.getElementById('preview-brand').textContent = info.brand;
    document.getElementById('preview-hero-title').textContent = info.hero;
    document.getElementById('preview-cta').textContent = info.cta;
  }

  const contrastEl = document.getElementById('contrast-status');
  if (contrastEl) {
    if (minRatio < 4.5) {
      contrastEl.className = 'contrast-pill warn';
      contrastEl.textContent = `تم ضبط لون النص تلقائياً للحفاظ على القراءة (نسبة التباين ${minRatio.toFixed(1)}:1 — يُفضّل لون أغمق أو أفتح قليلاً لراحة أكبر للعين).`;
    } else {
      contrastEl.className = 'contrast-pill';
      contrastEl.textContent = `تباين الألوان ممتاز ومريح للقراءة (${minRatio.toFixed(1)}:1) ✓`;
    }
  }
}

function applyPaletteForBusiness(type, force = false) {
  if (!force && customColorsTouched) return;
  const set = activeColorSets[type] || DEFAULT_PALETTES[type] || DEFAULT_PALETTES.other;
  const p = document.getElementById('color_primary');
  const a = document.getElementById('color_accent');
  const s = document.getElementById('color_secondary');
  if (p) p.value = set.primary;
  if (a) a.value = set.accent;
  if (s) s.value = set.secondary || '#4FA39A';
  updateLivePreview();
}

function validateFile(fileInput) {
  const file = fileInput?.files?.[0];
  if (!file) return { valid: true, file: null };
  if (!ALLOWED_MIME.has(file.type)) {
    return { valid: false, message: 'نوع الملف غير مدعوم. يُسمح فقط بصور PNG أو JPG أو WebP.' };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { valid: false, message: 'حجم الصورة يتجاوز الحد الأقصى (3 ميجابايت).' };
  }
  return { valid: true, file };
}

function validateForm() {
  const errors = {};
  const name = document.getElementById('customer_name').value.trim();
  const whatsappRaw = document.getElementById('whatsapp').value.trim();
  const whatsappClean = whatsappRaw.replace(/[\s\-()]/g, '');
  const businessType = document.getElementById('business_type').value;
  const pkgSlug = document.getElementById('package_slug').value;
  const details = document.getElementById('details').value.trim();
  const fileCheck = validateFile(document.getElementById('sample_file'));

  if (name.length < 3 || name.length > 80) {
    errors.customer_name = 'يرجى إدخال الاسم الكامل (من 3 إلى 80 حرفاً).';
  }
  if (!/^\+?[0-9]{8,15}$/.test(whatsappClean)) {
    errors.whatsapp = 'يرجى إدخال رقم واتساب صحيح (8 إلى 15 رقماً، مثال: 01012345678 أو +201012345678).';
  }
  if (!businessType) {
    errors.business_type = 'يرجى اختيار نوع النشاط.';
  }
  if (!pkgSlug) {
    errors.package_slug = 'يرجى اختيار الباقة المناسبة.';
  }
  if (details.length < 15 || details.length > 2000) {
    errors.details = 'يرجى كتابة تفاصيل المشروع بوضوح (15 حرفاً على الأقل).';
  }
  if (!fileCheck.valid) {
    errors.sample_file = fileCheck.message;
  }

  // Render field errors
  ['customer_name', 'whatsapp', 'business_type', 'package_slug', 'details', 'sample_file'].forEach((id) => {
    const input = document.getElementById(id);
    const errEl = document.getElementById(`err_${id}`);
    if (errEl) errEl.textContent = errors[id] || '';
    if (input) input.classList.toggle('invalid', Boolean(errors[id]));
  });

  return { valid: Object.keys(errors).length === 0, file: fileCheck.file };
}

function populatePackages(packages) {
  const select = document.getElementById('package_slug');
  if (!select || !Array.isArray(packages)) return;

  const params = new URLSearchParams(window.location.search);
  const prePkg = params.get('package');

  select.innerHTML = '<option value="">اختر الباقة...</option>' + packages.map((pkg) => {
    const val = pkg.slug || String(pkg.id);
    const selected = prePkg === val || prePkg === String(pkg.id) ? 'selected' : '';
    return `<option value="${escapeHtml(val)}" ${selected}>${escapeHtml(pkg.name)} — ${escapeHtml(pkg.price_label)}</option>`;
  }).join('');
}

window.addEventListener('athar:data-ready', (e) => {
  const data = e.detail;
  if (data?.colorSets) {
    for (const c of data.colorSets) {
      activeColorSets[c.business_type] = {
        label: c.label,
        primary: c.primary_color,
        accent: c.accent_color,
        secondary: c.secondary_color || '#4FA39A'
      };
    }
  }
  if (data?.packages) {
    populatePackages(data.packages);
  }
  const typeSelect = document.getElementById('business_type');
  if (typeSelect) {
    applyPaletteForBusiness(typeSelect.value, true);
  }
});

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const preType = params.get('type');
  const typeSelect = document.getElementById('business_type');
  if (typeSelect && preType && DEFAULT_PALETTES[preType]) {
    typeSelect.value = preType;
  }

  typeSelect?.addEventListener('change', () => {
    customColorsTouched = false;
    applyPaletteForBusiness(typeSelect.value, true);
  });

  ['color_primary', 'color_accent', 'color_secondary'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', () => {
      customColorsTouched = true;
      updateLivePreview();
    });
  });

  document.getElementById('reset-palette-btn')?.addEventListener('click', () => {
    customColorsTouched = false;
    applyPaletteForBusiness(typeSelect?.value || 'other', true);
  });

  document.getElementById('sample_file')?.addEventListener('change', () => {
    const check = validateFile(document.getElementById('sample_file'));
    const errEl = document.getElementById('err_sample_file');
    if (errEl) errEl.textContent = check.valid ? '' : check.message;
  });

  // Fallback package options if site data hasn't loaded yet
  if (window.__ATHAR_SITE_DATA__?.packages) {
    populatePackages(window.__ATHAR_SITE_DATA__.packages);
  }
  applyPaletteForBusiness(typeSelect?.value || 'teacher', true);

  const form = document.getElementById('order-form');
  const summaryModal = document.getElementById('summary-modal');
  const summaryBody = document.getElementById('summary-body');
  const confirmBtn = document.getElementById('confirm-submit-btn');

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const { valid, file } = validateForm();
    if (!valid) return;

    const pkgSelect = document.getElementById('package_slug');
    const pkgText = pkgSelect.options[pkgSelect.selectedIndex]?.textContent || '';
    const bizSelect = document.getElementById('business_type');
    const bizText = bizSelect.options[bizSelect.selectedIndex]?.textContent || '';

    const primary = document.getElementById('color_primary').value;
    const accent = document.getElementById('color_accent').value;
    const secondary = document.getElementById('color_secondary').value;

    summaryBody.innerHTML = `
      <div style="display:grid;gap:0.7rem;font-size:0.96rem;">
        <div><strong>الاسم:</strong> ${escapeHtml(document.getElementById('customer_name').value.trim())}</div>
        <div><strong>رقم الواتساب:</strong> <span dir="ltr">${escapeHtml(document.getElementById('whatsapp').value.trim())}</span></div>
        <div><strong>نوع النشاط:</strong> ${escapeHtml(bizText)}</div>
        <div><strong>الباقة المختارة:</strong> ${escapeHtml(pkgText)}</div>
        <div><strong>الألوان المختارة:</strong>
          <span style="display:inline-flex;gap:8px;vertical-align:middle;margin-inline-start:6px;">
            <span title="الأساسي" style="width:20px;height:20px;border-radius:6px;background:${escapeHtml(primary)};border:1px solid var(--border);display:inline-block;"></span>
            <span title="الثانوي" style="width:20px;height:20px;border-radius:6px;background:${escapeHtml(secondary)};border:1px solid var(--border);display:inline-block;"></span>
            <span title="الأزرار" style="width:20px;height:20px;border-radius:6px;background:${escapeHtml(accent)};border:1px solid var(--border);display:inline-block;"></span>
          </span>
        </div>
        <div><strong>ملف الشعار / النموذج:</strong> ${file ? escapeHtml(file.name) : 'لم يتم إرفاق ملف'}</div>
        <div style="background:var(--surface-alt);padding:0.85rem;border-radius:10px;">
          <strong>التفاصيل:</strong><br>${escapeHtml(document.getElementById('details').value.trim())}
        </div>
      </div>
    `;
    summaryModal.classList.add('open');
  });

  summaryModal?.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => summaryModal.classList.remove('open'));
  });

  confirmBtn?.addEventListener('click', async () => {
    const alertBox = document.getElementById('order-alert');
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'جاري إرسال الطلب...';

    try {
      const fd = new FormData();
      fd.append('customer_name', document.getElementById('customer_name').value.trim());
      fd.append('whatsapp', document.getElementById('whatsapp').value.trim());
      fd.append('business_type', document.getElementById('business_type').value);
      fd.append('package_slug', document.getElementById('package_slug').value);
      fd.append('details', document.getElementById('details').value.trim());
      fd.append('primary_color', document.getElementById('color_primary').value);
      fd.append('secondary_color', document.getElementById('color_secondary').value);
      fd.append('accent_color', document.getElementById('color_accent').value);
      const file = document.getElementById('sample_file').files?.[0];
      if (file) fd.append('sample_file', file);

      const res = await fetch('/api/public/orders', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر إرسال الطلب، يرجى التحقق من البيانات.');
      }

      summaryModal.classList.remove('open');
      form.reset();
      document.getElementById('order-success-box').hidden = false;
      document.getElementById('order-form-card').hidden = true;
      document.getElementById('created-order-code').textContent = data.order_code;
      const trackLink = document.getElementById('go-track-link');
      if (trackLink) {
        trackLink.href = `/track?code=${encodeURIComponent(data.order_code)}`;
      }
    } catch (err) {
      summaryModal.classList.remove('open');
      if (alertBox) {
        alertBox.hidden = false;
        alertBox.className = 'alert alert-error';
        alertBox.textContent = err.message;
      }
    } finally {
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'تأكيد وإرسال الطلب';
    }
  });

  document.getElementById('copy-order-code')?.addEventListener('click', async () => {
    const code = document.getElementById('created-order-code')?.textContent;
    if (!code) return;
    await navigator.clipboard.writeText(code).catch(() => {});
    const btn = document.getElementById('copy-order-code');
    if (btn) btn.textContent = 'تم النسخ ✓';
  });
});
