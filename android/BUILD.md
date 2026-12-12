# Building the FormPilot Android app

The Android app is a Trusted Web Activity (TWA): a small Android shell that opens https://formpilot.metasysltd.com full screen in Chrome. It is built with Bubblewrap CLI 1.28.1 from one hand-written file, `android/twa-manifest.json`. Everything else in this folder is generated and can be thrown away and rebuilt.

Do these steps on the Mac, in Terminal, from the repo folder. `PLAY-LAUNCH.md` (repo root) says when to do each one.

Checked on 2026-12-12 on this Mac: the Bubblewrap config in step 1 and step 3 (including the test build) worked as written. Step 4 (the signed release) needs your upload key, so it has not been run yet.

## What you need first

- Node 22 or newer (`node --version`).
- The website (or the old GitHub Pages copy) serving the icon URLs in `twa-manifest.json`. Bubblewrap downloads and checks the icon every time it generates the project.
- JDK 17 and the Android command line tools from Homebrew. Bubblewrap is NOT installed globally: the npm scripts run it with `npx @bubblewrap/cli@1.28.1`, so the version is always exactly 1.28.1.

Versions that worked: Bubblewrap 1.28.1, Homebrew OpenJDK 17.0.21, Gradle 8.11.1 and Android Gradle Plugin 8.9.1 (both chosen by Bubblewrap), compile and target SDK 36, build tools 35.0.0 (Gradle) and 36.1.0 (Bubblewrap signing tools).

## 1. Point Bubblewrap at Java and the Android tools (once per Mac)

Bubblewrap normally offers to download its own Java and Android SDK. We do not want that: it uses the Homebrew copies instead, through the file `~/.bubblewrap/config.json`.

On this Mac this is already done. On a new Mac, first install the tools (the `--licenses` step shows the Android SDK terms; read and accept them yourself):

```
brew install openjdk@17
brew install --cask android-commandlinetools
sdkmanager --licenses
sdkmanager "platforms;android-36" "build-tools;35.0.0" "build-tools;36.1.0" "platform-tools"
```

Then set up the Bubblewrap config. Bubblewrap only accepts an Android SDK folder that has a `bin` folder at the top, and the Homebrew one does not. So we make a small folder of shortcuts, `~/.bubblewrap/android_sdk`, that points at the Homebrew SDK and adds that `bin` folder. Copy and paste this whole block:

```
HB=/opt/homebrew/share/android-commandlinetools
S="$HOME/.bubblewrap/android_sdk"
mkdir -p "$S/bin"
for d in build-tools cmdline-tools emulator licenses platform-tools platforms system-images; do
  [ -e "$S/$d" ] || ln -s "$HB/$d" "$S/$d"
done
for f in "$HB"/cmdline-tools/latest/bin/*; do ln -sf "$f" "$S/bin/$(basename "$f")"; done
cat > "$HOME/.bubblewrap/config.json" <<EOF
{
  "jdkPath": "/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk",
  "androidSdkPath": "$S"
}
EOF
```

Check it:

```
cd android && npx -y @bubblewrap/cli@1.28.1 doctor; cd ..
```

You want: `Your jdkpath and androidSdkPath are valid.` If it ever asks to install a JDK or SDK, answer **n** and fix the config instead.

Notes:

- `jdkPath` is the `openjdk.jdk` folder, not `.../Contents/Home`. Bubblewrap adds `Contents/Home` itself on a Mac. It must be Java 17.
- Anything installed through the shortcuts (for example build tools) lands in the real Homebrew SDK folder.

## 2. Create the upload key (once, then keep it forever)

The upload key proves to Google Play that a new version really comes from you. Google then signs the app for users with its own keys (Play App Signing).

```
mkdir -p ~/.formpilot-keys
chmod 700 ~/.formpilot-keys
/opt/homebrew/opt/openjdk@17/bin/keytool -genkeypair -v \
  -keystore ~/.formpilot-keys/upload.jks -alias upload \
  -keyalg RSA -keysize 4096 -validity 10000 -storetype PKCS12
```

