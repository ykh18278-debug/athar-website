import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const outDir = path.resolve('public/images');
fs.mkdirSync(outDir, { recursive: true });

async function svgToWebp(svgString, filename, width, height) {
  const outPath = path.join(outDir, filename);
  await sharp(Buffer.from(svgString))
    .resize(width, height)
    .webp({ quality: 84 })
    .toFile(outPath);
  const stats = fs.statSync(outPath);
  console.log(`Generated ${filename} (${width}x${height}, ${(stats.size / 1024).toFixed(1)} KB)`);
}

// 1. Static Hero Illustration (used on weak devices / reduced motion / fallback)
const heroSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="900" height="680" viewBox="0 0 900 680">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#EAF1F8"/>
      <stop offset="100%" stop-color="#E4F3F1"/>
    </linearGradient>
    <linearGradient id="card1" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#2F5D8A"/>
      <stop offset="100%" stop-color="#4FA39A"/>
    </linearGradient>
  </defs>
  <rect width="900" height="680" rx="36" fill="url(#bg)"/>
  <circle cx="740" cy="130" r="95" fill="#E9A15B" fill-opacity="0.22"/>
  <circle cx="150" cy="540" r="110" fill="#4FA39A" fill-opacity="0.18"/>
  <!-- Main Browser Mockup -->
  <rect x="130" y="95" width="640" height="450" rx="22" fill="#FFFFFF" stroke="#D7E0EA" stroke-width="3"/>
  <rect x="130" y="95" width="640" height="52" rx="22" fill="#F3F6FA"/>
  <rect x="130" y="130" width="640" height="17" fill="#F3F6FA"/>
  <circle cx="166" cy="121" r="7" fill="#E9A15B"/>
  <circle cx="190" cy="121" r="7" fill="#4FA39A"/>
  <circle cx="214" cy="121" r="7" fill="#2F5D8A"/>
  <rect x="260" y="111" width="380" height="20" rx="10" fill="#E2E8F0"/>
  <!-- Hero Content Inside Mockup -->
  <rect x="175" y="180" width="250" height="220" rx="18" fill="url(#card1)"/>
  <circle cx="300" cy="260" r="46" fill="#FFFFFF" fill-opacity="0.22"/>
  <path d="M270 305 L300 245 L330 305" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="300" cy="296" r="7" fill="#E9A15B"/>
  <rect x="460" y="195" width="265" height="28" rx="10" fill="#1F2933"/>
  <rect x="505" y="240" width="220" height="16" rx="8" fill="#9AA5B1"/>
  <rect x="545" y="268" width="180" height="16" rx="8" fill="#CBD2D9"/>
  <rect x="580" y="315" width="145" height="44" rx="12" fill="#E9A15B"/>
  <!-- Bottom Feature Pills -->
  <rect x="175" y="430" width="170" height="80" rx="14" fill="#F7F8FA" stroke="#E2E8F0" stroke-width="2"/>
  <rect x="365" y="430" width="170" height="80" rx="14" fill="#F7F8FA" stroke="#E2E8F0" stroke-width="2"/>
  <rect x="555" y="430" width="170" height="80" rx="14" fill="#F7F8FA" stroke="#E2E8F0" stroke-width="2"/>
  <circle cx="260" cy="462" r="14" fill="#2F5D8A"/>
  <circle cx="450" cy="462" r="14" fill="#4FA39A"/>
  <circle cx="640" cy="462" r="14" fill="#E9A15B"/>
  <!-- Floating Accent Card -->
  <rect x="70" y="370" width="185" height="115" rx="18" fill="#FFFFFF" stroke="#D7E0EA" stroke-width="3"/>
  <rect x="95" y="395" width="135" height="16" rx="8" fill="#4FA39A"/>
  <rect x="115" y="423" width="115" height="12" rx="6" fill="#CBD2D9"/>
  <rect x="95" y="447" width="90" height="18" rx="9" fill="#E9A15B"/>
