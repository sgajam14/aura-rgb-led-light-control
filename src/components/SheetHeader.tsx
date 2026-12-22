import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, type } from '../theme';

export function SheetHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <View style={styles.row}>
      <View style={styles.grabber} />
      <Text style={styles.title}>{title}</Text>
      <Pressable onPress={onClose} hitSlop={16} accessibilityRole="button">
        <Text style={styles.done}>Done</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing(3),
    paddingTop: spacing(2),
    paddingBottom: spacing(2),
  },
  grabber: { width: 44 },
  title: { ...type.subtitle, fontSize: 17, fontWeight: '600', color: colors.text },
  done: { ...type.subtitle, fontWeight: '600', color: colors.text, width: 44, textAlign: 'right' },
});
