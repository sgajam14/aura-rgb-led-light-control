# Getting Aura onto TestFlight

Internal-only distribution. No App Review, no screenshots, no privacy
questionnaire — builds go live to your own devices in ~15 minutes.

## One-time setup

**1. Apple Developer Program — $99/year.**
developer.apple.com/programs → Enroll. Individual enrollment is fine. Approval
is usually same-day but can take 48 hours, so start here.

**2. Fill in the placeholders.**

- `src/spotify/auth.ts` → `SPOTIFY_CLIENT_ID`
- `eas.json` → `appleId` (your Apple ID email) and `appleTeamId` (found at
  developer.apple.com/account → Membership)
- Leave `ascAppId` alone; EAS prints it after the first submit.

**3. Spotify redirect URI.**
developer.spotify.com/dashboard → your app → Settings → Redirect URIs →
add `aura://callback`. This must match exactly or login fails silently.

**4. Confirm the bundle ID is yours.**
`app.json` currently says `com.yash.aura`. It has to be globally unique across
the App Store — change it if it collides. Change it *now*: swapping it later
means regenerating certificates and provisioning profiles.

**5. Install tooling.**

```
npm install
npm install -g eas-cli
eas login          # free Expo account
```

## Build and submit

**6. Generate native projects.**

```
npx expo prebuild --clean
```

BLE and the mic stream are native modules — this step is what makes them exist.

**7. Link the project to EAS.**

```
eas init
```

**8. Build and ship in one command.**

```
eas build --platform ios --profile production --auto-submit
```

You'll be prompted to log in to Apple. Let EAS manage signing — say yes to
generating the distribution certificate and provisioning profile. It will
auto-create the app record in App Store Connect; you don't need to make it by
hand.

Build takes 10–20 minutes on EAS servers. You don't need a Mac.

**9. Wait for processing.**
Upload success ≠ available. Apple processes the binary for another 10–15
minutes. Watch for the "Your app is now available for TestFlight testing" email
— if something's wrong you'll get "Your app binary is invalid" instead, and the
email is the only place that says why.

## Get it on your phone

**10. Add yourself as an internal tester.**
App Store Connect → your app → TestFlight → Internal Testing → create a group →
add yourself. Internal testers must be users on your App Store Connect account
(Users and Access). Up to 100.

**11. Install TestFlight on your iPhone**, accept the emailed invite, install.

## Every build after that

```
eas build --platform ios --profile production --auto-submit
```

`autoIncrement` is on, so build numbers take care of themselves. There's also
`npx testflight`, which wraps the same thing interactively if you'd rather be
walked through it.

## Things that will bite you

- **Builds expire after 90 days.** Personal-use apps get rebuilt on Apple's
  schedule, not yours. Calendar reminder at ~80 days.
- **Delete the dev build first.** iOS won't install two apps with the same
  bundle ID, so remove the `expo run:ios` build before installing from
  TestFlight.
- **Don't enable External Testing.** That triggers Beta App Review, and reviewers
  can't pair with an LED strip they don't have. Internal only.
- **`UIBackgroundModes: audio`** is declared for beat sync. Harmless for internal
  testing; it's the kind of thing App Review would question, which is another
  reason to stay internal.
- **BLE won't work in Simulator, ever.** Not an EAS problem — the Simulator has
  no Bluetooth radio. Test on the device.
