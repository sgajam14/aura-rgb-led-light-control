import React, { useRef, useState } from 'react';
import { LayoutChangeEvent, PanResponder, StyleSheet, Text, View } from 'react-native';
import { colors, radii, type } from '../theme';

type Props = {
  value: number;
  accent: string;
  onChange: (v: number) => void;
};

const HEIGHT = 56;

/**
 * A fill-style slider rather than a thumb-on-track: it reads as a level, which
 * is what brightness is, and it's a much bigger hit target while driving.
 */
export function BrightnessSlider({ value, accent, onChange }: Props) {
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => update(e.nativeEvent.locationX),
      onPanResponderMove: (e) => update(e.nativeEvent.locationX),
    })
  ).current;

  function update(x: number) {
    if (!widthRef.current) return;
    const next = Math.max(0.02, Math.min(1, x / widthRef.current));
    onChangeRef.current(next);
  }

  const onLayout = (e: LayoutChangeEvent) => {
    widthRef.current = e.nativeEvent.layout.width;
    setWidth(e.nativeEvent.layout.width);
  };

  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.label}>BRIGHTNESS</Text>
        <Text style={styles.value}>{Math.round(value * 100)}%</Text>
      </View>
      <View style={styles.track} onLayout={onLayout} {...responder.panHandlers}>
        <View
          style={[styles.fill, { width: width * value, backgroundColor: accent }]}
          pointerEvents="none"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  label: { ...type.label, color: colors.textTertiary },
  value: { ...type.label, color: colors.textSecondary },
  track: {
    height: HEIGHT,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, opacity: 0.85 },
});
