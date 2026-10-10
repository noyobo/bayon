import { generateGraphCss } from '../packages/design-system/src/graphPalette';
import { generateThemesCss } from '../packages/design-system/src/themeRegistry';

const output = new URL('../packages/design-system/src/themes.css', import.meta.url);
await Bun.write(output, generateThemesCss());
const graphOutput = new URL('../packages/design-system/src/tokens/graph.css', import.meta.url);
await Bun.write(graphOutput, generateGraphCss());
