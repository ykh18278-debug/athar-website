import { escapeHtml } from '/js/app.js';

const STATUS_LABELS = {
  new: { label: 'جديد', cls: 'status-new' },
  in_progress: { label: 'قيد التنفيذ', cls: 'status-in_progress' },
  done: { label: 'مكتمل', cls: 'status-done' }
};

const SETTING_LABELS = {
  slogan: 'الشعار اللفظي (Slogan)',
  hero_title: 'عنوان البطل الرئيسي (Hero)',
  hero_subtitle: 'وصف البطل الرئيسي',
  about_title: 'عنوان قسم التعريف',
  about_desc: 'وصف قسم التعريف',
  cta_title: 'عنوان قسم اطلب موقعك',
  cta_subtitle: 'وصف قسم اطلب موقعك',
  primary_color: 'اللون الأساسي للموقع',
  secondary_color: 'اللون الثانوي للموقع',
  accent_color: 'لون الأزرار الرئيسي',
  contact_whatsapp: 'رقم واتساب التواصل',
  contact_phone: 'رقم الهاتف',
  contact_email: 'البريد الإلكتروني'
};

let lastUnseenCount = 0;
let pollTimer = null;

function showAlert(msg, type = 'error') {
  const el = document.getElementById('admin-alert');
  if (!el) return;
  el.hidden = false;
  el.className = `alert alert-${type}`;
  el.textContent = msg;
}

function clearAlert() {
  const el = document.getElementById('admin-alert');
  if (el) el.hidden = true;
}

function showToast(msg) {
  const toast = document.getElementById('admin-toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.hidden = false;
  setTimeout(() => { toast.hidden = true; }, 4500);
}

async function api(url, opts = {}) {
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'حدث خطأ غير متوقع.');
  return data;
}

async function checkAuthState() {
  const status = await api('/api/admin/auth/status');
  if (status.setupLockedRemote) {
    showAlert('لأمانك، الإعداد عبر الويب معطّل على الاستضافة العامة. أنشئ حساب المدير من الطرفية بالأمر: node scripts/create-admin.js', 'info');
  }
  document.getElementById('setup-panel').hidden = !status.needsSetup;
  document.getElementById('login-panel').hidden = status.needsSetup || status.authenticated;
  document.getElementById('dashboard-panel').hidden = !status.authenticated;
  document.getElementById('logout-btn').hidden = !status.authenticated;
  document.getElementById('admin-notif-wrap').hidden = !status.authenticated;

  if (status.authenticated) {
    document.getElementById('admin-username-label').textContent = status.username;
    await loadAllAdminData();
    startNotificationsPolling();
  }
}

async function loadNotifications() {
  try {
    const data = await api('/api/admin/notifications');
    const badge = document.getElementById('notif-badge');
    const list = document.getElementById('notif-list');
    if (data.unseenCount > 0) {
      badge.hidden = false;
      badge.textContent = String(data.unseenCount);
      if (data.unseenCount > lastUnseenCount) {
        showToast(`لديك ${data.unseenCount} طلب جديد بانتظار المراجعة!`);
      }
    } else {
      badge.hidden = true;
    }
    lastUnseenCount = data.unseenCount;

    list.innerHTML = data.recentUnseen.length
      ? data.recentUnseen.map((o) => `
          <div style="padding:0.5rem;border-radius:8px;background:var(--surface-alt);">
            <strong dir="ltr">${escapeHtml(o.order_code)}</strong> — ${escapeHtml(o.customer_name)}
            <div style="font-size:0.8rem;color:var(--text-muted);">${escapeHtml(o.package_name)}</div>
          </div>
        `).join('')
      : '<div style="color:var(--text-muted);">لا توجد إشعارات غير مقروءة حالياً.</div>';
  } catch {
    // ignore background polling errors
  }
}

function startNotificationsPolling() {
  loadNotifications();
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(loadNotifications, 12000);
}

