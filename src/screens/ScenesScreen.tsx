import React from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SheetHeader } from '../components/SheetHeader';
import { Scene, useAura } from '../state/AuraContext';
import { rgbToHex } from '../ble/protocol';
import { colors, radii, spacing, type } from '../theme';

function SceneRow({
  scene,
  active,
  onApply,
  onDelete,
}: {
  scene: Scene;
  active: boolean;
  onApply: () => void;
  onDelete: () => void;
}) {
  const hex = rgbToHex(scene.color);
  return (
    <Pressable
      onPress={onApply}
      onLongPress={onDelete}
      delayLongPress={400}
      accessibilityRole="button"
      accessibilityHint="Long press to delete"
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={[styles.swatch, { backgroundColor: hex, shadowColor: hex }]} />
      <View style={styles.rowText}>
        <Text style={styles.name}>{scene.name}</Text>
        <Text style={styles.hex}>{hex.toUpperCase()}</Text>
      </View>
      {active && <View style={[styles.activeDot, { backgroundColor: hex }]} />}
    </Pressable>
  );
}

export function ScenesScreen() {
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { scenes, setManualColor, deleteScene, color, saveScene } = useAura();

  const currentHex = rgbToHex(color);

  const confirmDelete = (scene: Scene) => {
    Alert.alert('Delete scene', `"${scene.name}" will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteScene(scene.id) },
    ]);
  };

  const addCurrent = () => {
    Alert.prompt(
      'Save scene',
      'Name the color currently on your strip.',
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
      <SheetHeader title="Scenes" onClose={() => nav.goBack()} />

      <FlatList
        data={scenes}
        keyExtractor={(s) => s.id}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing(3) }]}
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No scenes yet</Text>
            <Text style={styles.emptyBody}>
              Save a color you like and it'll be one tap away next time you get in.
            </Text>
          </View>
        }
        ListFooterComponent={
          <Pressable onPress={addCurrent} style={styles.add} accessibilityRole="button">
            <View style={[styles.swatch, { backgroundColor: currentHex, shadowColor: currentHex }]} />
            <Text style={styles.addText}>Save current color</Text>
          </Pressable>
        }
        renderItem={({ item }) => (
          <SceneRow
            scene={item}
            active={rgbToHex(item.color) === currentHex}
            onApply={() => {
              setManualColor(item.color);
              nav.goBack();
            }}
            onDelete={() => confirmDelete(item)}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { paddingHorizontal: spacing(3), paddingTop: spacing(1) },

  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderRadius: radii.md },
  rowPressed: { backgroundColor: 'rgba(255,255,255,0.05)' },
  rowText: { flex: 1 },
  // Every swatch glows in its own color — the list reads as a row of lights,
  // which is what it is.
  swatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
    shadowOpacity: 0.9,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
  },
  name: { ...type.subtitle, fontSize: 17, fontWeight: '500', color: colors.text },
  hex: { ...type.label, fontSize: 11, color: colors.textTertiary, marginTop: 3 },
  activeDot: { width: 8, height: 8, borderRadius: 4 },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.07)' },

  empty: { paddingVertical: spacing(6), alignItems: 'center' },
  emptyTitle: { ...type.subtitle, fontSize: 19, fontWeight: '600', color: colors.text },
  emptyBody: {
    ...type.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 260,
    lineHeight: 20,
  },

  add: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, marginTop: spacing(2) },
  addText: { ...type.subtitle, fontWeight: '600', color: colors.text },
});
