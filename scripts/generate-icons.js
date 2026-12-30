import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const publicDir = path.resolve(process.cwd(), 'public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

// Crisp, high-end SVG icon for Budget / Envelopes
const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#10b981" />
      <stop offset="50%" stop-color="#059669" />
      <stop offset="100%" stop-color="#047857" />
    </linearGradient>
    <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fbbf24" />
      <stop offset="100%" stop-color="#d97706" />
    </linearGradient>
    <linearGradient id="cardGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" />
      <stop offset="100%" stop-color="#f1f5f9" />
    </linearGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="125%">
      <feDropShadow dx="0" dy="16" stdDeviation="16" flood-color="#022c22" flood-opacity="0.35"/>
    </filter>
  </defs>

  <!-- Squircle Base -->
  <rect width="512" height="512" rx="112" fill="url(#bgGrad)" />

  <!-- Subtle inner glow ring -->
  <rect x="12" y="12" width="488" height="488" rx="100" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="4" />

  <!-- Main Envelope Container with Shadow -->
  <g filter="url(#shadow)">
    <!-- Main envelope body -->
    <rect x="96" y="160" width="320" height="210" rx="24" fill="url(#cardGrad)" />
    
    <!-- Envelope interior back flap pattern -->
    <path d="M 100 180 L 256 295 L 412 180" fill="none" stroke="#10b981" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="0.3" />
    
    <!-- Top flap folded down -->
    <path d="M 104 164 L 256 280 L 408 164 Z" fill="#e2e8f0" opacity="0.9" />
    
    <!-- Left and right folds -->
    <path d="M 96 366 L 220 260" fill="none" stroke="#cbd5e1" stroke-width="4" stroke-linecap="round" />
    <path d="M 416 366 L 292 260" fill="none" stroke="#cbd5e1" stroke-width="4" stroke-linecap="round" />
  </g>

  <!-- Budget Cash / Dirham Badge in Center -->
  <g transform="translate(256, 260)" filter="url(#shadow)">
    <circle cx="0" cy="0" r="48" fill="url(#goldGrad)" stroke="#ffffff" stroke-width="4" />
    <text x="0" y="8" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="900" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">DH</text>
  </g>

  <!-- Green leaf / financial growth accent -->
  <circle cx="370" cy="140" r="26" fill="#34d399" stroke="#ffffff" stroke-width="3" />
  <path d="M 370 128 L 370 152 M 360 140 L 370 128 L 380 140" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />

  <!-- Arabic Branding at Bottom -->
  <text x="256" y="440" font-family="'Alexandria', system-ui, sans-serif" font-size="34" font-weight="800" fill="#ffffff" text-anchor="middle" letter-spacing="1">ميزانيتي</text>
</svg>`;

async function generate() {
  fs.writeFileSync(path.join(publicDir, 'icon.svg'), svgContent);
  fs.writeFileSync(path.join(publicDir, 'favicon.svg'), svgContent);

  const buffer = Buffer.from(svgContent);

  // 192x192
  await sharp(buffer)
    .resize(192, 192)
    .png()
    .toFile(path.join(publicDir, 'pwa-192x192.png'));

  // 512x512
  await sharp(buffer)
    .resize(512, 512)
    .png()
    .toFile(path.join(publicDir, 'pwa-512x512.png'));

  // 512x512 maskable with 15% safe-zone padding on full-bleed emerald background
  const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
    <defs>
      <linearGradient id="mBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#10b981" />
        <stop offset="50%" stop-color="#059669" />
        <stop offset="100%" stop-color="#047857" />
      </linearGradient>
    </defs>
    <rect width="512" height="512" fill="url(#mBgGrad)" />
    <g transform="translate(76.8, 76.8) scale(0.7)">
      ${svgContent.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}
    </g>
  </svg>`;

  await sharp(Buffer.from(maskableSvg))
    .resize(512, 512)
    .png()
    .toFile(path.join(publicDir, 'pwa-maskable-512x512.png'));

  // Apple touch icon 180x180
  await sharp(buffer)
    .resize(180, 180)
    .png()
    .toFile(path.join(publicDir, 'apple-touch-icon.png'));

  console.log('PWA icons successfully generated in /public!');
}

generate().catch(err => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
