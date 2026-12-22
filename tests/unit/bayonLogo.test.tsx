import { expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { bayonMark } from '../../packages/design-system/src/components/bayonMark';
import { Logo } from '../../packages/design-system/src/components/Logo';

it('uses the same cutout B in the demo, loading indicators and launcher artwork', () => {
  for (const logo of [
    <Logo size={40} className="fill-brand-logo" key="welcome" />,
    <Logo size={14} animated="loop" key="busy" />,
  ]) {
    const svg = renderToStaticMarkup(logo);
    expect(svg).toContain('aria-label="Bayon"');
    expect(svg).toContain('fill-rule="evenodd"');
    expect(svg).toContain(bayonMark);
  }
  expect(readFileSync('apps/desktop/rspack.config.js', 'utf8')).toContain(
    'src-tauri/icons/32x32.png',
  );
  expect(readFileSync('assets/bayon-icon.svg', 'utf8')).toContain(bayonMark);
  expect(readFileSync('website/pages/public/bayon-icon.png')).toEqual(
    readFileSync('assets/bayon-icon.png'),
  );
});

it('keeps the welcome mark gold across accents and matches both website locales', () => {
  const read = (path: string) => readFileSync(path, 'utf8');
  expect(read('apps/desktop/src/features/repository/WelcomePage.tsx')).toContain('fill-brand-logo');
  expect(renderToStaticMarkup(<Logo size={14} animated="loop" />)).toContain('hsl(var(--primary))');
  for (const [mode, gold] of [
    ['light', '34 90% 35%'],
    ['dark', '42 100% 72%'],
  ]) {
    const file = `/logo-${mode}.svg`;
    const svg = read(`website/pages/public${file}`);
    expect(svg).toContain(bayonMark);
    expect(svg).toContain(`fill="hsl(${gold})"`);
    expect(read('website/rspress.config.ts')).toContain(`${mode}: '${file}'`);
    for (const lang of ['en', 'zh']) {
      expect(read(`website/pages/${lang}/index.mdx`)).toContain('<Home />');
    }
  }
});
