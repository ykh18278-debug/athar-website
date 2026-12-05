/**
 * Lightweight 3D Hero Canvas Scene for Athar (أثر)
 * Lazy-loaded ONLY on capable devices when reduced-motion is not enabled.
 */
export function initHero3D(container, fallbackImg) {
  if (!container) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'hero-3d-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);

  const badge = document.createElement('div');
  badge.className = 'hero-3d-badge';
  badge.textContent = 'مشهد ثلاثي الأبعاد تفاعلي — اسحب للتدوير';
  container.appendChild(badge);

  if (fallbackImg) {
    fallbackImg.style.opacity = '0.12';
  }

  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    const rect = container.getBoundingClientRect();
    width = Math.max(rect.width, 300);
    height = Math.max(rect.height, 220);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });

  // 3D Browser Slab + Floating Nodes
  const slabVertices = [
    [-1.4, -0.95, -0.14],
    [1.4, -0.95, -0.14],
    [1.4, 0.95, -0.14],
    [-1.4, 0.95, -0.14],
    [-1.4, -0.95, 0.14],
    [1.4, -0.95, 0.14],
    [1.4, 0.95, 0.14],
    [-1.4, 0.95, 0.14]
  ];

  const slabFaces = [
    [0, 1, 2, 3], // back
    [4, 5, 6, 7], // front
    [0, 1, 5, 4], // top
    [2, 3, 7, 6], // bottom
    [0, 3, 7, 4], // left
    [1, 2, 6, 5]  // right
  ];

  // Orbiting cubes/dots
  const satellites = [
    { base: [1.85, -0.7, 0.4], r: 12, colorVar: '--accent' },
    { base: [-1.8, 0.65, 0.55], r: 10, colorVar: '--secondary' },
    { base: [1.6, 0.85, -0.45], r: 8, colorVar: '--primary' },
    { base: [-1.65, -0.75, -0.35], r: 9, colorVar: '--accent' }
  ];

  let rotX = -0.22;
  let rotY = 0.35;
  let targetRotX = -0.22;
  let targetRotY = 0.35;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let visible = true;
  let rafId = null;

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) {
      const rect = canvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      targetRotY = 0.35 + nx * 0.45;
      targetRotX = -0.22 - ny * 0.35;
      return;
    }
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    targetRotY += dx * 0.01;
    targetRotX = Math.max(-1.0, Math.min(1.0, targetRotX + dy * 0.01));
  });

  canvas.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('pointercancel', () => { dragging = false; });

  function project([x, y, z], rx, ry) {
    // Rotate around Y
    const cy = Math.cos(ry);
    const sy = Math.sin(ry);
    const x1 = x * cy - z * sy;
    const z1 = x * sy + z * cy;
    // Rotate around X
    const cx = Math.cos(rx);
    const sx = Math.sin(rx);
    const y2 = y * cx - z1 * sx;
    const z2 = y * sx + z1 * cx;

    const fov = 4.6;
    const scale = (Math.min(width, height) * 0.42) * (fov / (fov + z2 + 2.4));
    return {
      x: width / 2 + x1 * scale,
      y: height / 2 + y2 * scale,
      z: z2,
      scale
    };
  }

  function getCssVar(name, fallback) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  }

  let t = 0;
  function render() {
    if (!visible || document.hidden) {
      rafId = null;
      return;
    }
    t += 0.016;
    if (!dragging) {
      rotY += (targetRotY + Math.sin(t * 0.7) * 0.12 - rotY) * 0.06;
      rotX += (targetRotX + Math.cos(t * 0.5) * 0.06 - rotX) * 0.06;
    } else {
      rotY += (targetRotY - rotY) * 0.2;
      rotX += (targetRotX - rotX) * 0.2;
    }

    ctx.clearRect(0, 0, width, height);

    const primary = getCssVar('--primary', '#2F5D8A');
    const secondary = getCssVar('--secondary', '#4FA39A');
    const accent = getCssVar('--accent', '#E9A15B');
    const surface = getCssVar('--surface', '#FFFFFF');
    const border = getCssVar('--border', '#DCE3EC');

    const projVerts = slabVertices.map((v) => project(v, rotX, rotY));

    // Sort faces painter's algorithm
    const sortedFaces = slabFaces
      .map((indices, idx) => {
        const avgZ = indices.reduce((sum, i) => sum + projVerts[i].z, 0) / indices.length;
        return { indices, idx, avgZ };
      })
      .sort((a, b) => b.avgZ - a.avgZ);

    for (const face of sortedFaces) {
      const pts = face.indices.map((i) => projVerts[i]);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();

      if (face.idx === 1) {
        // Front screen face
        const grad = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[2].x, pts[2].y);
        grad.addColorStop(0, surface);
        grad.addColorStop(1, primary + '22');
        ctx.fillStyle = grad;
      } else if (face.idx === 0) {
        ctx.fillStyle = primary;
      } else {
        ctx.fillStyle = secondary;
      }
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = border;
      ctx.stroke();

      // Draw crisp UI mockup lines on the front face
      if (face.idx === 1) {
        const lerp = (a, b, f) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
        const quadPt = (u, v) => {
          const top = lerp(pts[0], pts[1], u);
          const bot = lerp(pts[3], pts[2], u);
          return lerp(top, bot, v);
        };
        const drawQuad = (u1, v1, u2, v2, fill) => {
          const p1 = quadPt(u1, v1);
          const p2 = quadPt(u2, v1);
          const p3 = quadPt(u2, v2);
          const p4 = quadPt(u1, v2);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.lineTo(p3.x, p3.y);
          ctx.lineTo(p4.x, p4.y);
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
        };

        // Top nav bar
        drawQuad(0.05, 0.06, 0.95, 0.19, primary);
        // Hero card
        drawQuad(0.08, 0.25, 0.56, 0.68, secondary + 'CC');
        // Text lines + CTA button
        drawQuad(0.61, 0.28, 0.91, 0.35, primary + 'BB');
        drawQuad(0.65, 0.39, 0.91, 0.44, border);
        drawQuad(0.69, 0.48, 0.91, 0.53, border);
        drawQuad(0.66, 0.58, 0.91, 0.69, accent);
        // Bottom 3 mini cards
        drawQuad(0.08, 0.74, 0.33, 0.91, primary + '25');
        drawQuad(0.37, 0.74, 0.63, 0.91, secondary + '25');
        drawQuad(0.67, 0.74, 0.92, 0.91, accent + '35');
      }
    }

    // Orbiting satellites
    for (let i = 0; i < satellites.length; i++) {
      const sat = satellites[i];
      const bob = Math.sin(t * 1.4 + i * 1.6) * 0.16;
      const p = project([sat.base[0], sat.base[1] + bob, sat.base[2]], rotX, rotY);
      ctx.beginPath();
      ctx.arc(p.x, p.y, sat.r, 0, Math.PI * 2);
      ctx.fillStyle = getCssVar(sat.colorVar, accent);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = surface;
      ctx.stroke();
    }

    rafId = requestAnimationFrame(render);
  }

  const io = new IntersectionObserver((entries) => {
    visible = entries[0]?.isIntersecting ?? true;
    if (visible && !rafId) {
      rafId = requestAnimationFrame(render);
    }
  }, { threshold: 0.05 });
  io.observe(container);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && visible && !rafId) {
      rafId = requestAnimationFrame(render);
    }
  });

  rafId = requestAnimationFrame(render);
}
