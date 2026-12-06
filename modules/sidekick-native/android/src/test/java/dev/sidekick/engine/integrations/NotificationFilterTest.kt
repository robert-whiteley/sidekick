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
  ) = NotificationFilter.readable(pkg, own, blocked, visibility, ongoing, summary)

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
}
