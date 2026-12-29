// Sends the iPhone app to App Store review: sets the App Review notes (docs/store/app-review-notes.txt,
// with the screen-recording link filled in), attaches the newest processed build to the version being
// prepared (or the rejected one), and submits it (a resubmission after a rejection too).
//
//   ASC_ENV_FILE=~/pocket_animals/frontend/fastlane/.env node scripts/asc-submit.mjs --video <link>
//       notes with the link, newest build, submit (or resubmit)
//   ... --notes-only [--video <link>]   only set the notes
//   ... --attach-only [--video <link>]  set the notes and attach the newest build; no submit
//   ... --build <number>                that build instead of the newest (e.g. the one recorded on)
//   ... --wait                          wait (up to an hour) until that build has processed
//   ... --if-ready                      only when no version is in review and a processed build is
//                                       newer than the live version's (scheduled: app-store-submit.yml)
//   ... --replace                       this version, or an older one, still waiting for review (not yet
//                                       in review) with an older build: withdraw it and send this
//                                       build instead (an older version becomes this one)
//
// Without --video the recording link already in the App Review notes is kept. With no version
// being prepared, the next one (the build's version: release.yml may build a higher one than
// app.json's, scripts/app-version-check.mjs) is created, released automatically once approved,
// with What's New from src/content/changelog.ts (that version's entry, else the newest). While
// another version is in review it stops without changing anything (Apple reviews one version at a
// time).
//
// Key: ASC_ENV_FILE (a fastlane .env), or ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_P8 / ASC_KEY_PATH in CI.
// Never printed. Version texts: store.config.json (eas metadata:push).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { api, APP } from './asc-api.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2);
const opt = (n) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};
const video = opt('--video');
const notesOnly = args.includes('--notes-only');
const attachOnly = args.includes('--attach-only');
const buildNumber = opt('--build');
const wait = args.includes('--wait');
const ifReady = args.includes('--if-ready');
const replace = args.includes('--replace');
if (video !== undefined && !/^https:\/\/\S+$/.test(video)) {
  console.error('--video needs an https link');
  process.exit(2);
}
let appVersion = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')).expo.version;
// Apple's version string drops a trailing .0 ("1.0" for 1.0.0); 1.0.1 stays.
const short = (v) => v.replace(/^(\d+\.\d+)\.0$/, '$1');

// With --wait and --build, Apple's processing result comes first, whatever is in review: a build
// Apple turns down (e.g. a missing Info.plist purpose string, ITMS-90683, 30 Nov) fails the
// release here instead of only reaching the owner by email.
/** Apple's error text for a refused upload of this build number ('' when none or unreadable). */
async function uploadErrors(build) {
  try {
    const r = await api('GET', `/v1/apps/${APP}/buildUploads?limit=10`);
    const u = (r.data ?? []).find((x) => x.attributes?.cfBundleVersion === String(build));
    if (u?.attributes?.state?.state !== 'FAILED') return '';
    return (
      (u.attributes.state.errors ?? []).map((e) => `${e.code} ${e.description}`).join(' | ') ||
      'FAILED'
    );
  } catch {
    return '';
  }
}

if (wait && buildNumber) {
  let state;
  let refused = '';
  for (let i = 0; i < 60; i++) {
    const r = await api(
      'GET',
      `/v1/builds?filter[app]=${APP}&filter[preReleaseVersion.platform]=IOS&filter[version]=${encodeURIComponent(buildNumber)}&sort=-uploadedDate&limit=1`,
    );
    state = r.data[0]?.attributes.processingState;
    if (state && state !== 'PROCESSING') break;
    // An upload Apple refuses never becomes a build: its build upload says why (stop waiting).
    refused = await uploadErrors(buildNumber);
    if (refused) break;
    await new Promise((res) => setTimeout(res, 60000));
  }
  if (state !== 'VALID') {
    console.error(
      `build ${buildNumber} is ${state ?? 'not found'} at Apple: Apple turned it down ` +
        (refused
          ? `: ${refused}`
          : '(its email names the reason, often a missing Info.plist purpose string)'),
    );
    process.exit(1);
  }
  console.log(`build ${buildNumber}: processed by Apple (VALID)`);
}

