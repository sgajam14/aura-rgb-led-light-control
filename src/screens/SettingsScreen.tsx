import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SheetHeader } from '../components/SheetHeader';
import { GlassCard } from '../components/GlassCard';
import { useAura } from '../state/AuraContext';
import { DEVICE_NAME } from '../ble/protocol';
import { clearDiag, getDiag, onDiagChange } from '../debug/diag';
import { colors, radii, spacing, type } from '../theme';

const SPEEDS = [
  { label: 'Instant', ms: 0 },
  { label: 'Quick', ms: 300 },
  { label: 'Smooth', ms: 800 },
  { label: 'Slow', ms: 2000 },
];

function Segmented<T>({
  options,
  value,
  accent,
  onChange,
}: {
  options: Array<{ label: string; value: T }>;
  value: T;
  accent: string;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segment}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.label}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.segmentItem, active && { backgroundColor: 'rgba(255,255,255,0.12)' }]}
          >
            <Text style={[styles.segmentLabel, active && { color: colors.text }]}>{o.label}</Text>
            {active && <View style={[styles.segmentBar, { backgroundColor: accent }]} />}
          </Pressable>
        );
      })}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <GlassCard style={styles.card}>{children}</GlassCard>
    </View>
  );
}

export function SettingsScreen() {
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const {
    settings, updateSettings, accent, spotifyLoggedIn, loginSpotify, logoutSpotify,
    status, connect, disconnect, resyncLights,
  } = useAura();

  const confirmLogout = () => {
    Alert.alert('Log out of Spotify', 'Spotify Sync will stop until you log back in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => void logoutSpotify() },
    ]);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <SheetHeader title="Settings" onClose={() => nav.goBack()} />

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + spacing(4) }]}
        showsVerticalScrollIndicator={false}
      >
        <Section title="SPOTIFY">
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{spotifyLoggedIn ? 'Connected' : 'Not connected'}</Text>
              <Text style={styles.rowSub}>
                {spotifyLoggedIn
                  ? 'Aura reads what you\u2019re playing to pick colors.'
                  : 'Log in to color the strip from your album art.'}
              </Text>
            </View>
            <Pressable
              onPress={spotifyLoggedIn ? confirmLogout : () => void loginSpotify()}
              style={[styles.action, spotifyLoggedIn && styles.actionQuiet]}
              accessibilityRole="button"
            >
              <Text style={[styles.actionText, spotifyLoggedIn && { color: colors.danger }]}>
                {spotifyLoggedIn ? 'Log out' : 'Log in'}
              </Text>
            </Pressable>
          </View>
        </Section>

        <Section title="TRANSITIONS">
          <Text style={styles.rowSub}>How long the strip takes to fade between colors.</Text>
          <View style={{ height: 12 }} />
          <Segmented
            options={SPEEDS.map((s) => ({ label: s.label, value: s.ms }))}
            value={settings.transitionMs}
            accent={accent}
            onChange={(ms) => void updateSettings({ transitionMs: ms })}
          />
        </Section>

        <Section title="PALETTE">
          <Text style={styles.rowSub}>
            Which color to pull from album art. Vibrant is punchy; Muted is closer to the
            cover's overall tone.
          </Text>
          <View style={{ height: 12 }} />
          <Segmented
            options={[
              { label: 'Vibrant', value: 'vibrant' as const },
              { label: 'Muted', value: 'muted' as const },
            ]}
            value={settings.palettePreference}
            accent={accent}
            onChange={(v) => void updateSettings({ palettePreference: v })}
          />
        </Section>

        <Section title="STRIP">
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{DEVICE_NAME}</Text>
              <Text style={styles.rowSub}>
                {status === 'connected' ? 'Connected over Bluetooth' : 'Not connected'}
              </Text>
            </View>
            <Pressable
              onPress={status === 'connected' ? () => void disconnect() : () => void connect()}
              style={[styles.action, status === 'connected' && styles.actionQuiet]}
              accessibilityRole="button"
            >
              <Text style={styles.actionText}>
                {status === 'connected' ? 'Disconnect' : 'Connect'}
              </Text>
            </Pressable>
          </View>

          <View style={{ height: 12 }} />
          <Pressable
            onPress={() => void resyncLights()}
            disabled={status !== 'connected'}
            accessibilityRole="button"
            style={[styles.action, status !== 'connected' && styles.actionQuiet]}
          >
            <Text style={styles.actionText}>Resync Lights</Text>
          </Pressable>
        </Section>

        <DiagnosticsSection />

        <Text style={styles.version}>Aura 1.0.0</Text>
      </ScrollView>
    </View>
  );
}

function fmtTime(t: number) {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Recent background/sync events, newest first. For diagnosing background sync. */
function DiagnosticsSection() {
  const [, setVersion] = useState(0);
  useEffect(() => onDiagChange(() => setVersion((v) => v + 1)), []);
  const entries = getDiag().slice(-60).reverse();

  return (
    <Section title="DIAGNOSTICS">
      <Text style={styles.rowSub}>
        Recent sync events. A long gap in times means iOS paused the app.
      </Text>
      <View style={{ height: 12 }} />
      {entries.length === 0 ? (
        <Text style={styles.rowSub}>No events yet.</Text>
      ) : (
        entries.map((e, i) => (
          <Text key={`${e.t}-${i}`} style={styles.diagLine} selectable>
            {fmtTime(e.t)}  {e.msg}
          </Text>
        ))
      )}
      <View style={{ height: 12 }} />
      <Pressable
        onPress={clearDiag}
        style={[styles.action, styles.actionQuiet]}
        accessibilityRole="button"
      >
        <Text style={styles.actionText}>Clear Log</Text>
      </Pressable>
    </Section>
  );
}

const styles = StyleSheet.create({
  diagLine: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    fontFamily: 'Menlo',
    lineHeight: 18,
  },
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: spacing(3) },

  section: { marginTop: spacing(2) },
  sectionTitle: { ...type.label, color: colors.textTertiary, marginBottom: 8, marginLeft: 4 },
  card: { padding: 18 },

  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowTitle: { ...type.subtitle, fontSize: 17, fontWeight: '600', color: colors.text },
  rowSub: { ...type.body, fontSize: 13, color: colors.textSecondary, marginTop: 3, lineHeight: 18 },

  action: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  actionQuiet: { backgroundColor: 'rgba(255,255,255,0.07)' },
  actionText: { ...type.body, fontSize: 14, fontWeight: '600', color: colors.text },

  segment: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: radii.md,
    padding: 4,
    gap: 4,
  },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radii.sm },
  segmentLabel: { ...type.body, fontSize: 13, fontWeight: '600', color: colors.textTertiary },
  segmentBar: { height: 2, width: 16, borderRadius: 1, marginTop: 5 },

  version: {
    ...type.label,
    color: colors.textTertiary,
    textAlign: 'center',
    marginTop: spacing(5),
  },
});
