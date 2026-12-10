package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Voices are stood in for by clips whose every sample is the voice's tag (1 = Sidekick, 2 = the
 * user, 3 = another person); the fake voiceprint reads the mix of tags in a clip, so a clip of
 * one voice scores 1.0 against that voice and about 0 against another.
 */
class EchoVoiceTest {
  private val tts = floatArrayOf(1f, 0f, 0f)
  private val user = floatArrayOf(0f, 1f, 0f)
  private val rate = SAMPLE_RATE

  private fun clip(tag: Int, sec: Float) = FloatArray((sec * rate).toInt()) { tag.toFloat() }
  private fun join(vararg c: FloatArray) = c.reduce { a, b -> a + b }

  private val print: (FloatArray) -> FloatArray? = { c ->
    val v = FloatArray(3)
    for (x in c) v[(x.toInt() - 1).coerceIn(0, 2)] += 1f
    v
  }

  @Test
  fun synthesizedVoiceIsRejected() {
    val v = EchoVoice.check(clip(1, 4f), tts, user, print)
    assertTrue(v.drop)
    assertTrue(EchoVoice.check(clip(1, 1f), tts, user, print).drop) // a short echo too
  }

  @Test
  fun userClipIsKept() {
    val v = EchoVoice.check(clip(2, 4f), tts, user, print)
    assertFalse(v.drop)
    assertEquals(0, v.from)
  }

  @Test
  fun anotherPersonIsKept() {
    val v = EchoVoice.check(clip(3, 4f), tts, user, print)
    assertFalse(v.drop)
    assertEquals(0, v.from)
    assertEquals(EchoVoice.Who.OTHER, EchoVoice.who(print(clip(3, 3f)), tts, user))
    // Also with no user voice known yet.
    assertFalse(EchoVoice.check(clip(3, 4f), tts, null, print).drop)
  }

  @Test
  fun sidekickVoiceBeforeTheUserIsTrimmedOff() {
    val line = join(clip(1, 3f), clip(2, 3f))
    val v = EchoVoice.check(line, tts, user, print)
    assertFalse(v.drop)
    assertTrue("cut near the 3 s join, was ${v.from}", v.from in (2.5f * rate).toInt()..(3.5f * rate).toInt())
  }

  @Test
  fun userQuotingTheAnswerIsKept() {
    // Same words as Sidekick's last answer, but in the user's voice: the voice decides, not the text.
    val said = "You are looking at a dark red towel hanging on a white doorframe"
    assertTrue(EchoVoice.nearExact(said, said))
    val line = print(clip(2, 3f))
    assertEquals(EchoVoice.Who.USER, EchoVoice.who(line, tts, user, textMatch = true))
    assertFalse(EchoVoice.check(clip(2, 3f), tts, user, print).drop)
  }

  @Test
  fun unknownVoiceIsNeverDropped() {
    assertEquals(EchoVoice.Who.OTHER, EchoVoice.who(null, tts, user, textMatch = true))
    assertFalse(EchoVoice.check(clip(1, 4f), null, user, print).drop) // no voiceprint of Sidekick yet
  }

  @Test
  fun aLooseVoiceMatchIsSidekicksOnlyWithTheWordsCopied() {
    val loose = floatArrayOf(0.4f, 0.9f, 0f) // cosine to tts 0.4, to user 0.9: the user's
    assertEquals(EchoVoice.Who.USER, EchoVoice.who(loose, tts, user, textMatch = true))
    val between = floatArrayOf(0.4f, 0f, 0.9f) // 0.4 to tts: under 0.5, over 0.35
    assertEquals(EchoVoice.Who.OTHER, EchoVoice.who(between, tts, null))
    assertEquals(EchoVoice.Who.SIDEKICK, EchoVoice.who(between, tts, null, textMatch = true))
  }

  @Test
  fun nearExactNeedsTheWholeLine() {
    val said = "You are looking at a dark red towel hanging on a white doorframe"
    assertTrue(EchoVoice.nearExact("you are looking at a dark red towel", said))
    assertFalse(EchoVoice.nearExact("you are looking at a dark red towel and what time is it", said))
    assertFalse(EchoVoice.nearExact("dark red", said))
  }

  @Test
  fun passiveVoiceLearnsTheUserNotSidekickOrOthers() {
    val p = PassiveVoice()
    assertFalse(p.add(floatArrayOf(1f, 0f, 0f), 3f, tts)) // Sidekick's own voice
    assertFalse(p.add(floatArrayOf(0f, 1f, 0f), 1f, tts)) // too short
    assertFalse(p.add(floatArrayOf(0f, 1f, 0f), 3f, null)) // Sidekick's voice not known: nothing learned
    assertTrue(p.add(floatArrayOf(0f, 1f, 0.1f), 3f, tts))
    assertTrue(p.add(floatArrayOf(0.05f, 1f, 0f), 3f, tts)) // the same speaker refines it
    assertFalse(p.add(floatArrayOf(0f, 0f, 1f), 3f, tts)) // another person
    assertNotNull(p.centroid)
    assertTrue(Turns.cosine(p.centroid!!, user) > 0.95f)
  }
}
