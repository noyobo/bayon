// Run make logo to rebuild the artwork and all platform sizes.
import { readFileSync, writeFileSync } from 'node:fs';
import { bayonMark } from '../packages/design-system/src/components/bayonMark.ts';

const artwork = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1000 1000">
  <defs>
    <radialGradient id="graphite" cx="29%" cy="-20%" r="118%">
      <stop stop-color="#524d47"/>
      <stop offset=".52" stop-color="#242221"/>
      <stop offset="1" stop-color="#0b0b0c"/>
    </radialGradient>
    <linearGradient id="rim" x2="0" y2="1">
      <stop stop-color="#837a70"/>
      <stop offset=".5" stop-color="#302e2b"/>
      <stop offset="1" stop-color="#141313"/>
    </linearGradient>
    <linearGradient id="gold" x1="5%" x2="83%" y2="100%">
      <stop stop-color="#ffe794"/>
      <stop offset=".37" stop-color="#ffc54a"/>
      <stop offset=".72" stop-color="#f6aa11"/>
      <stop offset="1" stop-color="#de8400"/>
    </linearGradient>
    <path id="mark" fill-rule="evenodd" d="${bayonMark}"/>
  </defs>
  <g transform="translate(100 100) scale(.8)">
    <rect width="1000" height="1000" rx="230" fill="url(#rim)"/>
    <rect x="4" y="4" width="992" height="992" rx="226" fill="url(#graphite)"/>
    <use href="#mark" y="7" fill="#000" opacity=".35"/>
    <use href="#mark" y="-3" fill="#ffecad"/>
    <use href="#mark" fill="url(#gold)"/>
  </g>
</svg>
`;

writeFileSync(new URL('../assets/bayon-icon.svg', import.meta.url), artwork);

// Rspress switches standalone images, which cannot inherit the app's CSS variables.
const brand = readFileSync(
  new URL('../packages/design-system/src/tokens/brand.css', import.meta.url),
  'utf8',
);
for (const mode of ['light', 'dark']) {
  const gold = brand.match(new RegExp(`--brand-logo-${mode}: ([^;]+);`))?.[1];
  if (!gold) throw new Error(`Missing ${mode} brand gold`);
  const logo = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="140 140 720 720">
  <path fill="hsl(${gold})" fill-rule="evenodd" d="${bayonMark}"/>
</svg>
`;
  writeFileSync(new URL(`../website/pages/public/logo-${mode}.svg`, import.meta.url), logo);
}
