import { Platform } from 'react-native';

export const colors = {
  bg: '#000000',
  surface: 'rgba(255,255,255,0.06)',
  surfaceBorder: 'rgba(255,255,255,0.10)',
  text: '#FFFFFF',
  textSecondary: 'rgba(235,235,245,0.60)',
  textTertiary: 'rgba(235,235,245,0.30)',
  danger: '#FF453A',
  defaultAccent: '#7A7AFF',
};

export const radii = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 };

export const spacing = (n: number) => n * 8;

const face = Platform.select({ ios: 'SF Pro Display', default: 'System' });
const faceText = Platform.select({ ios: 'SF Pro Text', default: 'System' });

export const type = {
  // Large title for the track name — tight tracking, heavy weight.
  title: { fontFamily: face, fontSize: 28, fontWeight: '700' as const, letterSpacing: -0.5 },
  subtitle: { fontFamily: faceText, fontSize: 17, fontWeight: '400' as const, letterSpacing: -0.2 },
  // All-caps utility face for mode indicators and section labels.
  label: { fontFamily: faceText, fontSize: 11, fontWeight: '600' as const, letterSpacing: 1.4 },
  body: { fontFamily: faceText, fontSize: 15, fontWeight: '400' as const },
};

export const timing = {
  // How long the LED fades between two colors, and the matching UI fade.
  transitionMs: 800,
  pollMs: 2000,
  trackChangeDebounceMs: 1000,
};
