package dev.sidekick.engine.integrations

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NotificationFilterTest {
  private val own = "app.ondevice.sidekick"

  private fun ok(
    pkg: String = "com.whatsapp",
    blocked: Set<String> = emptySet(),
    visibility: Int = 0,
    ongoing: Boolean = false,
    summary: Boolean = false,
    ownDownload: Boolean = false,
  ) = NotificationFilter.readable(pkg, own, blocked, visibility, ongoing, summary, ownDownload)

  @Test
  fun anOrdinaryNotificationIsReadable() = assertTrue(ok())

  @Test
  fun anAppOnTheListIsNeverRead() {
    assertFalse(ok(blocked = setOf("com.whatsapp")))
    assertTrue(ok(pkg = "org.telegram.messenger", blocked = setOf("com.whatsapp")))
  }

  @Test
  fun secretOngoingSummaryAndOwnAreNeverRead() {
    assertFalse(ok(visibility = NotificationFilter.VISIBILITY_SECRET))
    assertFalse(ok(ongoing = true))
    assertFalse(ok(summary = true))
    assertFalse(ok(pkg = own))
  }

  @Test
  fun privateAndPublicVisibilityAreReadable() {
    assertTrue(ok(visibility = 0)) // VISIBILITY_PRIVATE
    assertTrue(ok(visibility = 1)) // VISIBILITY_PUBLIC
  }

  @Test
  fun theDefaultListHoldsAuthenticatorsAndPasswordManagers() {
    assertTrue("com.google.android.apps.authenticator2" in NotificationFilter.DEFAULT_BLOCKED)
    assertTrue("com.x8bit.bitwarden" in NotificationFilter.DEFAULT_BLOCKED)
    assertFalse("com.whatsapp" in NotificationFilter.DEFAULT_BLOCKED)
  }

  @Test
  fun aRunningStateIsNotNews() {
    assertFalse(NotificationFilter.ongoing(false, 0, null, 0))
    assertFalse(NotificationFilter.ongoing(false, 0, "msg", 0))
    assertTrue(NotificationFilter.ongoing(true, 0, null, 0))
    assertTrue(NotificationFilter.ongoing(false, 0x2, null, 0)) // FLAG_ONGOING_EVENT
    assertTrue(NotificationFilter.ongoing(false, 0x40, null, 0)) // FLAG_FOREGROUND_SERVICE
    assertTrue(NotificationFilter.ongoing(false, 0, "progress", 0))
    assertTrue(NotificationFilter.ongoing(false, 0, null, 100)) // a progress bar
  }

  @Test
  fun thePhonesNoticesAboutItselfAreNoNews() {
    assertTrue(NotificationFilter.systemNotice("android", null))
    assertTrue(NotificationFilter.systemNotice("com.android.systemui", "status"))
    assertTrue(NotificationFilter.systemNotice("com.example.vendor", "sys"))
    assertFalse(NotificationFilter.systemNotice("com.example.bank", "msg"))
    assertFalse(NotificationFilter.systemNotice("com.android.providers.downloads", null))
  }

  @Test
  fun theSystemDownloadersNoticeOfOwnDownloadsIsNotRead() {
    val own = setOf("Sidekick: gemma.litertlm")
    val dl = "com.android.providers.downloads"
    assertTrue(NotificationFilter.ownDownload(dl, "Sidekick: gemma.litertlm", own))
    assertTrue(NotificationFilter.ownDownload(dl, " Sidekick: gemma.litertlm ", own))
    // The kept titles are gone (the app's data cleared) and the notice is still in the shade.
    assertTrue(NotificationFilter.ownDownload(dl, "Sidekick: gemma.litertlm", emptySet()))
    // Someone else's download, or another app using the same words, is not Sidekick's.
    assertFalse(NotificationFilter.ownDownload(dl, "holiday.pdf", own))
    assertFalse(NotificationFilter.ownDownload("com.whatsapp", "Sidekick: gemma.litertlm", own))
    assertFalse(ok(ownDownload = true))
  }
}
