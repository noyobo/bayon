import { generateThemesCss } from '../packages/design-system/src/themeRegistry';

const output = new URL('../packages/design-system/src/themes.css', import.meta.url);
await Bun.write(output, generateThemesCss());
