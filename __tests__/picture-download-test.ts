import { Platform } from 'react-native';
import SidekickNative from '../modules/sidekick-native';
import { downloadPictureModel, makePicture, PICTURE_PENDING } from '@/engine/picture';
import { PICTURE_GET } from '@/engine/picture-logic';
import { pendingRequests } from '@/engine/pending-request';
import { pictureFeature } from '@/engine/media-features';

let mockHave = false;
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  answerStopped: () => false,
  unloadLlm: jest.fn(),
}));
jest.mock('@/engine/downloads', () => ({
  downloadFile: jest.fn(async () => {
    mockHave = true;
  }),
  isDownloaded: () => mockHave,
  modelPath: (f: { name?: string }) => `/m/${f.name ?? 'x'}`,
  wifiOnlyDownloads: () => true,
}));

describe('a picture asked for before the model is on the phone', () => {
  const native = SidekickNative as unknown as Record<string, unknown>;
  const os = Platform.OS;
  beforeEach(() => {
    Platform.OS = 'android';
    native.pictureMake = jest.fn();
    native.pictureSupported = () => true;
    native.getDeviceInfo = () => ({ totalRamMb: 7600 });
    mockHave = false;
    pendingRequests.clear();
  });
  afterEach(() => {
    Platform.OS = os;
  });

  test('offers the download, says what it costs, and keeps the request', async () => {
    expect(pictureFeature()).toMatchObject({ state: 'needs-download', sizeMb: 693 });
    const r = await makePicture('draw a fox', 'a fox', () => {});
    expect(r.text).toBe(PICTURE_GET);
    expect(r.needsDownload).toBe(true);
    expect(r.path).toBeNull();
    expect(pendingRequests.waiting()).toMatchObject({
      question: 'draw a fox',
      setting: PICTURE_PENDING,
    });
  });

  test('once downloaded, the waiting request is asked again by itself', async () => {
    const asked: string[] = [];
    const off = pendingRequests.onRun((q) => asked.push(q));
    await makePicture('draw a fox', 'a fox', () => {});
    await downloadPictureModel();
    off();
    expect(asked).toEqual(['draw a fox']);
    expect(pictureFeature().state).toBe('ready');
  });
});
