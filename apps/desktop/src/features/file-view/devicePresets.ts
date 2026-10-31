/**
 * Mobile device presets for the HTML preview emulation. Each entry records the
 * viewport in CSS pixels, the safe-area insets (notch / Dynamic Island / home
 * indicator), and a user agent string, plus enough geometry to draw the notch
 * chrome overlay.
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
  /**
   * Notch / Dynamic Island overlay description, in CSS pixels, relative to the
   * portrait top edge. `null` means the device has no notch (plain rectangle
   * with rounded corners only).
   */
  notch: {
    /** The visual style: 'dynamic-island' (pill), 'notch' (wide cutout), 'none'. */
    style: 'dynamic-island' | 'notch' | 'none';
    /** Horizontal center offset from the viewport center, in px. */
    x: number;
    /** Distance from the top edge, in px. */
    y: number;
    /** Width in px. */
    width: number;
    /** Height in px. */
    height: number;
    /** Corner radius in px. */
    radius: number;
  } | null;
}

export interface DeviceOrientation {
  device: DevicePreset;
  landscape: boolean;
}

/** Resolve the effective viewport and safe area for a device + orientation. */
export function resolvedDevice(
  preset: DevicePreset,
  landscape: boolean,
): {
  width: number;
  height: number;
  safeArea: DeviceSafeArea;
  notch: DevicePreset['notch'];
} {
  const width = landscape ? preset.height : preset.width;
  const height = landscape ? preset.width : preset.height;
  if (!landscape) {
    return { width, height, safeArea: preset.safeArea, notch: preset.notch };
  }
  // Landscape: the notch moves to the left edge (top edge rotates left).
  const safeArea: DeviceSafeArea = {
    top: 0,
    right: preset.safeArea.top,
    bottom: 0,
    left: preset.safeArea.bottom,
  };
  let notch = preset.notch;
  if (notch && notch.style !== 'none') {
    // Rotate the notch 90deg clockwise: it now sits on the left edge, centered
    // vertically. The Dynamic Island pill becomes taller than wide.
    notch = {
      ...notch,
      x: notch.y,
      y: height / 2 - notch.width / 2,
      width: notch.height,
      height: notch.width,
      radius: notch.radius,
    };
  }
  return { width, height, safeArea, notch };
}

export const DEVICE_PRESETS: DevicePreset[] = [
  {
    id: 'responsive',
    label: 'Responsive',
    width: 0,
    height: 0,
    userAgent: null,
    safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
    notch: null,
  },
  {
    id: 'iphone-15-pro',
    label: 'iPhone 15 Pro',
    width: 393,
    height: 852,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    safeArea: { top: 59, right: 0, bottom: 34, left: 0 },
    notch: { style: 'dynamic-island', x: 0, y: 11, width: 126, height: 37, radius: 19 },
  },
  {
    id: 'iphone-14',
    label: 'iPhone 14',
    width: 390,
    height: 844,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
    safeArea: { top: 47, right: 0, bottom: 34, left: 0 },
    notch: { style: 'notch', x: 0, y: 12, width: 210, height: 30, radius: 15 },
  },
  {
    id: 'iphone-se',
    label: 'iPhone SE',
    width: 375,
    height: 667,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
    safeArea: { top: 20, right: 0, bottom: 0, left: 0 },
    notch: null,
  },
  {
    id: 'ipad-pro-11',
    label: 'iPad Pro 11"',
    width: 834,
    height: 1194,
    userAgent:
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    safeArea: { top: 24, right: 0, bottom: 20, left: 0 },
    notch: null,
  },
  {
    id: 'ipad-mini',
    label: 'iPad mini',
    width: 744,
    height: 1133,
    userAgent:
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    safeArea: { top: 24, right: 0, bottom: 20, left: 0 },
    notch: null,
  },
];
