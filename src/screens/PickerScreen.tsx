import React, { useRef, useState } from 'react';
import { Alert, Dimensions, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ColorWheel } from '../components/ColorWheel';
import { BrightnessSlider } from '../components/BrightnessSlider';
import { SheetHeader } from '../components/SheetHeader';
import { GlassCard } from '../components/GlassCard';
import { useAura } from '../state/AuraContext';
import { rgbToHex } from '../ble/protocol';
import { HSV, rgbToHsv } from '../color/convert';
import { colors, radii, spacing, type } from '../theme';

const WHEEL = Math.min(Dimensions.get('window').width - 80, 300);

export function PickerScreen() {
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { color, setManualColor, brightness, setBrightness, saveScene } = useAura();

  const [hsv, setHsv] = useState<HSV>(() => ({ ...rgbToHsv(color), v: 1 }));
  const accent = rgbToHex(color);

  // The wheel fires on every pan frame. Writing each one would swamp the
  // 40ms BLE queue with colors nobody sees, so trailing-throttle to 60ms.
  const throttle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(color);

  const onWheel = (rgb: typeof color, next: HSV) => {
    setHsv(next);
    latest.current = rgb;
    if (throttle.current) return;
    throttle.current = setTimeout(() => {
      throttle.current = null;
      setManualColor(latest.current);
    }, 60);
  };

  const onSave = () => {
    Alert.prompt(
      'Save scene',
      'Name this color.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save',
          onPress: (name) => {
            const trimmed = name?.trim();
            if (trimmed) void saveScene(trimmed);
          },
        },
      ],
      'plain-text',
      ''
    );
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <SheetHeader title="Color" onClose={() => nav.goBack()} />

      <View style={styles.body}>
        <View style={styles.wheelWrap}>
          <View style={[styles.wheelGlow, { backgroundColor: accent }]} />
          <ColorWheel size={WHEEL} hsv={hsv} onChange={onWheel} />
        </View>

        <View style={styles.readout}>
          <View style={[styles.swatch, { backgroundColor: accent }]} />
          <Text style={styles.hex}>{accent.toUpperCase()}</Text>
        </View>

        <GlassCard style={styles.card}>
          <BrightnessSlider value={brightness} accent={accent} onChange={setBrightness} />
        </GlassCard>

        <Pressable onPress={onSave} style={styles.save} accessibilityRole="button">
          <Text style={styles.saveText}>Save as scene</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1, paddingHorizontal: spacing(3), alignItems: 'center' },

  wheelWrap: { marginTop: spacing(2), alignItems: 'center', justifyContent: 'center' },
  wheelGlow: {
    position: 'absolute',
    width: WHEEL * 0.8,
    height: WHEEL * 0.8,
    borderRadius: WHEEL,
    shadowColor: '#FFFFFF',
    shadowOpacity: 1,
    shadowRadius: 70,
    shadowOffset: { width: 0, height: 0 },
    opacity: 0.4,
  },

  readout: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: spacing(3) },
  swatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  hex: { ...type.label, fontSize: 14, color: colors.textSecondary },

  card: { alignSelf: 'stretch', marginTop: spacing(3), padding: 18 },

  save: {
    marginTop: spacing(2),
    alignSelf: 'stretch',
    paddingVertical: 16,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
  },
  saveText: { ...type.subtitle, fontWeight: '600', color: colors.text },
});
