// app.json plus the build number of a store release. release.yml works out one number for both
// stores (scripts/next-build-number.mjs) and builds with SIDEKICK_BUILD_NUMBER set, so the Android
// versionCode and the iOS build number (CFBundleVersion) are the same. eas.json's
// appVersionSource is "local", so EAS builds take them from here. Without the variable (dev
// builds, the emulator and simulator checks) app.json is used as it is. SIDEKICK_APP_VERSION, set
// the same way, replaces expo.version (scripts/app-version-check.mjs: higher than every approved
// App Store version); the fingerprint skips versions, so EAS updates still match the build.
const SMS_PERMISSIONS = [
  'android.permission.READ_SMS',
  'android.permission.SEND_SMS',
  'android.permission.READ_CALL_LOG',
];

// SIDEKICK_FORMS=1 (release.yml input `forms`, internal track only; docs/RELEASE.md "Play form
// builds"): a build that declares everything Play has a declaration form for, so Play Console shows
// the forms (docs/OWNER-PLAY-FORMS.md). Drops exactly these from app.json blockedPermissions. The
// Health Connect reads are listed too: today they are declared and not blocked, so this only keeps
// them from being blocked again. Everything else stays blocked.
const FORMS_PERMISSIONS = [
  'android.permission.READ_SMS',
  'android.permission.SEND_SMS',
  'android.permission.READ_CALL_LOG',
  'android.permission.READ_PHONE_STATE',
  'android.permission.ANSWER_PHONE_CALLS',
  'android.permission.health.READ_STEPS',
  'android.permission.health.READ_DISTANCE',
  'android.permission.health.READ_SLEEP',
  'android.permission.health.READ_HEART_RATE',
  'android.permission.health.READ_EXERCISE',
];

/** The config with [unblock] taken out of android.blockedPermissions. */
function withoutBlocked(base, unblock) {
  return {
    ...base,
    android: {
      ...base.android,
      blockedPermissions: (base.android?.blockedPermissions ?? []).filter(
        (p) => !unblock.includes(p),
      ),
    },
  };
}

const appConfig = ({ config: base }) => {
  // The emulator check of texts (h2h R10) declares the SMS permissions a store release blocks until
  // Play approves them. Only android-emu.yml sets this; a store build never does.
  let config = base;
  if (process.env.SIDEKICK_EMU_TELEPHONY === '1') config = withoutBlocked(config, SMS_PERMISSIONS);
  if (process.env.SIDEKICK_FORMS === '1') config = withoutBlocked(config, FORMS_PERMISSIONS);
  const version = process.env.SIDEKICK_APP_VERSION;
  if (version) {
    if (!/^\d+(\.\d+){0,2}$/.test(version))
      throw new Error(`SIDEKICK_APP_VERSION must be a version like 1.2.3, not "${version}"`);
    config = { ...config, version };
  }
  const n = process.env.SIDEKICK_BUILD_NUMBER;
  if (!n) return config;
  if (!/^[1-9]\d{0,8}$/.test(n))
    throw new Error(`SIDEKICK_BUILD_NUMBER must be a whole number, not "${n}"`);
  return {
    ...config,
    android: { ...config.android, versionCode: Number(n) },
    ios: { ...config.ios, buildNumber: n },
  };
};

module.exports = appConfig;
module.exports.FORMS_PERMISSIONS = FORMS_PERMISSIONS;
