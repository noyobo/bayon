import * as path from 'node:path';
import { defineConfig } from '@rspress/core';
import mermaid from 'rspress-plugin-mermaid';
import markmap from './plugins/rspress-plugin-markmap';

export default defineConfig({
  root: path.join(__dirname, 'docs'),
  title: 'Bayon',
  description: 'Git, without the rest.',
  lang: 'en',
  icon: '/bayon-icon.png',
  logo: {
    light: '/bayon-icon.png',
    dark: '/bayon-icon.png',
  },
  logoText: 'Bayon',
  llms: true,
  plugins: [mermaid(), markmap()],
  locales: [
    {
      lang: 'en',
      label: 'English',
      title: 'Bayon',
      description: 'Git, without the rest.',
    },
    {
      lang: 'zh',
      label: '简体中文',
      title: 'Bayon',
      description: 'Git，去掉多余的。',
    },
  ],
  themeConfig: {
    socialLinks: [
      {
        icon: 'github',
        mode: 'link',
        content: 'https://github.com/noyobo/bayon',
      },
    ],
  },
});
