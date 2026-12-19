# FieldOps – Field Operations Management Platform

Three client apps that share one TypeScript core and one mock REST API, in an npm workspaces monorepo.

| Folder | What it is | Stack |
| --- | --- | --- |
| `backend/mock-api` | REST API with JSON file storage | Node, Express 5 |
| `apps/mobile-ionic` | Hybrid mobile app (browser and Android APK) | Ionic React, Capacitor, Vite, Leaflet |
| `apps/desktop-electron` | Windows desktop app | Electron, React, electron-vite |
| `apps/mobile-rn` | Native mobile app | React Native, Expo |
| `packages/shared-types` | Types shared by the API and all apps | TypeScript |
| `packages/business-logic` | Status rules, filters, dashboard stats, distance | TypeScript |
| `packages/api-client` | HTTP client and error handling | axios |
| `packages/offline-sync` | Saved tasks, queue of unsent changes, sync | TypeScript |

## Set up on a new machine

Commands are for Windows PowerShell. If PowerShell blocks `npm`, use `npm.cmd` and `npx.cmd`.

1. Install [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org) 22.13 or later. For the Android apps, also install [Android Studio](https://developer.android.com/studio) and create an emulator in its Device Manager.

2. Clone the repo:

    ```powershell
    git clone https://github.com/santosh-koganole/fieldops-platform.git
    cd fieldops-platform
    ```

3. Install the dependencies. Run this in the repo root only, not inside each app:

    ```powershell
    npm install
    ```

4. For the Ionic Android app, create its environment file, which git ignores. `10.0.2.2` is how the emulator reaches your PC:

    ```powershell
    Set-Content apps\mobile-ionic\.env.android "VITE_API_URL=http://10.0.2.2:4000/api/v1"
    ```

5. Check the setup:

    ```powershell
    npm run typecheck
    ```

No other environment files are needed for local development. The `.env.example` files show what you can change.

**To get later updates:** run `git pull`, then `npm install` in case the dependencies changed.

## Quick start

Run every command from the repo root unless a step says otherwise.

```powershell
npm run dev:api      # terminal 1, keep it running
```

Then start any client in its own terminal:

| App | Command | Where it opens |
| --- | --- | --- |
| Ionic (browser) | `npm run dev:ionic` | http://localhost:8100 |
| Ionic (Android emulator) | `npm run android:run -w @fieldops/mobile-ionic` | FieldOps app on the emulator |
| Electron | `npm run dev:desktop` | Desktop window |
| React Native | `npm run dev:rn`, then press `a` | Expo Go on the emulator |

**Demo logins** (password `password123`):

| Role | Email |
| --- | --- |
| Manager | `santosh@fieldops.dev` |
| Technician | `ravi@fieldops.dev` |
| Technician | `ashok@fieldops.dev` |

## Before running on Android

Start the emulator first. The Ionic Android scripts find Android Studio's Java and the SDK themselves, so `JAVA_HOME` isn't needed for them.

Some steps below use `adb`. If it isn't on your PATH, run this once per terminal:

```powershell
$env:Path += ";$env:LOCALAPPDATA\Android\Sdk\platform-tools"
```

## 1. API service

Every client needs the API, so start it first.

```powershell
npm run dev:api
```

Check it at http://localhost:4000/api/v1/health. It restarts by itself when you save a file.

**Reset to the original seed data.** This deletes all task changes and uploaded photos. Stop the API first (`Ctrl+C`), because it keeps its data in memory:

```powershell
npm run reset-data -w @fieldops/mock-api
npm run dev:api
```

## 2. Ionic app

### In the browser

```powershell
npm run dev:ionic
```

Open http://localhost:8100. Changes appear when you save.

### On the Android emulator

This needs the `.env.android` file from step 4 of the setup. The first build takes several minutes, because Gradle downloads what it needs, including Java 21.

Build, install and launch in one step:

```powershell
npm run android:run -w @fieldops/mobile-ionic
```

This targets `emulator-5554`, the first running emulator. If yours has a different ID, list the targets and change it in `apps/mobile-ionic/package.json`:

```powershell
cd apps\mobile-ionic
npx cap run android --list
```

The APK holds a copy of the web build, so run `android:run` again after each change.

| Other command | Does |
| --- | --- |
| `npm run android:apk -w @fieldops/mobile-ionic` | Builds the APK only |
| `npm run android:install -w @fieldops/mobile-ionic` | Installs the built APK and launches it |
| `npm run android:open -w @fieldops/mobile-ionic` | Opens the project in Android Studio |

The APK is written to `apps/mobile-ionic/android/app/build/outputs/apk/debug/app-debug.apk`.

## 3. Electron desktop app

```powershell
npm run dev:desktop
```

The UI updates when you save. Restart the command after changing `src/main` or `src/preload`.

Build a Windows installer into `apps/desktop-electron/release`:

```powershell
npm run dist:win -w @fieldops/desktop-electron
```

## 4. React Native app

```powershell
npm run dev:rn
```

Press `a` to open it on the emulator. Expo installs Expo Go the first time. Press `r` to reload and `Ctrl+C` to stop.

On Android 17, Expo Go also needs permission to reach the API on your PC. Run this once per emulator, after Expo Go is installed:

```powershell
adb shell pm grant host.exp.exponent android.permission.ACCESS_LOCAL_NETWORK
```

**On a real phone:**

1. Connect the phone and the PC to the same Wi-Fi or hotspot.
2. Run `npm run dev:api` and `npm run dev:rn`.
3. Scan the QR code with the Camera app (iPhone) or Expo Go (Android). Expo Go must support SDK 58.
4. Allow Local Network, Camera and Location when asked.

The app finds the PC's IP address by itself. If you change networks, restart `npm run dev:rn` and scan the new QR code. To use another server, set `EXPO_PUBLIC_API_URL` before starting.

Port 8081 serves the app's code to Expo Go. It isn't a website, so a browser only shows JSON there.

## Working offline

The Ionic and React Native apps keep working without a network:

- Tasks that were loaded before can still be opened.
- Photos and status changes are saved on the phone first and marked "Waiting to sync". They are sent when the network returns, when the app is reopened, or with **Sync now**.
- GPS needs no network, so photos still get a position. The first fix can take a minute or more. If only an older position is available, its age is shown.
- If the server refuses a change, it stays on the phone with **Retry** and **Discard**.

To try it:

1. Sign in as a technician and open a task while online.
2. Turn on airplane mode, with Wi-Fi off too.
3. Take a photo. It shows "Waiting to sync".
4. Turn the network back on. The photo is uploaded once, with its original time and position.

In Expo Go, don't close the app while offline: it loads its code from the PC. An installed APK doesn't have this limit.

Syncing runs only while the app is open. Map tiles, and the address, map and weather printed on photos, need a network.

## Useful commands

```powershell
npm run typecheck                        # type-check every workspace
npm test -w @fieldops/offline-sync       # offline sync tests
adb emu geo fix 77.6245 12.9352          # set the emulator's GPS to Koramangala (longitude first)
```

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "Cannot reach the server" or a timeout | Check that the API is running. On the emulator, also check the two rows below. |
| Ionic Android app can't reach the API | Check `.env.android` exists, then run `android:run` again. It also grants the local network permission. |
| React Native app can't reach the API | Run the `adb shell pm grant` command in section 4. |
| Real phone can't connect | Open `http://<your-PC-IP>:4000/api/v1/health` in the phone's browser. If it doesn't load, check both are on the same network and Windows Firewall allows Node. If it loads, check Expo Go's Local Network permission and scan the current QR code. |
| `JAVA_HOME is not set` | You ran `npx cap run` directly. Use `npm run android:run -w @fieldops/mobile-ionic`. |
| `android platform has not been added yet` | You ran `npx cap` from the wrong folder. Run it from `apps/mobile-ionic`. Don't add the platform again. |
| `Cannot find module '@fieldops/...'` | Run `npm install` from the repo root. |
| Port 4000 already in use | The API is probably running in another terminal. Stop that one first. |
| Electron says its binary is missing | Run `node node_modules\electron\install.js`. |