- Use a password made of **letters and digits only**, at least 12 characters. Bubblewrap passes it to the signing tools inside double quotes without escaping, so characters like `$`, `"`, backtick or backslash break the build.
- With PKCS12 the key password and the keystore password are the same.
- For the name and organisation questions, use your company details. They are stored in the certificate but users never see them.

**Back it up now.** Put `upload.jks`, the alias (`upload`) and the password in your password manager, plus one offline copy (for example a USB stick in a drawer). If you lose it, Play support can reset the upload key, but that takes days.

**Never put the key in the repo.** The repo is published as a website, so a key file in it could be downloaded by anyone. It lives only in `~/.formpilot-keys/`. The `signingKey.path` in `twa-manifest.json` says `~/.formpilot-keys/upload.jks` for reference, but Bubblewrap does not expand `~` there, so the build script passes the full path (`$HOME/.formpilot-keys/upload.jks`) with `--signingKeyPath`. If you run `bubblewrap build` by hand, pass it the same way.

## 3. Generate the Android project

```
npm run android:generate
```

This runs `npx --yes @bubblewrap/cli@1.28.1 update --manifest=./twa-manifest.json --skipVersionUpgrade` inside `android/`. It asks no questions and takes about a minute. It deletes and recreates the generated files (`app/`, `gradle/`, `build.gradle`, `settings.gradle`, `gradle.properties`, `gradlew`, `gradlew.bat`, `store_icon.png`) and writes `manifest-checksum.txt`. `twa-manifest.json`, `.gitignore` and this file are kept, and `--skipVersionUpgrade` leaves the version in `twa-manifest.json` alone. Never edit the generated files by hand: the next `update` wipes them. All of them are git-ignored (see `android/.gitignore`).

What the generated app does:

- App id `com.metasysltd.formpilot`. Opens `https://formpilot.metasysltd.com/?source=twa`. The `source=twa` part tells the web app it is inside the Android app, so it shows Google Play prices and hides the website checkout.
- Targets Android 16 (targetSdk 36, fixed by Bubblewrap 1.28.1) and runs on Android 7.0 and newer (minSdk 24).
- Has Google Play Billing switched on (`features.playBilling`), which pulls in androidbrowserhelper billing 1.2.0 (Play Billing Library 8.3.0) and adds the billing permission. Bubblewrap requires `enableNotifications: true` for that, so the app also asks for the notification permission. FormPilot does not send notifications.
- Includes the asset statement for `https://formpilot.metasysltd.com` (string resource `assetStatements`), the app side of the asset links in step 5.
- Falls back to a Chrome Custom Tab (with a URL bar) on phones without a browser that supports TWAs.
- Asks for portrait, but Android 16 ignores that on tablets and foldables, so the web app must also look right in landscape.

### Test build (optional, no key needed)

This proves the project compiles. It signs with the automatic Android debug key, so it cannot go to Play.

```
cd android
JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home \
ANDROID_HOME="$HOME/.bubblewrap/android_sdk" \
./gradlew assembleDebug
cd ..
```

Output: `android/app/build/outputs/apk/debug/app-debug.apk` (about 5.7 MB). The first run downloads Gradle and the libraries (a few minutes) and may install build tools 35.0.0 into the SDK by itself.

## 4. Build the signed release

```
read -s "BUBBLEWRAP_KEYSTORE_PASSWORD?Upload key password: "; echo
export BUBBLEWRAP_KEYSTORE_PASSWORD
export BUBBLEWRAP_KEY_PASSWORD="$BUBBLEWRAP_KEYSTORE_PASSWORD"
npm run android:build-release
```

(The `read -s` line is for zsh, the Mac default. It reads the password without showing it, so it never lands in your shell history. Both variables must be set, or Bubblewrap asks for the passwords instead.)

