package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A chat's kept history grows by its newest turns instead of being read again whole (LlmEngine). */
class KeptChatsTest {
  private fun u(t: String) = ChatTurn(ChatSeed.USER, t)

  private fun m(t: String) = ChatTurn(ChatSeed.MODEL, t)

  /** The first [n] exchanges of one chat. */
  private fun chat(n: Int) = (1..n).flatMap { listOf(u("q$it"), m("a$it")) }

  private val sorter = KeptStart("SORTER", emptyList())
  private val reply = KeptStart("REPLY", emptyList())

  @Test
  fun sevenPromptsOnlyWithRoomAndNoPressure() {
    // An 8 GB phone reports about 7.3 GB: seven.
    assertEquals(7, KeptChats.room(7_475, lowMemory = false))
    // A 6 GB phone reports about 5.6 GB, a 4 GB one less: six, as before.
    assertEquals(6, KeptChats.room(5_700, lowMemory = false))
    assertEquals(6, KeptChats.room(3_700, lowMemory = false))
    // Any phone while Android reports low memory, and for ten minutes after it asked for memory back.
    assertEquals(6, KeptChats.room(11_500, lowMemory = true))
    assertEquals(6, KeptChats.room(11_500, lowMemory = false, pressedAgoMs = 30_000))
    assertEquals(7, KeptChats.room(11_500, lowMemory = false, pressedAgoMs = KeptChats.PRESSED_MS))
    assertEquals(KeptChats.MOST, KeptChats.FEWER + 1)
  }

  @Test
  fun turnNGrowsFromTurnNMinusOne() {
    val before = KeptStart("CHAT", chat(10))
    val now = KeptStart("CHAT", chat(11))
    assertEquals(before, KeptChats.growFrom(listOf(sorter, before, reply), now))
    // Only the newest exchange is read.
    assertEquals(listOf(u("q11"), m("a11")), KeptChats.toRead(before, now))
  }

  @Test
  fun theLongestKeptStartWins() {
    val system = KeptStart("CHAT", emptyList())
    val two = KeptStart("CHAT", chat(2))
    val five = KeptStart("CHAT", chat(5))
    val now = KeptStart("CHAT", chat(7))
    assertEquals(five, KeptChats.growFrom(listOf(system, two, five), now))
    assertEquals(chat(7).subList(10, 14), KeptChats.toRead(five, now))
  }

  @Test
  fun theChatsSystemPromptAloneIsAStartToo() {
    // A chat that starts again with turns after a reload: its system prompt is kept (read in at
    // the load), so only the turns are read.
    val system = KeptStart("CHAT", emptyList())
    val now = KeptStart("CHAT", chat(3))
    assertEquals(system, KeptChats.growFrom(listOf(sorter, system), now))
    assertEquals(chat(3), KeptChats.toRead(system, now))
  }

  @Test
  fun nothingToGrowFrom() {
    val now = KeptStart("CHAT", chat(3))
    // Another system prompt (a new summary after a compaction): the history is read whole.
    assertNull(KeptChats.growFrom(listOf(KeptStart("OLD CHAT", chat(2)), sorter), now))
    // Turns that are not this chat's beginning (an exchange deleted in the middle, a window that
    // moved on).
    assertNull(KeptChats.growFrom(listOf(KeptStart("CHAT", listOf(u("q2"), m("a2")))), now))
    assertNull(KeptChats.growFrom(listOf(KeptStart("CHAT", listOf(u("q1"), m("another answer")))), now))
    // The same start, or a longer one, is not grown (an exact one is used as it is).
    assertNull(KeptChats.growFrom(listOf(now, KeptStart("CHAT", chat(4))), now))
    // A side pass's prompt has no history to grow.
    assertNull(KeptChats.growFrom(listOf(sorter), KeptStart("SORTER", emptyList())))
    // A start that ends half-way through an exchange is never one (none is kept, but never used).
    assertNull(KeptChats.growFrom(listOf(KeptStart("CHAT", listOf(u("q1")))), now))
  }

  @Test
  fun startsOfOneChat() {
    assertTrue(KeptChats.sameChat(KeptStart("CHAT", chat(2)), KeptStart("CHAT", chat(5))))
    assertTrue(KeptChats.sameChat(KeptStart("CHAT", chat(5)), KeptStart("CHAT", chat(2))))
    assertFalse(KeptChats.sameChat(KeptStart("CHAT", chat(2)), KeptStart("OTHER", chat(5))))
    assertFalse(KeptChats.sameChat(KeptStart("CHAT", listOf(u("x"), m("y"))), KeptStart("CHAT", chat(5))))
    // A prompt with no turns belongs to no chat: it is never dropped with one.
    assertFalse(KeptChats.sameChat(KeptStart("CHAT", emptyList()), KeptStart("CHAT", chat(5))))
  }

  @Test
  fun roomIsMadeLeastRecentlyUsedFirst() {
    val a = KeptStart("A", emptyList())
    val b = KeptStart("B", emptyList())
    val c = KeptStart("C", emptyList())
    assertEquals(emptyList<KeptStart>(), KeptChats.toDrop(listOf(a, b), 3, emptySet()))
    assertEquals(listOf(a), KeptChats.toDrop(listOf(a, b, c), 3, emptySet()))
    assertEquals(listOf(a, b), KeptChats.toDrop(listOf(a, b, c), 2, emptySet()))
  }

  @Test
  fun theStartBeingGrownIsNeverDropped() {
    val chatStart = KeptStart("CHAT", chat(4))
    val a = KeptStart("A", emptyList())
    val b = KeptStart("B", emptyList())
    // The chat's start is the least recently used, but the next start grows from it.
    assertEquals(listOf(a), KeptChats.toDrop(listOf(chatStart, a, b), 3, setOf(chatStart.key)))
  }

  @Test
  fun aStartThatWillBeReplacedMakesItsOwnRoom() {
    val chatStart = KeptStart("CHAT", chat(4))
    val a = KeptStart("A", emptyList())
    val b = KeptStart("B", emptyList())
    // Full, but the grown start replaces the one it grows from: nothing else goes.
    assertEquals(emptyList<KeptStart>(), KeptChats.toDrop(listOf(a, chatStart, b), 3, setOf(chatStart.key), freed = 1))
  }

  @Test
  fun aChatIsDroppedWhole() {
    // Two starts of one chat (kept by two restarts that could not replace each other) go
    // together, not one of them left behind; the side prompts used since stay.
    val two = KeptStart("CHAT", chat(2))
    val five = KeptStart("CHAT", chat(5))
    val other = KeptStart("CHAT", listOf(u("x"), m("y")))
    assertEquals(listOf(two, five), KeptChats.toDrop(listOf(two, sorter, five, reply, other), 5, emptySet()))
    // A part in use stays even then.
    assertEquals(listOf(two, sorter), KeptChats.toDrop(listOf(two, sorter, five, reply, other), 4, setOf(five.key)))
  }

  @Test
  fun theKeyIsTheOneTheEngineUses() {
    assertEquals(ChatSeed.key("CHAT", chat(2)), KeptStart("CHAT", chat(2)).key)
    assertEquals("SORTER", sorter.key)
  }

  @Test
  fun theGrownLineIsLogged() {
    assertEquals("base grown chars=900 turns=20+2 ms=1400", Perf.baseGrown(900, 20, 2, 1400))
  }
}
