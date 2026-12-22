import React from 'react';
import { StyleSheet, View, ViewProps } from 'react-native';
import { BlurView } from 'expo-blur';
import { colors, radii } from '../theme';

type Props = ViewProps & { intensity?: number };

/**
 * On pure black, a blur alone is invisible — there's nothing behind it to blur.
 * The hairline border and the faint white fill are what make the card read as
 * glass; the blur only matters where album art glow bleeds underneath.
 */
export function GlassCard({ style, children, intensity = 24, ...rest }: Props) {
  return (
    <View style={[styles.wrap, style]} {...rest}>
      <BlurView intensity={intensity} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, styles.fill]} />
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radii.lg,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  fill: { backgroundColor: colors.surface },
  content: { padding: 16 },
});