// The version is the build's own (the given build, else the newest processed one, as attached
// below): release.yml builds the next patch when app.json's version is already approved.
// app.json's when it can't be read.
{
  const r = await api(
    'GET',
    `/v1/builds?filter[app]=${APP}&filter[preReleaseVersion.platform]=IOS${buildNumber ? `&filter[version]=${encodeURIComponent(buildNumber)}` : '&filter[processingState]=VALID&filter[expired]=false'}&sort=-uploadedDate&limit=1&include=preReleaseVersion`,
  ).catch(() => null);
  const pre = r?.included?.find((x) => x.type === 'preReleaseVersions')?.attributes?.version;
  if (pre) appVersion = pre;
}

/** Whether version a is higher than version b ("1.2" and "1.2.0" are the same). */
const newer = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};

/** What's New for this version, from the changelog (a version the plan picked may have no entry of
 *  its own: the newest one then). */
async function setWhatsNew(versionId) {
  const { CHANGELOG } = await import(path.join(ROOT, 'src/content/changelog.ts'));
  const entry = CHANGELOG.find((e) => short(e.version) === short(appVersion)) ?? CHANGELOG[0];
  if (!entry) return;
  const locs = (await api('GET', `/v1/appStoreVersions/${versionId}/appStoreVersionLocalizations`))
    .data;
  for (const l of locs)
    await api('PATCH', `/v1/appStoreVersionLocalizations/${l.id}`, {
      data: {
        type: 'appStoreVersionLocalizations',
        id: l.id,
        attributes: { whatsNew: entry.items.join('\n') },
      },
    });
}

// Apple reviews one version at a time: while one waits or is in review, nothing changes.
const REVIEWING = ['WAITING_FOR_REVIEW', 'IN_REVIEW', 'PENDING_APPLE_RELEASE'];
const all = (await api('GET', `/v1/apps/${APP}/appStoreVersions?filter[platform]=IOS&limit=20`))
  .data;
let inReview = all.find((x) => REVIEWING.includes(x.attributes.appStoreState));
// --replace: the same version waiting with an older build (1 Dec: build 16, with fixes found on the
// phone after it, waited while build 17 was ready) is withdrawn, then sent again with this build.
// So is an older version still waiting: Apple reviews one at a time, so it would hold this one back.
if (
  replace &&
  buildNumber &&
  inReview?.attributes.appStoreState === 'WAITING_FOR_REVIEW' &&
  !newer(inReview.attributes.versionString, short(appVersion))
) {
  const waiting = (await api('GET', `/v1/appStoreVersions/${inReview.id}/build`).catch(() => null))
    ?.data?.attributes?.version;
  if (waiting && Number(waiting) < Number(buildNumber)) {
    const rs = (
      await api('GET', `/v1/reviewSubmissions?filter[app]=${APP}&filter[platform]=IOS`)
    ).data.find((x) => x.attributes.state === 'WAITING_FOR_REVIEW');
    if (!rs) throw new Error('no waiting review submission to withdraw');
    await api('PATCH', `/v1/reviewSubmissions/${rs.id}`, {
      data: { type: 'reviewSubmissions', id: rs.id, attributes: { canceled: true } },
    });
    console.log(`withdrew ${inReview.attributes.versionString} (build ${waiting}) from review`);
    // Apple takes a moment to make the version editable again.
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 10000));
      const st = (await api('GET', `/v1/appStoreVersions/${inReview.id}`)).data.attributes
        .appStoreState;
      if (!REVIEWING.includes(st)) break;
    }
    inReview = undefined;
  }
}
if (inReview) {
  console.log(
    `version ${inReview.attributes.versionString} is ${inReview.attributes.appStoreState}: ` +
      `${appVersion} waits until it is approved`,
  );
  process.exit(0);
}

