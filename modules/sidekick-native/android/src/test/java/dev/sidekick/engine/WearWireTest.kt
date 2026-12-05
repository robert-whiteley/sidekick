package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WearWireTest {
  private fun bytes(s: String) = s.toByteArray(Charsets.UTF_8)

  @Test
  fun readsTheIdAndTheQuestion() {
    assertEquals(WearWire.Ask("q-17", "where did I park?"), WearWire.parseAsk(bytes("q-17\n where did I\n park? ")))
  }

  @Test
  fun aMessageWithoutAnIdOrWordsIsNotAQuestion() {
    assertNull(WearWire.parseAsk(bytes("where did I park?")))
    assertNull(WearWire.parseAsk(bytes("\nwhere did I park?")))
    assertNull(WearWire.parseAsk(bytes("q1\n   ")))
    assertNull(WearWire.parseAsk(bytes("an id with spaces\nhello")))
    assertNull(WearWire.parseAsk(ByteArray(0)))
  }

  @Test
  fun aLongQuestionIsCut() {
    assertEquals(WearWire.MAX_QUESTION, WearWire.parseAsk(bytes("q1\n" + "a".repeat(5000)))!!.text.length)
  }

  @Test
  fun theReplyCarriesTheIdTheStatusAndTheStartOfALongAnswer() {
    assertEquals("q1\nanswer\nLevel 2, by the lift.", String(WearWire.reply("q1", WearWire.ANSWER, " Level 2, by the lift. ")))
    assertEquals("q1\nclosed\n", String(WearWire.reply("q1", WearWire.CLOSED)))
    val long = String(WearWire.reply("q1", WearWire.ANSWER, "b".repeat(9000)))
    assertEquals("q1\nanswer\n".length + WearWire.MAX_ANSWER, long.length)
  }

  @Test
  fun anAnswerWithSeveralLinesKeepsThem() {
    val parts = String(WearWire.reply("q1", WearWire.ANSWER, "One.\nTwo.")).split("\n", limit = 3)
    assertEquals(listOf("q1", "answer", "One.\nTwo."), parts)
  }

  @Test
  fun onlyKnownStatusesGoOut() {
    assertEquals(WearWire.ANSWER, WearWire.status("answer"))
    assertEquals(WearWire.CLOSED, WearWire.status("closed"))
    assertEquals(WearWire.FAILED, WearWire.status("anything else"))
  }

  @Test
  fun theAppAnswersOnlyWhileItsCodeRunsAndItsScreenIsAlive() {
    assertTrue(WearRelay.appAnswers(listening = true, appAlive = true))
    assertFalse(WearRelay.appAnswers(listening = true, appAlive = false))
    assertFalse(WearRelay.appAnswers(listening = false, appAlive = true))
  }
}
