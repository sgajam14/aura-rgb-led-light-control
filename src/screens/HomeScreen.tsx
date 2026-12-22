import React from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { GlassCard } from '../components/GlassCard';
import { BrightnessSlider } from '../components/BrightnessSlider';
import { ModeSelector } from '../components/ModeSelector';
import { useAnimatedAccent } from '../components/useAnimatedAccent';
import { useAura } from '../state/AuraContext';
import { colors, radii, spacing, type } from '../theme';

const ART = Math.min(Dimensions.get('window').width - 48, 340);

function ConnectionPill({ onRetry }: { onRetry: () => void }) {
  const { status, connectError } = useAura();

  const copy: Record<string, string> = {
    idle: 'Not connected',
    scanning: 'Looking for your strip',
    connecting: 'Connecting',
    connected: 'Connected',
    disconnected: connectError ?? 'Strip disconnected',
  };
  const busy = status === 'scanning' || status === 'connecting';
  const bad = status === 'disconnected' || status === 'idle';

  return (
    <Pressable
      onPress={bad ? onRetry : undefined}
      disabled={!bad}
      accessibilityRole={bad ? 'button' : 'text'}
      style={styles.pill}
    >
      {busy ? (
        <ActivityIndicator size="small" color={colors.textSecondary} />
      ) : (
        <View
          style={[
            styles.statusDot,
            { backgroundColor: status === 'connected' ? '#30D158' : colors.danger },
          ]}
        />
      )}
      <Text style={styles.pillText}>{copy[status]}</Text>
      {bad && <Text style={styles.pillAction}>Retry</Text>}
    </Pressable>
  );
}

function NavBar() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const items: Array<{ label: string; to: keyof RootStackParamList }> = [
    { label: 'Color', to: 'Picker' },
    { label: 'Scenes', to: 'Scenes' },
    { label: 'Settings', to: 'Settings' },
  ];
  return (
    <View style={styles.nav}>
      {items.map((it, i) => (
        <React.Fragment key={it.to}>
          {i > 0 && <View style={styles.navDivider} />}
          <Pressable
            onPress={() => nav.navigate(it.to)}
            style={styles.navItem}
            accessibilityRole="button"
          >
            <Text style={styles.navLabel}>{it.label}</Text>
          </Pressable>
        </React.Fragment>
      ))}
    </View>
  );
}