// The recording link: given, or the one already in the newest version's review notes.
let link = video;
if (!link) {
  for (const x of all) {
    const d = (
      await api('GET', `/v1/appStoreVersions/${x.id}/appStoreReviewDetail`).catch(() => null)
    )?.data;
    link = /https:\/\/\S+/.exec(d?.attributes?.notes ?? '')?.[0];
    if (link) break;
  }
}
if (!notesOnly && !attachOnly && !link) {
  console.error(
    'Submitting needs the screen-recording link: --video <https link> (Apple asked for it)',
  );
  process.exit(2);
}

// Notes: Apple's limit for App Review notes is 4,000 characters.
const PLACEHOLDER = '{{RECORDING_LINK}}';
const notes = fs
  .readFileSync(path.join(ROOT, 'docs/store/app-review-notes.txt'), 'utf8')
  .trim()
  .replace(PLACEHOLDER, link ?? '[link to be added before resubmitting]');
if (notes.length > 4000) throw new Error(`review notes are ${notes.length} characters (max 4000)`);

// The version: being prepared, or rejected and waiting for a resubmission.
const EDITABLE = [
  'PREPARE_FOR_SUBMISSION',
  'REJECTED',
  'METADATA_REJECTED',
  'DEVELOPER_REJECTED',
  'INVALID_BINARY',
];
const editable = async () =>
  (
    await api(
      'GET',
      `/v1/apps/${APP}/appStoreVersions?filter[platform]=IOS&filter[appStoreState]=${EDITABLE.join(',')}&include=appStoreReviewDetail,build`,
    )
  ).data[0];

// The build: the one given (waited for with --wait), or the newest processed one.
const findBuild = async () =>
  (
    await api(
      'GET',
      `/v1/builds?filter[app]=${APP}&filter[processingState]=VALID&filter[expired]=false&filter[preReleaseVersion.platform]=IOS${buildNumber ? `&filter[version]=${encodeURIComponent(buildNumber)}` : ''}&sort=-uploadedDate&limit=1&include=preReleaseVersion`,
    )
  ).data[0];
let b = await findBuild();
for (let i = 0; wait && !b && i < 60; i++) {
  await new Promise((r) => setTimeout(r, 60000));
  b = await findBuild();
}
if (!b) throw new Error(`no processed build ${buildNumber ?? ''} in TestFlight`);

let v = await editable();
const live = all.find((x) => x.attributes.appStoreState === 'READY_FOR_SALE');
if (ifReady) {
  // Scheduled: only a build newer than what is live, not yet sent.
  const newest = Number(b.attributes.version);
  const liveBuild = live
    ? Number(
        (await api('GET', `/v1/appStoreVersions/${live.id}/build`).catch(() => null))?.data
          ?.attributes?.version ?? 0,
      )
    : 0;
  if (
    !(newest > liveBuild) ||
    (!v && all.some((x) => x.attributes.versionString === short(appVersion)))
  )
    process.exit(0);
}
if (!v) {
  // The next version, released automatically once approved, with What's New from the changelog.
  const created = (
    await api('POST', '/v1/appStoreVersions', {
      data: {
        type: 'appStoreVersions',
        attributes: {
          platform: 'IOS',
          versionString: short(appVersion),
          releaseType: 'AFTER_APPROVAL',
        },
        relationships: { app: { data: { type: 'apps', id: APP } } },
      },
    })
  ).data;
  console.log('created version', created.attributes.versionString);
  await setWhatsNew(created.id);
  v = await editable();
}
if (!v) throw new Error('no iOS version is being prepared or waiting after a rejection');
// A withdrawn older version is still the one being prepared: it takes this version's number and text
// (Apple refuses a build whose version differs, and allows one version in preparation).
if (replace && newer(short(appVersion), v.attributes.versionString)) {
  const was = v.attributes.versionString;
  await api('PATCH', `/v1/appStoreVersions/${v.id}`, {
    data: {
      type: 'appStoreVersions',
      id: v.id,
      attributes: { versionString: short(appVersion), releaseType: 'AFTER_APPROVAL' },
    },
  });
  await setWhatsNew(v.id);
  v = await editable();
  console.log(`version ${was} is now ${v.attributes.versionString}`);
}
console.log('version', v.attributes.versionString, v.attributes.appStoreState);