async function loadOrders() {
  const q = document.getElementById('order-search').value.trim();
  const status = document.getElementById('order-filter-status').value;
  const biz = document.getElementById('order-filter-biz').value;
  const qs = new URLSearchParams({ q, status, business_type: biz });
  const { orders } = await api(`/api/admin/orders?${qs.toString()}`);

  const list = document.getElementById('admin-orders-list');
  if (!orders.length) {
    list.innerHTML = '<div class="card" style="text-align:center;color:var(--text-muted);">لا توجد طلبات مطابقة.</div>';
    return;
  }

  list.innerHTML = orders.map((o) => {
    const st = STATUS_LABELS[o.status] || STATUS_LABELS.new;
    return `
      <article class="card order-item-card" data-order-id="${o.id}">
        <div class="order-item-head">
          <div>
            <strong dir="ltr" style="font-size:1.1rem;">${escapeHtml(o.order_code)}</strong>
            ${o.is_seen ? '' : '<span class="status-badge status-new" style="margin-inline-start:0.5rem;">جديد (غير مقروء)</span>'}
            <div style="font-size:0.86rem;color:var(--text-muted);">${escapeHtml(new Date(o.created_at).toLocaleString('ar-EG'))}</div>
          </div>
          <span class="status-badge ${st.cls}"><span class="status-dot"></span>${st.label}</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:0.75rem;font-size:0.93rem;">
          <div><strong>العميل:</strong> ${escapeHtml(o.customer_name)}</div>
          <div><strong>واتساب:</strong> <span dir="ltr">${escapeHtml(o.whatsapp)}</span></div>
          <div><strong>النشاط:</strong> ${escapeHtml(o.business_type)}</div>
          <div><strong>الباقة:</strong> ${escapeHtml(o.package_name)}</div>
        </div>
        <div style="background:var(--surface-alt);padding:0.75rem;border-radius:10px;font-size:0.93rem;">
          <strong>التفاصيل:</strong> ${escapeHtml(o.details)}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:1rem;align-items:center;">
          <div>
            <strong>الألوان:</strong>
            <span style="display:inline-flex;gap:6px;vertical-align:middle;">
              <span style="width:18px;height:18px;border-radius:4px;background:${escapeHtml(o.primary_color)};border:1px solid var(--border);display:inline-block;"></span>
              <span style="width:18px;height:18px;border-radius:4px;background:${escapeHtml(o.secondary_color)};border:1px solid var(--border);display:inline-block;"></span>
              <span style="width:18px;height:18px;border-radius:4px;background:${escapeHtml(o.accent_color)};border:1px solid var(--border);display:inline-block;"></span>
            </span>
          </div>
          ${o.sample_file_path ? `<a class="btn btn-sm btn-outline" href="/api/admin/orders/${o.id}/sample" target="_blank">عرض الصورة المرفقة (${escapeHtml(o.sample_file_name || 'صورة')})</a>` : ''}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:0.65rem;align-items:center;">
          <select class="input order-status-select" style="width:auto;min-width:150px;">
            <option value="new" ${o.status === 'new' ? 'selected' : ''}>جديد</option>
            <option value="in_progress" ${o.status === 'in_progress' ? 'selected' : ''}>قيد التنفيذ</option>
            <option value="done" ${o.status === 'done' ? 'selected' : ''}>مكتمل</option>
          </select>
          <input class="input order-note-input" type="text" value="${escapeHtml(o.client_note)}" placeholder="ملاحظة تظهر للعميل عند التتبع..." style="flex:1;min-width:200px;">
          <button type="button" class="btn btn-sm btn-primary save-order-btn">حفظ التحديث</button>
          <button type="button" class="btn btn-sm btn-outline delete-order-btn" style="color:#DC2626;">حذف</button>
        </div>
      </article>
    `;
  }).join('');

  list.querySelectorAll('.save-order-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const card = btn.closest('[data-order-id]');
      const id = card.dataset.orderId;
      const statusVal = card.querySelector('.order-status-select').value;
      const noteVal = card.querySelector('.order-note-input').value;
      await api(`/api/admin/orders/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: statusVal, client_note: noteVal, is_seen: true })
      });
      showToast('تم تحديث حالة الطلب بنجاح ✓');
      await loadOrders();
      await loadNotifications();
    });
  });

  list.querySelectorAll('.delete-order-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('هل أنت متأكد من حذف هذا الطلب نهائياً؟')) return;
      const id = btn.closest('[data-order-id]').dataset.orderId;
      await api(`/api/admin/orders/${id}`, { method: 'DELETE' });
      await loadOrders();
      await loadNotifications();
    });
  });
}

async function loadPackages() {
  const { packages } = await api('/api/admin/packages');
  const list = document.getElementById('admin-packages-list');
  list.innerHTML = packages.map((p) => `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
        <strong>${escapeHtml(p.name)}</strong>
        <span>${escapeHtml(p.price_label)}</span>
      </div>
      <div style="font-size:0.86rem;color:var(--text-muted);margin:0.4rem 0;">${escapeHtml(p.delivery_time)} — ${escapeHtml(p.slug)}</div>
      <div style="display:flex;gap:0.5rem;margin-top:0.75rem;">
        <button type="button" class="btn btn-sm btn-outline edit-pkg-btn" data-pkg='${escapeHtml(JSON.stringify(p))}'>تعديل</button>
        <button type="button" class="btn btn-sm btn-outline del-pkg-btn" data-id="${p.id}" style="color:#DC2626;">حذف</button>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.edit-pkg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = JSON.parse(btn.dataset.pkg);
      document.getElementById('pkg_id').value = p.id;
      document.getElementById('pkg_slug').value = p.slug;
      document.getElementById('pkg_slug').disabled = true;
      document.getElementById('pkg_name').value = p.name;
      document.getElementById('pkg_price').value = p.price_label;
      document.getElementById('pkg_delivery').value = p.delivery_time;
      document.getElementById('pkg_desc').value = p.description;
      document.getElementById('pkg_features').value = (p.features || []).join('\n');
      document.getElementById('pkg_featured').checked = Boolean(p.is_featured);
    });
  });

  list.querySelectorAll('.del-pkg-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('حذف هذه الباقة؟')) return;
      await api(`/api/admin/packages/${btn.dataset.id}`, { method: 'DELETE' });
      await loadPackages();
    });
  });
}

