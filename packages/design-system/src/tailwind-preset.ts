import type { Config } from 'tailwindcss';

const preset: Partial<Config> = {
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        background: 'hsl(var(--background) / <alpha-value>)',
        canvas: 'hsl(var(--canvas) / <alpha-value>)',
        island: {
          DEFAULT: 'hsl(var(--island) / <alpha-value>)',
          border: 'hsl(var(--island-border) / <alpha-value>)',
        },
        // Connected-tab gutter — alpha lives in tokens.css
        'tab-gutter': 'hsl(var(--canvas) / var(--tab-gutter-a))',
        surface: {
          DEFAULT: 'hsl(var(--surface) / <alpha-value>)',
          raised: 'hsl(var(--surface-raised) / <alpha-value>)',
          overlay: 'hsl(var(--surface-overlay) / <alpha-value>)',
        },
        glass: 'hsl(var(--glass) / <alpha-value>)',
        scrim: 'hsl(var(--scrim) / <alpha-value>)',
        // Dialog overlay — alpha lives in tokens.css (--dialog-scrim-a)
        'dialog-scrim': 'hsl(var(--scrim) / var(--dialog-scrim-a))',
        // Ghost hover / press / menu flash — alphas live in tokens.css
        control: {
          hover: 'hsl(var(--foreground) / var(--control-hover-a))',
          active: 'hsl(var(--foreground) / var(--control-active-a))',
        },
        border: {
          DEFAULT: 'hsl(var(--border) / <alpha-value>)',
          subtle: 'hsl(var(--border-subtle) / <alpha-value>)',
        },
        foreground: 'hsl(var(--foreground) / <alpha-value>)',
        muted: 'hsl(var(--muted-foreground) / <alpha-value>)',
        faint: 'hsl(var(--faint-foreground) / <alpha-value>)',
        primary: {
          DEFAULT: 'hsl(var(--primary) / <alpha-value>)',
          foreground: {
            DEFAULT: 'hsl(var(--primary-foreground) / <alpha-value>)',
            90: 'hsl(var(--primary-foreground-90) / <alpha-value>)',
            80: 'hsl(var(--primary-foreground-80) / <alpha-value>)',
            70: 'hsl(var(--primary-foreground-70) / <alpha-value>)',
            60: 'hsl(var(--primary-foreground-60) / <alpha-value>)',
            50: 'hsl(var(--primary-foreground-50) / <alpha-value>)',
            40: 'hsl(var(--primary-foreground-40) / <alpha-value>)',
            30: 'hsl(var(--primary-foreground-30) / <alpha-value>)',
            20: 'hsl(var(--primary-foreground-20) / <alpha-value>)',
            10: 'hsl(var(--primary-foreground-10) / <alpha-value>)',
          },
        },
        danger: {
          DEFAULT: 'hsl(var(--danger) / <alpha-value>)',
          foreground: 'hsl(var(--danger-foreground) / <alpha-value>)',
        },
        success: 'hsl(var(--success) / <alpha-value>)',
        info: 'hsl(var(--info) / <alpha-value>)',
        warning: 'hsl(var(--warning) / <alpha-value>)',
        'diff-add': 'hsl(var(--diff-add-bg) / <alpha-value>)',
        'diff-del': 'hsl(var(--diff-del-bg) / <alpha-value>)',
        'diff-line-add': 'hsl(var(--diff-add-bg) / var(--diff-line-a))',
        'diff-line-del': 'hsl(var(--diff-del-bg) / var(--diff-line-a))',
        'diff-word-add': 'hsl(var(--diff-add-bg) / var(--diff-word-a))',
        'diff-word-del': 'hsl(var(--diff-del-bg) / var(--diff-word-a))',
        'diff-add-ink': 'hsl(var(--diff-add-ink) / <alpha-value>)',
        'diff-del-ink': 'hsl(var(--diff-del-ink) / <alpha-value>)',
        // Change bar slab — hue/alpha live in tokens.css. Checked is staged.
        'diff-change-bg': 'var(--diff-change-bg)',
        'diff-change-bar': 'hsl(var(--diff-change-bar) / var(--diff-change-bar-a))',
        'diff-change-bar-checked': 'hsl(var(--diff-change-bar) / var(--diff-change-bar-checked-a))',
        'diff-gutter-changed': 'hsl(var(--diff-gutter-changed) / var(--diff-gutter-changed-a))',
        'diff-gutter-changed-hover':
          'hsl(var(--diff-gutter-changed) / var(--diff-gutter-changed-hover-a))',
        'diff-gutter-text': 'hsl(var(--diff-gutter-text) / <alpha-value>)',
        'diff-gutter-bg': 'hsl(var(--diff-gutter-bg) / <alpha-value>)',
        'diff-gutter-border': 'hsl(var(--diff-gutter-border) / <alpha-value>)',
        'diff-blank': 'hsl(var(--diff-blank) / <alpha-value>)',
        'diff-chrome': 'var(--diff-chrome)',
        'diff-chrome-text': 'hsl(var(--diff-chrome-text) / <alpha-value>)',
        'diff-chrome-label': 'hsl(var(--diff-chrome-label) / <alpha-value>)',
        'diff-seam': 'hsl(var(--diff-seam) / <alpha-value>)',
        'diff-change-bar-check':
          'hsl(var(--diff-change-bar-check) / var(--diff-change-bar-check-a))',
        'diff-change-bar-check-on':
          'hsl(var(--diff-change-bar-check) / var(--diff-change-bar-check-on-a))',
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
        mono: ['var(--font-mono)'],
      },
      spacing: {
        island: 'var(--island-gap)',
        panel: 'var(--panel-pad)',
        'panel-gap': 'var(--panel-gap)',
        'dialog-gap': 'var(--dialog-gap)',
        'dialog-inset': 'var(--dialog-inset)',
        'dialog-close': 'var(--dialog-close-pad)',
        field: 'var(--field-gap)',
      },
      maxWidth: {
        'dialog-sm': 'var(--dialog-w-sm)',
        dialog: 'var(--dialog-w-md)',
        'dialog-lg': 'var(--dialog-w-lg)',
        'dialog-xl': 'var(--dialog-w-xl)',
        'dialog-2xl': 'var(--dialog-w-2xl)',
        'dialog-3xl': 'var(--dialog-w-3xl)',
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
        island: 'var(--island-radius)',
        dialog: 'var(--dialog-radius)',
      },
      backdropBlur: {
        dialog: 'var(--dialog-blur)',
        popup: 'var(--popup-blur)',
      },
      zIndex: {
        dialog: 'var(--dialog-z)',
      },
      boxShadow: {
        soft: 'var(--shadow-soft)',
        island: 'var(--shadow-island)',
      },
      keyframes: {
        locate: {
          '0%': {
            backgroundColor: 'hsl(var(--primary) / 0.42)',
            boxShadow: 'inset 3px 0 0 hsl(var(--primary)), 0 0 0 6px hsl(var(--primary) / 0.25)',
          },
          '60%': {
            backgroundColor: 'hsl(var(--primary) / 0.16)',
            boxShadow: 'inset 3px 0 0 hsl(var(--primary)), 0 0 0 2px hsl(var(--primary) / 0)',
          },
          '100%': {
            backgroundColor: 'hsl(var(--primary) / 0.1)',
            boxShadow: 'inset 3px 0 0 hsl(var(--primary)), 0 0 0 0 hsl(var(--primary) / 0)',
          },
        },
        // Menu flash = control active plate (~180ms).
        'menu-flash': {
          '0%, 35%': { backgroundColor: 'hsl(var(--foreground) / var(--control-active-a))' },
          '100%': { backgroundColor: 'transparent' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        // `translate-*` is the CSS `translate` property in Tailwind 4. A keyframe
        // `transform: translate()` stacks on it, so a centered dialog paints at the
        // top-left until the animation ends. Scale only; centering stays on the class.
        'dialog-in': {
          from: { opacity: '0', scale: '0.97' },
          to: { opacity: '1', scale: '1' },
        },
        'dialog-out': {
          from: { opacity: '1', scale: '1' },
          to: { opacity: '0', scale: '0.97' },
        },
        'fade-out': {
          from: { opacity: '1' },
          to: { opacity: '0' },
        },
      },
      animation: {
        locate: 'locate 1100ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'menu-flash': 'menu-flash 180ms ease-out',
        'fade-in': 'fade-in 150ms ease-out',
        'slide-up': 'slide-up 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        'dialog-in': 'dialog-in 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        'dialog-out': 'dialog-out 150ms cubic-bezier(0.4, 0, 1, 1) forwards',
        'fade-out': 'fade-out 150ms ease-in forwards',
      },
    },
  },
};

export default preset;
