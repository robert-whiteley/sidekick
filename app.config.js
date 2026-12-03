// app.json plus the build number of a store release. release.yml works out one number for both
// stores (scripts/next-build-number.mjs) and builds with SIDEKICK_BUILD_NUMBER set, so the Android
// versionCode and the iOS build number (CFBundleVersion) are the same. eas.json's
// appVersionSource is "local", so EAS builds take them from here. Without the variable (dev
// builds, the emulator and simulator checks) app.json is used as it is.
module.exports = ({ config }) => {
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
