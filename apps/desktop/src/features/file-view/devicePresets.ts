/**
 * Mobile device presets for the HTML preview emulation. Each entry records the
 * viewport in CSS pixels, the safe-area insets reported to the page, and a user
 * agent string. The preview renders the bare viewport — no device shell, notch,
 * or status bar chrome.
 *
 * Landscape dimensions are derived from portrait by swapping width/height; the
 * safe-area insets swap to their corresponding edge as well.
 */

export interface DeviceSafeArea {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface DevicePreset {
  /** Stable id, used as the select value. */
  id: string;
  /** Human label shown in the picker. */
  label: string;
  /** Portrait viewport width in CSS pixels. */
  width: number;
  /** Portrait viewport height in CSS pixels. */
  height: number;
  /** User agent override, or null to keep the desktop default. */
  userAgent: string | null;
  /** Portrait safe-area insets in CSS pixels. */
  safeArea: DeviceSafeArea;
}

/** Resolve the effective viewport and safe area for a device + orientation. */
export function resolvedDevice(
  preset: DevicePreset,
  landscape: boolean,
): {
  width: number;
  height: number;
  safeArea: DeviceSafeArea;
} {
  if (!landscape) {
    return { width: preset.width, height: preset.height, safeArea: preset.safeArea };
  }
  // Landscape: rotating 90° clockwise moves the portrait top inset to the left
  // edge and the portrait bottom inset to the right edge.
  return {
    width: preset.height,
    height: preset.width,
    safeArea: {
      top: 0,
      right: preset.safeArea.bottom,
      bottom: 0,
      left: preset.safeArea.top,
    },
  };
}

export const DEVICE_PRESETS: DevicePreset[] = [
  {
    id: 'responsive',
    label: 'Responsive',
    width: 0,
    height: 0,
    userAgent: null,
    safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
  },
  {
    id: 'iphone-15-pro',
    label: 'iPhone 15 Pro',
    width: 393,
    height: 852,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    safeArea: { top: 59, right: 0, bottom: 34, left: 0 },
  },
  {
    id: 'iphone-14',
    label: 'iPhone 14',
    width: 390,
    height: 844,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
    safeArea: { top: 47, right: 0, bottom: 34, left: 0 },
  },
  {
    id: 'iphone-se',
    label: 'iPhone SE',
    width: 375,
    height: 667,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
    safeArea: { top: 20, right: 0, bottom: 0, left: 0 },
  },
  {
    id: 'ipad-pro-11',
    label: 'iPad Pro 11"',
    width: 834,
    height: 1194,
    userAgent:
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    safeArea: { top: 24, right: 0, bottom: 20, left: 0 },
  },
  {
    id: 'ipad-mini',
    label: 'iPad mini',
    width: 744,
    height: 1133,
    userAgent:
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    safeArea: { top: 24, right: 0, bottom: 20, left: 0 },
  },
];