const rd = v.relationships.appStoreReviewDetail?.data;
if (rd)
  await api('PATCH', `/v1/appStoreReviewDetails/${rd.id}`, {
    data: { type: 'appStoreReviewDetails', id: rd.id, attributes: { notes } },
  });
else
  await api('POST', '/v1/appStoreReviewDetails', {
    data: {
      type: 'appStoreReviewDetails',
      attributes: { notes, demoAccountRequired: false },
      relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: v.id } } },
    },
  });
console.log(
  `review notes set (${notes.length} characters${link ? ', with the recording link' : ', link still to add'})`,
);
if (notesOnly) process.exit(0);

await api('PATCH', `/v1/apps/${APP}`, {
  data: {
    type: 'apps',
    id: APP,
    attributes: { contentRightsDeclaration: 'DOES_NOT_USE_THIRD_PARTY_CONTENT' },
  },
});

// Attach the build found above.
if (b.attributes.usesNonExemptEncryption === null)
  console.log('note: build', b.attributes.version, 'has no export-compliance answer yet');
if (v.relationships.build?.data?.id !== b.id)
  await api('PATCH', `/v1/appStoreVersions/${v.id}/relationships/build`, {
    data: { type: 'builds', id: b.id },
  });
console.log('build', b.attributes.version, 'attached');
if (attachOnly) process.exit(0);

// Submit. After a rejection the old submission (UNRESOLVED_ISSUES) is sent again; otherwise a
// draft submission gets the version and is sent.
const subs = (
  await api('GET', `/v1/reviewSubmissions?filter[app]=${APP}&filter[platform]=IOS&include=items`)
).data;
const submit = async (rs) =>
  (
    await api('PATCH', `/v1/reviewSubmissions/${rs.id}`, {
      data: { type: 'reviewSubmissions', id: rs.id, attributes: { submitted: true } },
    })
  ).data.attributes.state;

let state;
const unresolved = subs.find((s) => s.attributes.state === 'UNRESOLVED_ISSUES');
if (unresolved) {
  try {
    state = await submit(unresolved);
    console.log('resubmitted the rejected submission');
  } catch (e) {
    console.log(
      'resubmitting the old submission failed, using a new one:',
      e.message.slice(0, 300),
    );
  }
}
if (!state) {
  let rs = subs.find((s) => s.attributes.state === 'READY_FOR_REVIEW');
  if (!rs)
    rs = (
      await api('POST', '/v1/reviewSubmissions', {
        data: {
          type: 'reviewSubmissions',
          attributes: { platform: 'IOS' },
          relationships: { app: { data: { type: 'apps', id: APP } } },
        },
      })
    ).data;
  if (!rs.relationships?.items?.data?.length)
    await api('POST', '/v1/reviewSubmissionItems', {
      data: {
        type: 'reviewSubmissionItems',
        relationships: {
          reviewSubmission: { data: { type: 'reviewSubmissions', id: rs.id } },
          appStoreVersion: { data: { type: 'appStoreVersions', id: v.id } },
        },
      },
    });
  state = await submit(rs);
}
console.log('submitted; state', state);

// The SessionStart store check reports the review result.
try {
  execFileSync(process.execPath, [
    path.join(ROOT, 'scripts/store-status.mjs'),
    '--watch',
    'ios-review',
  ]);
} catch {
  /* the check is a convenience */
}
