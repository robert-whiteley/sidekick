package dev.sidekick.engine.routines

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Same cases as messageMatches in __tests__/routines-logic-test.ts. */
class RoutinesMatchTest {
  @Test
  fun matchesSenderAndApp() {
    assertTrue(Routines.matches("Sam", "whatsapp", "Sam Taylor", "WhatsApp", "com.whatsapp"))
    assertFalse(Routines.matches("Sam", "whatsapp", "Samantha", "WhatsApp", "com.whatsapp"))
    assertFalse(Routines.matches("Sam", "whatsapp", "Sam", "Messages", "com.google.android.apps.messaging"))
    assertTrue(Routines.matches(null, "sms", "Jo", "Messages", "x"))
    assertTrue(Routines.matches(null, null, "Anyone", null, null))
  }

  /** Same cases as notificationMatches in __tests__/routines-logic-test.ts. */
  @Test
  fun matchesDescribedNotifications() {
    val parcel = listOf(listOf("parce"), listOf("delive"))
    assertTrue(Routines.aboutMatches(parcel, null, "Courier", "Your parcel is out", "Mail", "x"))
    assertTrue(Routines.aboutMatches(parcel, null, "Shop", "Delivery today", null, null))
    assertFalse(Routines.aboutMatches(parcel, null, "Sam", "Lunch?", null, null))
    // Every word in a group has to be there; accents are ignored.
    val both = listOf(listOf("bank", "balan"))
    assertTrue(Routines.aboutMatches(both, null, "Bánk", "Your balance is low", null, null))
    assertFalse(Routines.aboutMatches(both, null, "Bank", "Welcome", null, null))
    assertFalse(Routines.aboutMatches(parcel, "whatsapp", "Courier", "parcel", "Messages", "com.google.messaging"))
  }
}
