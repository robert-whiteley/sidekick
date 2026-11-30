package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

/** The earlier turns a chat starts again with (LlmEngine hands them to LiteRT-LM as messages). */
class ChatSeedTest {
  private fun u(t: String) = ChatTurn(ChatSeed.USER, t)

  private fun m(t: String) = ChatTurn(ChatSeed.MODEL, t)

  @Test
  fun wholeExchangesAreKeptInOrder() {
    val turns = listOf(u("Write a story"), m("Mara kept the lighthouse."), u("How old is she?"), m("Sixty-two."))
    assertEquals(turns, ChatSeed.exchanges(turns))
    assertEquals(emptyList<ChatTurn>(), ChatSeed.exchanges(emptyList()))
  }

  @Test
  fun aQuestionWithoutAnAnswerIsLeftOut() {
    // The next message is the user's: the turns must end with the model's.
    assertEquals(listOf(u("a"), m("b")), ChatSeed.exchanges(listOf(u("a"), m("b"), u("c"))))
    // A stopped answer with no text.
    assertEquals(listOf(u("c"), m("d")), ChatSeed.exchanges(listOf(u("a"), m("  "), u("c"), m("d"))))
    assertEquals(listOf(u("c"), m("d")), ChatSeed.exchanges(listOf(u(""), m("b"), u("c"), m("d"))))
  }

  @Test
  fun sidesAlwaysAlternateFromTheUser() {
    assertEquals(listOf(u("b"), m("c")), ChatSeed.exchanges(listOf(u("a"), u("b"), m("c"))))
    assertEquals(listOf(u("b"), m("c")), ChatSeed.exchanges(listOf(m("a"), u("b"), m("c"), m("d"))))
    assertEquals(emptyList<ChatTurn>(), ChatSeed.exchanges(listOf(ChatTurn("system", "x"), m("y"))))
    assertEquals(emptyList<ChatTurn>(), ChatSeed.exchanges(listOf(m("only"))))
  }

  @Test
  fun keyIsTheSystemPromptAloneWithoutTurns() {
    // The side passes' kept prompts (sorter, reply pass) are found as before.
    assertEquals("SYSTEM", ChatSeed.key("SYSTEM", emptyList()))
    assertEquals("", ChatSeed.key(null, emptyList()))
  }

  @Test
  fun keyTellsChatsApart() {
    val a = ChatSeed.key("S", listOf(u("q"), m("a")))
    assertEquals(a, ChatSeed.key("S", listOf(u("q"), m("a"))))
    assertNotEquals(a, ChatSeed.key("S", emptyList()))
    assertNotEquals(a, ChatSeed.key("S", listOf(u("q"), m("b"))))
    assertNotEquals(a, ChatSeed.key("T", listOf(u("q"), m("a"))))
    // Who said it is part of it, and where one turn ends.
    assertNotEquals(ChatSeed.key("S", listOf(u("ab"), m("c"))), ChatSeed.key("S", listOf(u("a"), m("bc"))))
    assertNotEquals(ChatSeed.key("Sq", listOf(u("x"), m("a"))), ChatSeed.key("S", listOf(u("qx"), m("a"))))
  }
}
