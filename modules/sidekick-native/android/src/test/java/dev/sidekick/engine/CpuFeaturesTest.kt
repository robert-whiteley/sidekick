package dev.sidekick.engine

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CpuFeaturesTest {
  // A Pixel 5 (Snapdragon 765G: Cortex-A76 + A55, arm64) as /proc/cpuinfo lists it.
  private val pixel5 =
    "Features\t: fp asimd evtstrm aes pmull sha1 sha2 crc32 atomics fphp asimdhp cpuid asimdrdm lrcpc dcpop asimddp"
  private val olderArm = "Features\t: fp asimd evtstrm aes pmull sha1 sha2 crc32 cpuid"
  private val x86 = "flags\t\t: fpu vme de pse sse sse2 avx2"

  @Test
  fun aPixel5CanMakePictures() {
    assertTrue(CpuFeatures.pictureCpuOk(listOf("arm64-v8a", "armeabi-v7a", "armeabi"), pixel5))
  }

  @Test
  fun anArmPhoneWithoutDotProductOrFp16Cannot() {
    assertFalse(CpuFeatures.pictureCpuOk(listOf("arm64-v8a"), olderArm))
  }

  @Test
  fun anX86EmulatorCannotBecauseOfItsCpu() {
    assertFalse(CpuFeatures.pictureCpuOk(listOf("x86_64", "x86"), x86))
  }

  @Test
  fun anArm64EmulatorWithTheFeaturesCan() {
    assertTrue(CpuFeatures.pictureCpuOk(listOf("arm64-v8a"), pixel5))
  }

  @Test
  fun a32BitOnlyPhoneCannot() {
    assertFalse(CpuFeatures.pictureCpuOk(listOf("armeabi-v7a"), pixel5))
  }
}