</svg>`;

// 2. Demo 1: Photographer Portfolio (#2B2D42 + #D4A373)
const photographerSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
  <rect width="800" height="520" fill="#1E2030"/>
  <rect x="0" y="0" width="800" height="62" fill="#2B2D42"/>
  <circle cx="60" cy="31" r="14" fill="#D4A373"/>
  <rect x="540" y="23" width="80" height="14" rx="7" fill="#9CA3AF"/>
  <rect x="640" y="23" width="80" height="14" rx="7" fill="#D4A373"/>
  <!-- Hero split -->
  <rect x="440" y="98" width="290" height="24" rx="8" fill="#F8FAFC"/>
  <rect x="490" y="136" width="240" height="14" rx="7" fill="#CBD5E1"/>
  <rect x="580" y="170" width="150" height="38" rx="10" fill="#D4A373"/>
  <!-- Photo Grid -->
  <rect x="55" y="95" width="340" height="220" rx="16" fill="#353852"/>
  <circle cx="225" cy="185" r="50" fill="#D4A373" fill-opacity="0.3"/>
  <circle cx="225" cy="185" r="28" fill="none" stroke="#D4A373" stroke-width="5"/>
  <path d="M90 285 L175 215 L240 265 L295 225 L365 285 Z" fill="#D4A373" fill-opacity="0.45"/>
  <rect x="55" y="340" width="215" height="135" rx="14" fill="#2B2D42" stroke="#D4A373" stroke-opacity="0.4" stroke-width="2"/>
  <rect x="292" y="340" width="215" height="135" rx="14" fill="#2B2D42" stroke="#D4A373" stroke-opacity="0.4" stroke-width="2"/>
  <rect x="530" y="340" width="215" height="135" rx="14" fill="#2B2D42" stroke="#D4A373" stroke-opacity="0.4" stroke-width="2"/>
  <circle cx="162" cy="407" r="28" fill="#D4A373" fill-opacity="0.35"/>
  <circle cx="400" cy="407" r="28" fill="#4FA39A" fill-opacity="0.35"/>
  <circle cx="637" cy="407" r="28" fill="#E9A15B" fill-opacity="0.35"/>
</svg>`;

const photographer2Svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
  <rect width="800" height="520" fill="#2B2D42"/>
  <rect x="45" y="45" width="340" height="430" rx="18" fill="#3D405B"/>
  <rect x="415" y="45" width="340" height="205" rx="18" fill="#D4A373" fill-opacity="0.25" stroke="#D4A373" stroke-width="2"/>
  <rect x="415" y="270" width="340" height="205" rx="18" fill="#1E2030"/>
  <circle cx="215" cy="240" r="75" fill="#D4A373" fill-opacity="0.3"/>
  <circle cx="215" cy="240" r="40" fill="none" stroke="#F8FAFC" stroke-width="6"/>
  <rect x="455" y="90" width="220" height="22" rx="8" fill="#F8FAFC"/>
  <rect x="455" y="128" width="180" height="14" rx="7" fill="#D4A373"/>
  <rect x="455" y="325" width="260" height="18" rx="8" fill="#F8FAFC"/>
  <rect x="455" y="365" width="140" height="42" rx="10" fill="#D4A373"/>