async function loadPortfolio() {
  const { portfolio } = await api('/api/admin/portfolio');
  const list = document.getElementById('admin-portfolio-list');
  list.innerHTML = portfolio.map((item) => `
    <div class="card">
      <div style="display:flex;gap:1rem;align-items:center;">
        <img src="${escapeHtml(item.image_url)}" alt="" width="110" height="72" style="width:110px;height:72px;object-fit:cover;border-radius:10px;">
        <div style="flex:1;">
          <strong>${escapeHtml(item.title)}</strong>
          <div style="font-size:0.85rem;color:var(--text-muted);">${escapeHtml(item.badge)} • ${escapeHtml(item.category_label)}</div>
        </div>
      </div>
      <div style="display:flex;gap:0.5rem;margin-top:0.75rem;">
        <button type="button" class="btn btn-sm btn-outline edit-port-btn" data-item='${escapeHtml(JSON.stringify(item))}'>تعديل</button>
        <button type="button" class="btn btn-sm btn-outline del-port-btn" data-id="${item.id}" style="color:#DC2626;">حذف</button>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.edit-port-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const it = JSON.parse(btn.dataset.item);
      document.getElementById('port_id').value = it.id;
      document.getElementById('port_title').value = it.title;
      document.getElementById('port_badge').value = it.badge;
      document.getElementById('port_biz').value = it.business_type;
      document.getElementById('port_cat_label').value = it.category_label;
      document.getElementById('port_desc').value = it.description;
      document.getElementById('port_primary').value = it.primary_color;
      document.getElementById('port_accent').value = it.accent_color;
      document.getElementById('port_image_url').value = it.image_url;
    });
  });

  list.querySelectorAll('.del-port-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('حذف هذا العمل من المعرض؟')) return;
      await api(`/api/admin/portfolio/${btn.dataset.id}`, { method: 'DELETE' });
      await loadPortfolio();
    });
  });
}

async function loadFaqs() {
  const { faqs } = await api('/api/admin/faqs');
  const list = document.getElementById('admin-faqs-list');
  list.innerHTML = faqs.map((f) => `
    <div class="card">
      <strong>${escapeHtml(f.question)}</strong>
      <p style="margin:0.4rem 0 0.75rem;color:var(--text-muted);">${escapeHtml(f.answer)}</p>
      <div style="display:flex;gap:0.5rem;">
        <button type="button" class="btn btn-sm btn-outline edit-faq-btn" data-faq='${escapeHtml(JSON.stringify(f))}'>تعديل</button>
        <button type="button" class="btn btn-sm btn-outline del-faq-btn" data-id="${f.id}" style="color:#DC2626;">حذف</button>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.edit-faq-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = JSON.parse(btn.dataset.faq);
      document.getElementById('faq_id').value = f.id;
      document.getElementById('faq_q').value = f.question;
      document.getElementById('faq_a').value = f.answer;
    });
  });

  list.querySelectorAll('.del-faq-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('حذف هذا السؤال؟')) return;
      await api(`/api/admin/faqs/${btn.dataset.id}`, { method: 'DELETE' });
      await loadFaqs();
    });
  });
}

