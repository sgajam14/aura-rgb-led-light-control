import * as AuthSession from 'expo-auth-session';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Create an app at developer.spotify.com, add `aura://callback` as a redirect
// URI, and drop the client ID here. PKCE means no client secret is needed.
export const SPOTIFY_CLIENT_ID = 'f253af45c19243b49aa1d01bd81fe36b';

const SCOPES = ['user-read-currently-playing', 'user-read-playback-state'];
const STORAGE_KEY = 'aura.spotify.tokens';

const discovery: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: 'https://accounts.spotify.com/authorize',
  tokenEndpoint: 'https://accounts.spotify.com/api/token',
};

const redirectUri = AuthSession.makeRedirectUri({ scheme: 'aura', path: 'callback' });

type Tokens = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
};

let cached: Tokens | null = null;

async function save(t: Tokens | null) {
  cached = t;
  if (t) await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(t));
  else await AsyncStorage.removeItem(STORAGE_KEY);
}

async function load(): Promise<Tokens | null> {
  if (cached) return cached;
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  cached = raw ? JSON.parse(raw) : null;
  return cached;
}

export async function isLoggedIn(): Promise<boolean> {
  return (await load()) !== null;
}

export async function login(): Promise<boolean> {
  const request = new AuthSession.AuthRequest({
    clientId: SPOTIFY_CLIENT_ID,
    scopes: SCOPES,
    redirectUri,
    usePKCE: true,
    responseType: AuthSession.ResponseType.Code,
  });

  const result = await request.promptAsync(discovery);
  if (result.type !== 'success' || !result.params.code) return false;

  const token = await AuthSession.exchangeCodeAsync(
    {
      clientId: SPOTIFY_CLIENT_ID,
      code: result.params.code,
      redirectUri,
      extraParams: { code_verifier: request.codeVerifier! },
    },
    discovery
  );

  await save({
    accessToken: token.accessToken,
    refreshToken: token.refreshToken!,
    expiresAt: Date.now() + (token.expiresIn ?? 3600) * 1000,
  });
  return true;
}

export async function logout(): Promise<void> {
  await save(null);
}

/** Returns a valid access token, refreshing 60s before expiry. Null if logged out. */
export async function getAccessToken(): Promise<string | null> {
  const t = await load();
  if (!t) return null;
  if (Date.now() < t.expiresAt - 60_000) return t.accessToken;

  try {
    const refreshed = await AuthSession.refreshAsync(
      { clientId: SPOTIFY_CLIENT_ID, refreshToken: t.refreshToken },
      discovery
    );
    const next: Tokens = {
      accessToken: refreshed.accessToken,
      // Spotify doesn't always return a new refresh token — keep the old one.
      refreshToken: refreshed.refreshToken ?? t.refreshToken,
      expiresAt: Date.now() + (refreshed.expiresIn ?? 3600) * 1000,
    };
    await save(next);
    return next.accessToken;
  } catch {
    await save(null);
    return null;
  }
}