</svg>`;

// 3. Demo 2: Teacher / Tutoring Center (#2F5D8A + #E9A15B)
const teacherSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
  <rect width="800" height="520" fill="#F4F7FB"/>
  <rect width="800" height="68" fill="#2F5D8A"/>
  <rect x="520" y="24" width="220" height="20" rx="10" fill="#FFFFFF" fill-opacity="0.9"/>
  <rect x="60" y="18" width="120" height="32" rx="10" fill="#E9A15B"/>
  <!-- Schedule Card -->
  <rect x="55" y="102" width="430" height="365" rx="18" fill="#FFFFFF" stroke="#DCE5F0" stroke-width="2"/>
  <rect x="275" y="128" width="180" height="22" rx="8" fill="#2F5D8A"/>
  <rect x="85" y="175" width="370" height="54" rx="10" fill="#EFF5FB"/>
  <rect x="85" y="245" width="370" height="54" rx="10" fill="#F8FAFC" stroke="#E2E8F0"/>
  <rect x="85" y="315" width="370" height="54" rx="10" fill="#EFF5FB"/>
  <rect x="105" y="192" width="90" height="20" rx="8" fill="#4FA39A"/>
  <rect x="105" y="262" width="90" height="20" rx="8" fill="#E9A15B"/>
  <rect x="105" y="332" width="90" height="20" rx="8" fill="#2F5D8A"/>
  <rect x="85" y="392" width="160" height="44" rx="10" fill="#E9A15B"/>
  <!-- Notes Download Card -->
  <rect x="515" y="102" width="230" height="170" rx="18" fill="#2F5D8A"/>
  <rect x="550" y="136" width="160" height="20" rx="8" fill="#FFFFFF"/>
  <rect x="570" y="172" width="140" height="14" rx="7" fill="#CBD5E1"/>
  <rect x="555" y="210" width="150" height="36" rx="10" fill="#E9A15B"/>
  <rect x="515" y="295" width="230" height="172" rx="18" fill="#FFFFFF" stroke="#DCE5F0" stroke-width="2"/>
  <circle cx="630" cy="360" r="34" fill="#4FA39A" fill-opacity="0.2"/>
  <rect x="555" y="410" width="150" height="20" rx="8" fill="#1F2933"/>
</svg>`;

// 4. Demo 3: Online Store (#2F6F62 + #F2A65A)
const storeSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
  <rect width="800" height="520" fill="#F7FAF9"/>
  <rect width="800" height="68" fill="#2F6F62"/>
  <rect x="540" y="22" width="200" height="24" rx="10" fill="#FFFFFF"/>
  <rect x="55" y="18" width="110" height="32" rx="10" fill="#F2A65A"/>
  <!-- Banner -->
  <rect x="55" y="95" width="690" height="115" rx="18" fill="#2F6F62" fill-opacity="0.12" stroke="#2F6F62" stroke-opacity="0.25" stroke-width="2"/>
  <rect x="440" y="124" width="265" height="24" rx="8" fill="#2F6F62"/>
  <rect x="515" y="160" width="190" height="14" rx="7" fill="#52606D"/>
  <rect x="95" y="128" width="145" height="44" rx="12" fill="#F2A65A"/>
  <!-- 3 Product Cards -->
  <rect x="55" y="235" width="212" height="240" rx="16" fill="#FFFFFF" stroke="#D9E6E3" stroke-width="2"/>
  <rect x="294" y="235" width="212" height="240" rx="16" fill="#FFFFFF" stroke="#D9E6E3" stroke-width="2"/>
  <rect x="533" y="235" width="212" height="240" rx="16" fill="#FFFFFF" stroke="#D9E6E3" stroke-width="2"/>
  <rect x="75" y="255" width="172" height="115" rx="12" fill="#E3F0ED"/>
  <rect x="314" y="255" width="172" height="115" rx="12" fill="#FDF1E4"/>
  <rect x="553" y="255" width="172" height="115" rx="12" fill="#E3F0ED"/>
  <rect x="75" y="388" width="120" height="16" rx="6" fill="#1F2933"/>
  <rect x="314" y="388" width="120" height="16" rx="6" fill="#1F2933"/>
  <rect x="553" y="388" width="120" height="16" rx="6" fill="#1F2933"/>
  <rect x="75" y="420" width="172" height="36" rx="10" fill="#2F6F62"/>
  <rect x="314" y="420" width="172" height="36" rx="10" fill="#F2A65A"/>
  <rect x="553" y="420" width="172" height="36" rx="10" fill="#2F6F62"/>
</svg>`;

await svgToWebp(heroSvg, 'hero-illustration.webp', 900, 680);
await svgToWebp(photographerSvg, 'demo-photographer.webp', 800, 520);
await svgToWebp(photographer2Svg, 'demo-photographer-2.webp', 800, 520);
await svgToWebp(teacherSvg, 'demo-teacher.webp', 800, 520);
await svgToWebp(storeSvg, 'demo-store.webp', 800, 520);
