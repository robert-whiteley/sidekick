package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AssistTextTest {
  @Test
  fun aViewsLineIsItsTextElseItsLabelElseItsHint() {
    assertEquals("Total: 42", AssistText.viewLine(" Total:\n 42 ", "ignored", null))
    assertEquals("Send", AssistText.viewLine("", "Send", "Message"))
    assertEquals("Message", AssistText.viewLine(null, "  ", "Message"))
    assertNull(AssistText.viewLine(null, null, " "))
  }
}
