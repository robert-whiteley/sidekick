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

  private val dl = "com.android.providers.downloads"

  private fun ownDl(pkg: String = dl, tag: String? = null, title: String? = null) =
    NotificationFilter.ownDownload(pkg, tag, title, own, { setOf(41L) }, { setOf("Sidekick: gemma.litertlm") })

  @Test
  fun aDownloadIsOwnByItsOwnerNeverByItsName() {
    assertTrue(ownDl(tag = "1:$own", title = "anything"))
    assertTrue(ownDl(tag = "2:$own"))
    assertTrue(ownDl(tag = "3:41", title = "anything"))
    // Another app's download, also one named as Sidekick names its own.
    assertFalse(ownDl(tag = "1:com.example.browser", title = "Sidekick: gemma.litertlm"))
    assertFalse(ownDl(tag = "3:42", title = "Sidekick: gemma.litertlm"))
    assertFalse(ownDl(pkg = "com.whatsapp", tag = "1:$own"))
    assertFalse(ok(ownDownload = true))
  }

  @Test
  fun aDownloaderWithOtherTagsIsReadByTheTitlesSidekickGave() {
    assertTrue(ownDl(title = " Sidekick: gemma.litertlm "))
    assertTrue(ownDl(tag = "odd", title = "Sidekick: other.bin"))
    assertFalse(ownDl(title = "holiday.pdf"))
    assertFalse(ownDl())
  }

  @Test
  fun thePhoneAppsNoticesAreNoTexts() {
    val dialer = "com.example.dialer"
    assertFalse(NotificationFilter.message(dialer, dialer, true, "msg", false))
    assertFalse(NotificationFilter.message("com.android.phone", null, false, "msg", false))
    assertFalse(NotificationFilter.message("com.example.shop", dialer, false, "promo", false))
    assertTrue(NotificationFilter.phoneApp(dialer, dialer))
    assertTrue(NotificationFilter.phoneApp("com.android.server.telecom", null))
    assertFalse(NotificationFilter.phoneApp("com.example.shop", dialer))
    assertTrue(NotificationFilter.message("com.example.chat", dialer, true, null, false))
    assertTrue(NotificationFilter.message("com.example.sms", dialer, false, "msg", false))
    // One app for calls and texts: its texts stay.
    assertTrue(NotificationFilter.message("com.android.mms", "com.android.mms", true, "msg", true))
  }
}
