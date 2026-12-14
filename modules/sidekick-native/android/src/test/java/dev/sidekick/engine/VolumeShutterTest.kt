package dev.sidekick.engine

import android.view.KeyEvent
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class VolumeShutterTest {
  @After
  fun off() {
    VolumeShutter.enable(false)
    VolumeShutter.listener = null
  }

  @Test
  fun volumeKeysBehaveNormallyWhileTheCameraIsNotOpen() {
    var shots = 0
    VolumeShutter.listener = { _, _ -> shots++ }
    assertFalse(VolumeShutter.onKey(KeyEvent.KEYCODE_VOLUME_UP, KeyEvent.ACTION_DOWN, 0))
    assertFalse(VolumeShutter.onKey(KeyEvent.KEYCODE_VOLUME_DOWN, KeyEvent.ACTION_UP, 0))
    assertEquals(0, shots)
  }

  @Test
  fun bothVolumeKeysTakeAShotOncePerPressWhileTheCameraIsOpen() {
    val names = mutableListOf<String>()
    VolumeShutter.listener = { name, _ -> names.add(name) }
    VolumeShutter.enable(true)
    for (key in listOf(KeyEvent.KEYCODE_VOLUME_UP, KeyEvent.KEYCODE_VOLUME_DOWN)) {
      assertTrue(VolumeShutter.onKey(key, KeyEvent.ACTION_DOWN, 0))
      // Held: the key repeats and is still taken, but is not another shot.
      assertTrue(VolumeShutter.onKey(key, KeyEvent.ACTION_DOWN, 1))
      assertTrue(VolumeShutter.onKey(key, KeyEvent.ACTION_UP, 0))
    }
    assertEquals(listOf("onVolumeShutter", "onVolumeShutter"), names)
  }

  @Test
  fun otherKeysAreNeverTaken() {
    VolumeShutter.enable(true)
    assertFalse(VolumeShutter.onKey(KeyEvent.KEYCODE_BACK, KeyEvent.ACTION_DOWN, 0))
    assertFalse(VolumeShutter.onKey(KeyEvent.KEYCODE_VOLUME_MUTE, KeyEvent.ACTION_DOWN, 0))
  }

  @Test
  fun turningItOffGivesTheVolumeKeysBack() {
    VolumeShutter.enable(true)
    VolumeShutter.enable(false)
    assertFalse(VolumeShutter.onKey(KeyEvent.KEYCODE_VOLUME_UP, KeyEvent.ACTION_DOWN, 0))
  }

  @Test
  fun aModalWindowPassesOnOnlyTheKeysTheCameraDoesNotTake() {
    var shots = 0
    var passed = 0
    VolumeShutter.listener = { _, _ -> shots++ }
    val window = { passed++; true }
    // Camera closed: the Modal window handles every key itself (the volume changes).
    VolumeShutter.takeOrPass(KeyEvent.KEYCODE_VOLUME_UP, KeyEvent.ACTION_DOWN, 0, window)
    assertEquals(1, passed)
    // Camera open: a volume key is a shot and never reaches the window; other keys still do.
    VolumeShutter.enable(true)
    assertTrue(VolumeShutter.takeOrPass(KeyEvent.KEYCODE_VOLUME_DOWN, KeyEvent.ACTION_DOWN, 0, window))
    assertTrue(VolumeShutter.takeOrPass(KeyEvent.KEYCODE_VOLUME_DOWN, KeyEvent.ACTION_UP, 0, window))
    VolumeShutter.takeOrPass(KeyEvent.KEYCODE_BACK, KeyEvent.ACTION_UP, 0, window)
    assertEquals(1, shots)
    assertEquals(2, passed)
  }
}