/** One line, one job: tells you why the mode you picked isn't doing anything. */
function ModeNotice() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { mode, spotifyLoggedIn, spotifyError, micDenied } = useAura();

  if (mode === 'spotify' && !spotifyLoggedIn) {
    return (
      <Pressable onPress={() => nav.navigate('Settings')} style={styles.notice}>
        <Text style={styles.noticeText}>
          Log in to Spotify to sync colors. <Text style={styles.noticeLink}>Open Settings</Text>
        </Text>
      </Pressable>
    );
  }
  if (mode === 'spotify' && spotifyError) {
    return (
      <View style={styles.notice}>
        <Text style={[styles.noticeText, { color: colors.danger }]}>
          Spotify isn't responding. Check your login in Settings.
        </Text>
      </View>
    );
  }
  if (mode === 'beat' && micDenied) {
    return (
      <View style={styles.notice}>
        <Text style={[styles.noticeText, { color: colors.danger }]}>
          Beat Sync needs the microphone. Turn it on in iOS Settings › Aura.
        </Text>
      </View>
    );
  }
  return null;
}

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const {
    accent, track, power, setPower, brightness, setBrightness,
    mode, setMode, settings, connect,
  } = useAura();

  const animatedAccent = useAnimatedAccent(accent, settings.transitionMs);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing(1), paddingBottom: insets.bottom + spacing(4) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <ConnectionPill onRetry={connect} />

      {/*
        Signature: the art sits on a bloom of the exact color the strip is
        showing, so the phone previews the car. It's the only saturated thing
        on screen — everything else stays black-and-white.
      */}
      <View style={styles.artStage}>
        <Animated.View
          style={[
            styles.bloom,
            { backgroundColor: animatedAccent, opacity: power ? 0.55 : 0 },
          ]}
        />
        <View style={styles.artFrame}>
          {track?.albumArtUrl ? (
            <Image source={{ uri: track.albumArtUrl }} style={styles.art} />
          ) : (
            <Animated.View style={[styles.art, styles.artEmpty]}>
              <Animated.View style={[styles.artEmptyOrb, { backgroundColor: animatedAccent }]} />
            </Animated.View>
          )}
        </View>
      </View>

      <View style={styles.meta}>
        <Text style={styles.trackName} numberOfLines={1}>
          {track?.name ?? 'Nothing playing'}
        </Text>
        <Text style={styles.artist} numberOfLines={1}>
          {track?.artist ?? (mode === 'spotify' ? 'Start a song on Spotify' : 'Aura')}
        </Text>
      </View>

      <GlassCard style={styles.card}>
        <View style={styles.powerRow}>
          <View>
            <Text style={styles.label}>LIGHTS</Text>
            <Text style={styles.powerState}>{power ? 'On' : 'Off'}</Text>
          </View>
          <Switch
            value={power}
            onValueChange={setPower}
            trackColor={{ true: accent, false: 'rgba(255,255,255,0.16)' }}
            thumbColor="#FFFFFF"
            ios_backgroundColor="rgba(255,255,255,0.16)"
          />
        </View>

        <View style={styles.divider} />

        <ModeSelector mode={mode} accent={accent} onChange={setMode} />

        <View style={styles.divider} />

        <BrightnessSlider value={brightness} accent={accent} onChange={setBrightness} />
      </GlassCard>

      <ModeNotice />

      <NavBar />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing(3), alignItems: 'stretch' },

  pill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { ...type.body, fontSize: 13, color: colors.textSecondary },
  pillAction: { ...type.body, fontSize: 13, fontWeight: '600', color: colors.text },

  artStage: {
    height: ART + spacing(6),
    alignItems: 'center',
    justifyContent: 'center',
  },
  bloom: {
    position: 'absolute',
    width: ART * 0.9,
    height: ART * 0.9,
    borderRadius: ART,
    // A large soft shadow is the only way to get a real glow on iOS without
    // pulling in a blur/gradient dependency just for this.
    shadowColor: '#FFFFFF',
    shadowOpacity: 1,
    shadowRadius: 90,
    shadowOffset: { width: 0, height: 0 },
    transform: [{ translateY: 12 }],
  },
  artFrame: {
    width: ART,
    height: ART,
    borderRadius: radii.xl,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  art: { width: '100%', height: '100%' },
  artEmpty: { backgroundColor: '#0A0A0A', alignItems: 'center', justifyContent: 'center' },
  artEmptyOrb: { width: 64, height: 64, borderRadius: 32, opacity: 0.5 },

  meta: { marginTop: spacing(2), marginBottom: spacing(3), alignItems: 'center' },
  trackName: { ...type.title, color: colors.text, textAlign: 'center' },
  artist: { ...type.subtitle, color: colors.textSecondary, marginTop: 4, textAlign: 'center' },

  card: { padding: 18, gap: 16 },
  powerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { ...type.label, color: colors.textTertiary },
  powerState: { ...type.subtitle, fontSize: 20, fontWeight: '600', color: colors.text, marginTop: 2 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.08)' },

  notice: { marginTop: spacing(2), paddingHorizontal: spacing(2) },
  noticeText: {
    ...type.body,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  noticeLink: { color: colors.text, fontWeight: '600' },

  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing(3),
  },
  navItem: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  navDivider: { width: StyleSheet.hairlineWidth, height: 16, backgroundColor: 'rgba(255,255,255,0.14)' },
  navLabel: { ...type.label, color: colors.textSecondary },
});
