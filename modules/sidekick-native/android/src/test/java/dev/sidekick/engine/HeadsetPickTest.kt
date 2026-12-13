package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HeadsetPickTest {
  @Test fun nothingConnectedUsesThePhone() {
    assertNull(HeadsetPick.pick(emptyList()))
    assertNull(HeadsetPick.pick(listOf(2 /* built-in speaker */, 1 /* earpiece */)))
  }

  @Test fun leAudioBeatsTheCallLinkBeatsWired() {
    assertEquals(HeadsetPick.BLE_HEADSET, HeadsetPick.pick(listOf(HeadsetPick.BLUETOOTH_SCO, HeadsetPick.BLE_HEADSET, HeadsetPick.WIRED_HEADSET)))
    assertEquals(HeadsetPick.BLUETOOTH_SCO, HeadsetPick.pick(listOf(HeadsetPick.WIRED_HEADSET, HeadsetPick.BLUETOOTH_SCO)))
    assertEquals(HeadsetPick.USB_HEADSET, HeadsetPick.pick(listOf(HeadsetPick.WIRED_HEADSET, HeadsetPick.USB_HEADSET)))
  }

  @Test fun onlyBluetoothTypesNeedALink() {
    assertTrue(HeadsetPick.isBluetooth(HeadsetPick.BLE_HEADSET))
    assertTrue(HeadsetPick.isBluetooth(HeadsetPick.BLUETOOTH_SCO))
    assertFalse(HeadsetPick.isBluetooth(HeadsetPick.WIRED_HEADSET))
  }
}
