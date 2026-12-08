// app.json plus the build number of a store release. release.yml works out one number for both
// stores (scripts/next-build-number.mjs) and builds with SIDEKICK_BUILD_NUMBER set, so the Android
// versionCode and the iOS build number (CFBundleVersion) are the same. eas.json's
// appVersionSource is "local", so EAS builds take them from here. Without the variable (dev
// builds, the emulator and simulator checks) app.json is used as it is.
const SMS_PERMISSIONS = [
  'android.permission.READ_SMS',
  'android.permission.SEND_SMS',
  'android.permission.READ_CALL_LOG',
];

module.exports = ({ config: base }) => {
  // The emulator check of texts (h2h R10) declares the SMS permissions a store release blocks until
  // Play approves them. Only android-emu.yml sets this; a store build never does.
  const config =
    process.env.SIDEKICK_EMU_TELEPHONY === '1'
      ? {
          ...base,
          android: {
            ...base.android,
            blockedPermissions: (base.android?.blockedPermissions ?? []).filter(
              (p) => !SMS_PERMISSIONS.includes(p),
            ),
          },
        }
      : base;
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
