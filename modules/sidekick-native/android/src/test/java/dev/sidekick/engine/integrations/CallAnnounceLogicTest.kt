package dev.sidekick.engine.integrations

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CallAnnounceLogicTest {
  private fun seen(
    category: String? = CallAnnounceLogic.CATEGORY_CALL,
    callType: Int = CallAnnounceLogic.CALL_TYPE_INCOMING,
    fullScreen: Boolean = true,
    audioMode: Int = CallAnnounceLogic.MODE_RINGTONE,
    ringerMode: Int = CallAnnounceLogic.RINGER_MODE_NORMAL,
    visibility: Int = 1,
    blocked: Boolean = false,
    shownByDnd: Boolean = true,
    stillPosted: Boolean = true,
    voiceHandling: Boolean = false,
  ) =
    CallAnnounceLogic.Seen(
      category,
      callType,
      fullScreen,
      audioMode,
      ringerMode,
      visibility,
      blocked,
      shownByDnd,
      stillPosted,
      voiceHandling,
    )

  private fun ok(s: CallAnnounceLogic.Seen) = CallAnnounceLogic.shouldAnnounce(s)

  @Test
  fun aRingingIncomingCallIsSaid() {
    assertTrue(ok(seen()))
    // A calling app ringing without changing the phone's audio mode.
    assertTrue(ok(seen(audioMode = CallAnnounceLogic.MODE_NORMAL)))
    // No call style (older phone apps): the full-screen ringing notification.
    assertTrue(ok(seen(callType = 0, fullScreen = true)))
  }

  @Test
  fun neverDuringAnotherCall() {
    assertFalse(ok(seen(audioMode = 2))) // MODE_IN_CALL: call waiting
    assertFalse(ok(seen(audioMode = 3))) // MODE_IN_COMMUNICATION: a video or VoIP call
  }

  @Test
  fun onlyIncomingCallNotificationsThatStillRing() {
    assertFalse(ok(seen(category = "msg")))
    assertFalse(ok(seen(callType = 2))) // CALL_TYPE_ONGOING
    assertFalse(ok(seen(callType = 3))) // CALL_TYPE_SCREENING
    assertFalse(ok(seen(callType = 0, fullScreen = false)))
    assertFalse(ok(seen(stillPosted = false)))
  }

  @Test
  fun quietWhenThePhoneIsQuietOrTheUserSaidNo() {
    assertFalse(ok(seen(ringerMode = 1))) // vibrate
    assertFalse(ok(seen(ringerMode = 0))) // silent
    assertFalse(ok(seen(shownByDnd = false)))
    assertFalse(ok(seen(visibility = CallAnnounceLogic.VISIBILITY_SECRET)))
    assertFalse(ok(seen(blocked = true)))
    assertFalse(ok(seen(voiceHandling = true)))
  }

  @Test
  fun theLineNamesTheCaller() {
    assertEquals("Call from Sam Lee", CallAnnounceLogic.line("Call from {name}", "Someone is calling", " Sam Lee "))
    assertEquals("Anruf von Sam", CallAnnounceLogic.line("Anruf von {name}", "Jemand ruft an", "Sam"))
    assertEquals("Someone is calling", CallAnnounceLogic.line("Call from {name}", "Someone is calling", null))
    assertEquals("Someone is calling", CallAnnounceLogic.line("Call from {name}", "Someone is calling", "  "))
  }

  @Test
  fun aNumberIsSaidDigitByDigit() {
    assertEquals("0 7 7 0 0 9 0 0 1 2 3", CallAnnounceLogic.spoken("07700 900123"))
    assertEquals("+ 4 4 2 0 7", CallAnnounceLogic.spoken("+44 (20) 7"))
    assertEquals("Flat 3 Plumbing", CallAnnounceLogic.spoken("Flat 3 Plumbing"))
  }

  @Test
  fun anotherLanguagesVoiceSaysTheNameAlone() {
    assertEquals("Test Caller", CallAnnounceLogic.nameAlone(" Test Caller "))
    assertEquals("5 5 5 0 1 0 0", CallAnnounceLogic.nameAlone("555-0100"))
    assertEquals(null, CallAnnounceLogic.nameAlone("  "))
  }
}
