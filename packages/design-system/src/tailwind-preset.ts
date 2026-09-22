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
          foreground: 'hsl(var(--primary-foreground) / <alpha-value>)',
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
        // Change bar slab — hue/alpha live in tokens.css. Checked is staged.
        'diff-change-bar': 'hsl(var(--diff-change-bar) / var(--diff-change-bar-a))',
        'diff-change-bar-checked': 'hsl(var(--diff-change-bar) / var(--diff-change-bar-checked-a))',
        'diff-number': 'hsl(var(--diff-number) / var(--diff-number-a))',
        'diff-number-hover': 'hsl(var(--diff-number) / var(--diff-number-hover-a))',
        'diff-gutter-text': 'hsl(var(--diff-gutter-text) / <alpha-value>)',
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
        'dialog-in': {
          from: { opacity: '0', transform: 'translate(-50%, -49%) scale(0.97)' },
          to: { opacity: '1', transform: 'translate(-50%, -50%) scale(1)' },
        },
      },
      animation: {
        locate: 'locate 1100ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'menu-flash': 'menu-flash 180ms ease-out',
        'fade-in': 'fade-in 150ms ease-out',
        'slide-up': 'slide-up 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        'dialog-in': 'dialog-in 180ms cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
};

export default preset;