`npm run android:build-release` runs `npx --yes @bubblewrap/cli@1.28.1 build --manifest=./twa-manifest.json --signingKeyPath="$HOME/.formpilot-keys/upload.jks" --signingKeyAlias=upload` inside `android/`. Bubblewrap takes Java and the SDK from `~/.bubblewrap/config.json`, so no other setup is needed. If build tools 36.1.0 are missing it installs them first.

Outputs, inside `android/`:

- `app-release-bundle.aab`: upload this to Google Play.
- `app-release-signed.apk`: for installing on your own phone to test (`adb install app-release-signed.apk`). Sideloaded builds need the Chrome flag `chrome://flags#enable-debug-for-store-billing` before Play Billing works in them. Builds installed from a Play testing track do not.

If the build asks "update the project" (it does when `twa-manifest.json` changed since the last `android:generate`), press **Ctrl+C**, run `npm run android:generate`, then build again. Answering yes there would also raise the version code and ask for a new version name.

When you are done: `unset BUBBLEWRAP_KEYSTORE_PASSWORD BUBBLEWRAP_KEY_PASSWORD`.

## 5. Asset links (so the app opens without a URL bar)

Chrome only shows the site full screen when `https://formpilot.metasysltd.com/.well-known/assetlinks.json` lists the SHA-256 fingerprint of the key that signed the installed app.

Print your upload key fingerprint:

```
npm run android:fingerprint
```

After the first upload, copy every SHA-256 shown in Play Console under **Test and release > Setup > App integrity > App signing** (there can be up to three with quantum-ready hybrid signing), then write the file with all of them plus the upload key:

```
npm run android:assetlinks -- --play AA:BB:...:FF --play 11:22:...:33 --upload CC:DD:...:EE
npm run android:assetlinks -- --check
```

Then deploy the website and check it:

```
curl -i https://formpilot.metasysltd.com/.well-known/assetlinks.json
```

You want `HTTP/2 200`, `content-type: application/json`, no redirect, and your fingerprints in the body.

`npm run android:assetlinks -- --help` lists every option. Fingerprints already in the file are kept unless you add `--reset`.

## 6. Every new release

1. Raise `appVersionCode` by 1 in `twa-manifest.json` (2, 3, 4 ...) and set `appVersion` to the new version name (for example `1.0.1`). Play refuses a bundle whose version code it has seen before.
2. `npm run android:generate`
3. `npm run android:build-release` (with the password exported as in step 4)
4. Upload `app-release-bundle.aab` to a testing track first, then promote it.

Most changes to FormPilot are website changes and need **no** new Android build: the app always loads the live site. A new build is only needed when something in `twa-manifest.json` changes, or when Google raises the required target API level or Play Billing Library version.

## Deadlines to watch

- Play Billing Library 8 stops being accepted for new apps and updates on 31 Aug 2027 (extension to 1 Nov 2027). Before mid-2027, update Bubblewrap to a version whose billing helper uses Play Billing Library 9, change the version in `package.json` scripts and here, then rebuild.
- Google usually raises the required target API level each August. Bubblewrap releases follow; update and rebuild when it does.

## Switch the icon URLs after the move

`iconUrl` and `maskableIconUrl` point at the old GitHub Pages copy for now, because Bubblewrap must download them and they are live there today. Once https://formpilot.metasysltd.com is live on Vercel, change them to:

- `https://formpilot.metasysltd.com/icons/icon-512.png`
- `https://formpilot.metasysltd.com/icons/icon-512-maskable.png`

and run `npm run android:generate` again before the next build.

## What stays out of the repo

`android/.gitignore` keeps out the generated project (`app/`, `gradle/`, the Gradle files, `gradlew`, `store_icon.png`, `manifest-checksum.txt`), build output (`build/`, `.gradle/`, `local.properties`, `*.apk`, `*.aab`, `*.idsig`) and any key file (`*.jks`, `*.keystore`, `*.p12`). The keystore itself lives only in `~/.formpilot-keys/`. `.vercelignore` keeps the whole `android/` folder off the website.
