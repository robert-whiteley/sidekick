// Signing for an app extension the first time EAS sees it, without anyone at a keyboard.
//
// `eas build --non-interactive` signs each target with the distribution certificate EAS holds
// for that target's bundle identifier. A new extension (the widgets) has none yet, and there
// eas-cli stops with "Credentials are not set up. Run this command again in interactive mode."
// (release dry run, 5 Dec). Interactive mode would only offer to reuse the app's certificate.
// This does that: an extension with no certificate of its own gets its parent app's. eas-cli
// then makes the extension's provisioning profile with the App Store Connect key, as it does
// for the app, and stores both, so from the second build on nothing here is used.
//
// Loaded before eas-cli starts: node --require scripts/eas-extension-cert.cjs <eas> build ...
// If eas-cli has changed and the place to step in is gone, it says so and the build goes on.
const fs = require('fs');
const path = require('path');

/** Gives [Action] (eas-cli's SetUpDistributionCertificate) the parent app's certificate to fall back on. */
function patch(Action, log = console.log) {
  const original = Action?.prototype?.runNonInteractiveAsync;
  if (typeof original !== 'function') return false;
  Action.prototype.runNonInteractiveAsync = async function (ctx, current) {
    const parent = this.app?.parentBundleIdentifier;
    if (current || !parent) return await original.call(this, ctx, current);
    const { parentBundleIdentifier: _parent, ...app } = this.app;
    const cert = await ctx.ios.getDistributionCertificateForAppAsync(
      ctx.graphqlClient,
      { ...app, bundleIdentifier: parent },
      this.distributionType,
    );
    if (cert)
      log(`[signing] ${this.app.bundleIdentifier}: signed with the certificate of ${parent}`);
    return await original.call(this, ctx, cert);
  };
  return true;
}

/** eas-cli's folder, from the `eas` program being run (bin/run inside the package). */
function easRoot(program) {
  try {
    return path.dirname(path.dirname(fs.realpathSync(program)));
  } catch {
    return null;
  }
}

function install(program = process.argv[1], log = console.log) {
  const root = program ? easRoot(program) : null;
  const file = root
    ? path.join(root, 'build', 'credentials', 'ios', 'actions', 'SetUpDistributionCertificate.js')
    : null;
  let done = false;
  try {
    done = !!file && fs.existsSync(file) && patch(require(file).SetUpDistributionCertificate, log);
  } catch {
    done = false;
  }
  if (!done)
    log('[signing] eas-cli has changed: a new extension would need its certificate set by hand');
  return done;
}

module.exports = { patch, install };
if (require.main !== module && process.env.JEST_WORKER_ID === undefined) install();
