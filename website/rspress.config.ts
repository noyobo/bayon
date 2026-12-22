import * as path from 'node:path';
import { defineConfig } from '@rspress/core';

export default defineConfig({
  root: path.join(__dirname, 'pages'),
  base: process.env.BAYON_SITE_BASE || '/',
  globalStyles: path.join(__dirname, 'components/site.css'),
  title: 'Bayon',
  description: 'Git, without the rest.',
  lang: 'en',
  icon: '/bayon-icon.png',
  logo: {
    light: '/logo-light.svg',
    dark: '/logo-dark.svg',
  },
  logoText: 'Bayon',
  llms: false,
  search: false,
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
