/**
 * Athar (أثر) Order Tracking Page
 */
import { escapeHtml } from '/js/app.js';

const STATUS_MAP = {
  new: { label: 'جديد', cls: 'status-new', desc: 'تم استلام طلبك بنجاح وجارٍ مراجعته من فريق أثر.' },
  in_progress: { label: 'قيد التنفيذ', cls: 'status-in_progress', desc: 'يعمل فريقنا حالياً على تصميم وتجهيز موقعك.' },
  done: { label: 'مكتمل', cls: 'status-done', desc: 'تم الانتهاء من تجهيز موقعك وتسليمه بنجاح!' }
};

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const codeInput = document.getElementById('track_code');
  const waInput = document.getElementById('track_whatsapp');
  if (params.get('code') && codeInput) {
    codeInput.value = params.get('code');
  }

  const form = document.getElementById('track-form');
  const resultBox = document.getElementById('track-result');
  const alertBox = document.getElementById('track-alert');

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.hidden = true;
    resultBox.hidden = true;

    const order_code = codeInput.value.trim().toUpperCase();
    const whatsapp = waInput.value.trim();

    if (!order_code || !whatsapp) {
      alertBox.hidden = false;
      alertBox.className = 'alert alert-error';
      alertBox.textContent = 'يرجى إدخال رقم الطلب ورقم الواتساب معاً.';
      return;
    }

    try {
      const res = await fetch('/api/public/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_code, whatsapp })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'لم يتم العثور على طلب مطابق لهذه البيانات.');
      }

      const st = STATUS_MAP[data.status] || STATUS_MAP.new;
      resultBox.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:1rem;">
          <div>
            <div style="font-size:0.86rem;color:var(--text-muted);">رقم الطلب</div>
            <strong dir="ltr" style="font-size:1.25rem;">${escapeHtml(data.order_code)}</strong>
          </div>
          <span class="status-badge ${st.cls}">
            <span class="status-dot"></span>
            ${st.label}
          </span>
        </div>
        <p style="margin:0 0 1rem;color:var(--text-muted);">${st.desc}</p>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:0.85rem;padding:1rem;border-radius:12px;background:var(--surface-alt);">
          <div><strong>اسم العميل:</strong><br>${escapeHtml(data.customer_name)}</div>
          <div><strong>الباقة:</strong><br>${escapeHtml(data.package_name || data.package_slug)}</div>
          <div><strong>تاريخ الطلب:</strong><br>${escapeHtml(new Date(data.created_at).toLocaleDateString('ar-EG'))}</div>
          <div><strong>الألوان المختارة:</strong><br>
            <span style="display:inline-flex;gap:6px;margin-top:4px;">
              <span style="width:18px;height:18px;border-radius:5px;background:${escapeHtml(data.primary_color)};border:1px solid var(--border);display:inline-block;"></span>
              <span style="width:18px;height:18px;border-radius:5px;background:${escapeHtml(data.secondary_color)};border:1px solid var(--border);display:inline-block;"></span>
              <span style="width:18px;height:18px;border-radius:5px;background:${escapeHtml(data.accent_color)};border:1px solid var(--border);display:inline-block;"></span>
            </span>
          </div>
        </div>
        ${data.client_note ? `<div class="alert alert-info" style="margin-top:1rem;margin-bottom:0;"><strong>ملاحظة الفريق:</strong> ${escapeHtml(data.client_note)}</div>` : ''}
      `;
      resultBox.hidden = false;
    } catch (err) {
      alertBox.hidden = false;
      alertBox.className = 'alert alert-error';
      alertBox.textContent = err.message;
    }
  });
});