async function loadSettings() {
  const { settings, colorSets } = await api('/api/admin/settings');
  const sWrap = document.getElementById('settings-fields');
  sWrap.innerHTML = Object.entries(SETTING_LABELS).map(([key, label]) => {
    const isColor = key.endsWith('_color');
    const val = settings[key] || '';
    return `
      <div class="field">
        <label for="set_${key}">${label}</label>
        <input id="set_${key}" name="${key}" class="input" type="${isColor ? 'color' : 'text'}" value="${escapeHtml(val)}">
      </div>
    `;
  }).join('');

  const cWrap = document.getElementById('colorsets-fields');
  cWrap.innerHTML = colorSets.map((c) => `
    <div class="card" style="padding:1rem;" data-biz="${escapeHtml(c.business_type)}">
      <div class="field" style="margin-bottom:0.6rem;">
        <label>النشاط (${escapeHtml(c.business_type)})</label>
        <input class="input cs-label" type="text" value="${escapeHtml(c.label)}">
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:0.5rem;">
        <div><span class="hint">الأساسي</span><input class="input cs-primary" type="color" value="${escapeHtml(c.primary_color)}"></div>
        <div><span class="hint">الثانوي</span><input class="input cs-secondary" type="color" value="${escapeHtml(c.secondary_color)}"></div>
        <div><span class="hint">الأزرار</span><input class="input cs-accent" type="color" value="${escapeHtml(c.accent_color)}"></div>
      </div>
    </div>
  `).join('');
}

async function loadAllAdminData() {
  await Promise.all([loadOrders(), loadPackages(), loadPortfolio(), loadFaqs(), loadSettings()]);
}

