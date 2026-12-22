import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@rspack/cli';
import { rspack } from '@rspack/core';
import { ReactRefreshRspackPlugin } from '@rspack/plugin-react-refresh';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const materialIconsDir = path.join(
  path.dirname(require.resolve('material-icon-theme/package.json')),
  'icons',
);

// Compile time on the local clock: MMDDHHmm.
const buildStamp = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}`;
};

const isDev = process.env.NODE_ENV !== 'production';
const isCi = Boolean(process.env.CI);

export default defineConfig({
  // `[contenthash]` is undefined on lazy-compilation proxy chunks
  // (`…lazy-compilation-proxy.undefined.js` 404). Off for local + e2e.
  lazyCompilation: false,
  entry: {
    main: './src/main.tsx',
  },
  // CI e2e: a mid-run rebuild with HMR/liveReload off leaves a blank page
  // ("Waiting for process restart…"). Compile once and serve that.
  watch: isDev && !isCi,
  // Context deps from Tailwind still watch a directory, not the glob.
  // Drop build output so dist / cargo target writes do not retrigger serve.
  watchOptions: {
    ignored: [
      '**/.git/**',
      '**/node_modules/**',
      '**/dist/**',
      '**/target/**',
      '**/src-tauri/**',
      '**/coverage/**',
    ],
  },
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].[contenthash].js',
    clean: true,
  },
  resolve: {
    extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'],
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@bayon/core': path.resolve(__dirname, '../../packages/core/src/index.ts'),
      '@bayon/design-system': path.resolve(__dirname, '../../packages/design-system/src/index.ts'),
      // Direct file so the barrel does not pull Tabster into the boot chunk.
      '@bayon/design-system/focus': path.resolve(
        __dirname,
        '../../packages/design-system/src/focus.tsx',
      ),
      // Ensure all modules use the same React instance (fixes "Invalid hook call")
      react: path.resolve(__dirname, 'node_modules/react'),
      'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
    },
  },
  module: {
    rules: [
      {
        test: /\.css$/,
        use: [
          // Prod emits a real stylesheet the webview loads beside the bundle. Dev keeps
          // style-loader so CSS still hot-swaps.
          isDev ? 'style-loader' : rspack.CssExtractRspackPlugin.loader,
          'css-loader',
          {
            loader: 'postcss-loader',
            options: {
              postcssOptions: {
                plugins: ['@tailwindcss/postcss'],
              },
            },
          },
        ],
        type: 'javascript/auto',
      },
      {
        test: /\.(ts|tsx)$/,
        exclude: /node_modules/,
        use: [
          {
            loader: 'builtin:swc-loader',
            options: {
              jsc: {
                parser: {
                  syntax: 'typescript',
                  tsx: true,
                },
                transform: {
                  react: {
                    runtime: 'automatic',
                    development: isDev,
                    refresh: isDev && !isCi,
                  },
                  // Auto-memoize components/hooks — prefer plain functions over
                  // hand-rolled useCallback / useMemo / React.memo in app code.
                  reactCompiler: true,
                },
              },
            },
          },
        ],
      },
      {
        test: /\.(png|jpg|jpeg|gif|svg|woff|woff2|eot|ttf|otf)$/,
        type: 'asset/resource',
      },
    ],
  },
  plugins: [
    new rspack.HtmlRspackPlugin({
      template: './index.html',
      favicon: path.resolve(__dirname, 'src-tauri/icons/32x32.png'),
      filename: 'index.html',
    }),
    new rspack.CopyRspackPlugin({
      patterns: [
        { from: materialIconsDir, to: 'material-icons' },
        { from: path.resolve(__dirname, 'public/demo'), to: 'demo' },
      ],
    }),
    !isDev && new rspack.CssExtractRspackPlugin({ filename: '[name].[contenthash].css' }),
    isDev && !isCi && new ReactRefreshRspackPlugin(),
    new rspack.DefinePlugin({
      __BUILD_STAMP__: JSON.stringify(buildStamp()),
      __BUILD_VERSION__: JSON.stringify(process.env.BAYON_BUILD_VERSION || ''),
      'process.env.VITE_DEV': JSON.stringify(isDev ? 'true' : 'false'),
      'process.env.TAURI_ENV_PLATFORM': JSON.stringify(process.env.TAURI_ENV_PLATFORM || ''),
      'process.env.TAURI_ENV_ARCH': JSON.stringify(process.env.TAURI_ENV_ARCH || ''),
      'process.env.TAURI_ENV_FAMILY': JSON.stringify(process.env.TAURI_ENV_FAMILY || ''),
      'process.env.TAURI_ENV_DEBUG': JSON.stringify(process.env.TAURI_ENV_DEBUG || ''),
    }),
  ].filter(Boolean),
  devServer: {
    port: Number(process.env.PORT) || 1420,
    hot: isDev && !isCi,
    liveReload: isDev && !isCi,
    historyApiFallback: true,
    client: {
      overlay: isCi ? false : { errors: true, warnings: false },
    },
    headers: {
      'Access-Control-Allow-Origin': '*',
    },
  },
  optimization: {
    minimize: !isDev,
    // Replacing the default minimizer list — keep Lightning CSS beside SWC.
    minimizer: !isDev
      ? [
          new rspack.SwcJsMinimizerRspackPlugin({
            minimizerOptions: {
              compress: {
                // Keep warn/error for real failures; strip chatter from prod parse.
                pure_funcs: ['console.log', 'console.info', 'console.debug'],
              },
            },
          }),
          new rspack.LightningCssMinimizerRspackPlugin(),
        ]
      : undefined,
    splitChunks: {
      chunks: 'all',
      cacheGroups: {
        vendor: {
          test: /[\\/]node_modules[\\/]/,
          name: 'vendors',
          // Async chunks (Diff, terminal, dialogs) keep their own deps. `all` here
          // stuffed xterm and cmdk into the script tag the first paint waits on.
          chunks: 'initial',
          priority: 10,
        },
      },
    },
  },
  target: 'web',
  mode: isDev ? 'development' : 'production',
  devtool: isDev ? 'cheap-module-source-map' : false,
  performance: { hints: false },
});
