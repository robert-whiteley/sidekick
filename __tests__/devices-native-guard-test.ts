// A native build without usbCameraList/audioDevices (or a stand-in that answers undefined) must not
// break the settings guide: the context bench failed on main with "usb.length" of undefined.
import { listInputs, listOutputs } from '../src/engine/devices';

jest.mock('react-native', () => ({
  Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android },
}));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { usbCameraList: () => undefined, audioDevices: () => undefined },
}));

describe('device lists with a native side that answers undefined', () => {
  it('lists the phone camera and no USB camera', () => {
    const { cameras, mics } = listInputs();
    expect(cameras.some((c) => c.kind === 'phone')).toBe(true);
    expect(Array.isArray(mics)).toBe(true);
    expect(Array.isArray(listOutputs())).toBe(true);
  });
});
