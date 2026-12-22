import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Mode } from '../state/AuraContext';
import { colors, radii, type } from '../theme';

const MODES: Array<{ key: Mode; label: string }> = [
  { key: 'spotify', label: 'SPOTIFY' },
  { key: 'beat', label: 'BEAT' },
  { key: 'manual', label: 'MANUAL' },
];

export function ModeSelector({
  mode,
  accent,
  onChange,
}: {
  mode: Mode;
  accent: string;
  onChange: (m: Mode) => void;
}) {
  return (
    <View style={styles.row}>
      {MODES.map((m) => {
        const active = m.key === mode;
        return (
          <Pressable
            key={m.key}
            onPress={() => onChange(m.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.item, active && { backgroundColor: 'rgba(255,255,255,0.10)' }]}
          >
            {active && <View style={[styles.dot, { backgroundColor: accent }]} />}
            <Text style={[styles.label, active && styles.labelActive]}>{m.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: radii.pill,
    padding: 4,
  },
  item: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  label: { ...type.label, color: colors.textTertiary },
  labelActive: { color: colors.text },
});
