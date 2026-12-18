// Builds the debug APK and installs it on a running emulator/device, without manual JAVA_HOME setup.
//   node scripts/android.mjs build    -> android/app/build/outputs/apk/debug/app-debug.apk
//   node scripts/android.mjs install  -> adb install + launch the app
//   node scripts/android.mjs run --target emulator-5554
//        -> same as "npx cap run android --target emulator-5554" (sync, build, install, launch)
//        List targets with: npx cap run android --list
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const APP_ID = 'com.fieldops.ionic';
const isWindows = process.platform === 'win32';
const appDir = path.resolve(import.meta.dirname, '..');
const androidDir = path.join(appDir, 'android');
const apkPath = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');

function findJavaHome() {
  if (process.env.JAVA_HOME) return process.env.JAVA_HOME;
  // Android Studio bundles a JDK ("jbr"); Gradle can use it.
  const candidates = isWindows
    ? ['C:\\Program Files\\Android\\Android Studio\\jbr']
    : ['/Applications/Android Studio.app/Contents/jbr/Contents/Home', '/opt/android-studio/jbr'];
  return candidates.find((dir) => existsSync(dir));
}

function findSdk() {
  return (
    process.env.ANDROID_HOME ??
    process.env.ANDROID_SDK_ROOT ??
    (isWindows
      ? path.join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk')
      : path.join(os.homedir(), process.platform === 'darwin' ? 'Library/Android/sdk' : 'Android/Sdk'))
  );
}

function run(command, args, options = {}) {
  console.log(`\n> ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

/** Gradle needs both the JDK and the Android SDK location. */
function gradleEnv() {
  if (!existsSync(androidDir)) {
    console.error('No android/ folder. Run "npx cap add android" in apps/mobile-ionic first.');
    process.exit(1);
  }
  const javaHome = findJavaHome();
  if (!javaHome) {
    console.error('JAVA_HOME is not set and Android Studio\'s bundled JDK was not found.');
    process.exit(1);
  }
  return { ...process.env, JAVA_HOME: javaHome, ANDROID_HOME: findSdk() };
}

const adb = path.join(findSdk(), 'platform-tools', isWindows ? 'adb.exe' : 'adb');

/**
 * Dev convenience: grant Android 17's local-network permission so the app can reach the PC's API.
 * (A real app would request it at runtime with an explanation; on older Android it doesn't exist.)
 */
function grantLocalNetwork(deviceArgs = []) {
  const grant = spawnSync(adb, [...deviceArgs, 'shell', 'pm', 'grant', APP_ID, 'android.permission.ACCESS_LOCAL_NETWORK'], {
    encoding: 'utf8',
  });
  if (grant.status !== 0) console.log('(ACCESS_LOCAL_NETWORK not granted: not needed on this Android version)');
}

const action = process.argv[2];

if (action === 'build') {
  const env = gradleEnv();
  // .bat files must be run through cmd.exe on Windows. Use the full path: cmd may be configured
  // not to search the current directory (NoDefaultCurrentDirectoryInExePath).
  if (isWindows) {
    const gradlew = path.join(androidDir, 'gradlew.bat');
    run('cmd.exe', ['/d', '/s', '/c', `""${gradlew}" assembleDebug"`], { cwd: androidDir, env, windowsVerbatimArguments: true });
  }
  else run('./gradlew', ['assembleDebug'], { cwd: androidDir, env });
  console.log(`\nAPK ready: ${apkPath}`);
} else if (action === 'install') {
  if (!existsSync(apkPath)) {
    console.error('APK not found. Run "npm run android:apk" first.');
    process.exit(1);
  }
  run(adb, ['install', '-r', apkPath]); // -r: reinstall, keep app data
  grantLocalNetwork();
  run(adb, ['shell', 'monkey', '-p', APP_ID, '-c', 'android.intent.category.LAUNCHER', '1']); // launch it
} else if (action === 'run') {
  const capArgs = process.argv.slice(3);
  const capCli = path.join(path.dirname(createRequire(import.meta.url).resolve('@capacitor/cli/package.json')), 'bin', 'capacitor');
  run(process.execPath, [capCli, 'run', 'android', ...capArgs], { cwd: appDir, env: gradleEnv() });
  const target = capArgs[capArgs.indexOf('--target') + 1];
  // Emulators/devices that are already running are listed by their adb serial.
  grantLocalNetwork(capArgs.includes('--target') && /^emulator-\d+$/.test(target) ? ['-s', target] : []);
} else {
  console.error('Usage: node scripts/android.mjs build|install|run [--target <id>]');
  process.exit(1);
}