document.addEventListener('DOMContentLoaded', () => {
  checkAuthState().catch((err) => showAlert(err.message));

  document.getElementById('setup-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    try {
      await api('/api/admin/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: document.getElementById('setup_username').value.trim(),
          password: document.getElementById('setup_password').value
        })
      });
      await checkAuthState();
    } catch (err) {
      showAlert(err.message);
    }
  });

  document.getElementById('login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    try {
      await api('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: document.getElementById('login_username').value.trim(),
          password: document.getElementById('login_password').value
        })
      });
      await checkAuthState();
    } catch (err) {
      showAlert(err.message);
    }
  });

  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    await api('/api/admin/auth/logout', { method: 'POST' });
    if (pollTimer) clearInterval(pollTimer);
    await checkAuthState();
  });

  // Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab-panel').forEach((p) => {
        p.hidden = p.id !== `tab-${target}`;
      });
    });
  });

  // Notifications dropdown
  document.getElementById('notif-bell-btn')?.addEventListener('click', () => {
    const dd = document.getElementById('notif-dropdown');
    dd.hidden = !dd.hidden;
  });
  document.getElementById('mark-seen-btn')?.addEventListener('click', async () => {
    await api('/api/admin/notifications/mark-seen', { method: 'POST' });
    await loadNotifications();
    await loadOrders();
  });

  // Order filters
  document.getElementById('refresh-orders-btn')?.addEventListener('click', loadOrders);
  document.getElementById('order-filter-status')?.addEventListener('change', loadOrders);
  document.getElementById('order-filter-biz')?.addEventListener('change', loadOrders);
  document.getElementById('order-search')?.addEventListener('input', () => {
    clearTimeout(window.__searchT);
    window.__searchT = setTimeout(loadOrders, 250);
  });

  // Package form
  document.getElementById('pkg-reset-btn')?.addEventListener('click', () => {
    document.getElementById('package-form').reset();
    document.getElementById('pkg_id').value = '';
    document.getElementById('pkg_slug').disabled = false;
  });
  document.getElementById('package-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('pkg_id').value;
    const payload = {
      slug: document.getElementById('pkg_slug').value.trim(),
      name: document.getElementById('pkg_name').value.trim(),
      price_label: document.getElementById('pkg_price').value.trim(),
      delivery_time: document.getElementById('pkg_delivery').value.trim(),
      description: document.getElementById('pkg_desc').value.trim(),
      features: document.getElementById('pkg_features').value.split('\n').map((s) => s.trim()).filter(Boolean),
      is_featured: document.getElementById('pkg_featured').checked
    };
    if (id) {
      await api(`/api/admin/packages/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } else {
      await api('/api/admin/packages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    }
    document.getElementById('pkg-reset-btn').click();
    showToast('تم حفظ الباقة بنجاح ✓');
    await loadPackages();
  });

  // Portfolio form + WebP image upload
  document.getElementById('port-reset-btn')?.addEventListener('click', () => {
    document.getElementById('portfolio-form').reset();
    document.getElementById('port_id').value = '';
  });
  document.getElementById('portfolio-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    let imageUrl = document.getElementById('port_image_url').value.trim();
    const file = document.getElementById('port_image_file').files?.[0];
    if (file) {
      const fd = new FormData();
      fd.append('image', file);
      const upRes = await fetch('/api/admin/portfolio/upload', { method: 'POST', body: fd });
      const upData = await upRes.json();
      if (!upRes.ok) return showAlert(upData.error || 'فشل رفع الصورة.');
      imageUrl = upData.image_url;
    }

    const id = document.getElementById('port_id').value;
    const payload = {
      title: document.getElementById('port_title').value.trim(),
      badge: document.getElementById('port_badge').value.trim(),
      business_type: document.getElementById('port_biz').value,
      category_label: document.getElementById('port_cat_label').value.trim(),
      description: document.getElementById('port_desc').value.trim(),
      primary_color: document.getElementById('port_primary').value,
      accent_color: document.getElementById('port_accent').value,
      image_url: imageUrl
    };
    if (id) {
      await api(`/api/admin/portfolio/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } else {
      await api('/api/admin/portfolio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    }
    document.getElementById('port-reset-btn').click();
    showToast('تم حفظ عنصر المعرض ✓');
    await loadPortfolio();
  });

  // FAQ form
  document.getElementById('faq-reset-btn')?.addEventListener('click', () => {
    document.getElementById('faq-form').reset();
    document.getElementById('faq_id').value = '';
  });
  document.getElementById('faq-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('faq_id').value;
    const payload = {
      question: document.getElementById('faq_q').value.trim(),
      answer: document.getElementById('faq_a').value.trim()
    };
    if (id) {
      await api(`/api/admin/faqs/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } else {
      await api('/api/admin/faqs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    }
    document.getElementById('faq-reset-btn').click();
    showToast('تم حفظ السؤال ✓');
    await loadFaqs();
  });

  // Settings form
  document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const settings = {};
    e.target.querySelectorAll('input[name]').forEach((inp) => {
      settings[inp.name] = inp.value;
    });
    await api('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings })
    });
    showToast('تم تحديث نصوص وألوان الموقع ✓');
  });

  // Color sets form
  document.getElementById('colorsets-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const colorSets = Array.from(document.querySelectorAll('#colorsets-fields [data-biz]')).map((card) => ({
      business_type: card.dataset.biz,
      label: card.querySelector('.cs-label').value.trim(),
      primary_color: card.querySelector('.cs-primary').value,
      secondary_color: card.querySelector('.cs-secondary').value,
      accent_color: card.querySelector('.cs-accent').value
    }));
    await api('/api/admin/color-sets', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ colorSets })
    });
    showToast('تم تحديث ألوان الأنشطة ✓');
  });
});
