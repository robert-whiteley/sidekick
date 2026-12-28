package dev.sidekick.engine

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The file name of a saved prompt memory, and which saved files stay (KvPersist). */
class KvPersistTest {
  private fun key(system: String = "SORTER", modelBytes: Long = 2_580_000_000, backend: String = "cpu", max: Int? = 4096, mtime: Long = 1_700_000_000_000) =
    KvPersist.key("gemma.litertlm", modelBytes, mtime, backend, max, system)

  @Test
  fun theSameInputsGiveTheSameName() {
    assertEquals(key(), key())
    assertEquals(32, key().length)
  }

  @Test
  fun anythingTheMemoryDependsOnChangesTheName() {
    val base = key()
    assertNotEquals(base, key(system = "SORTER "))
    assertNotEquals(base, key(modelBytes = 1))
    assertNotEquals(base, key(backend = "gpu"))
    assertNotEquals(base, key(max = 8192))
    assertNotEquals(base, key(max = null))
    assertNotEquals(base, key(mtime = 1_700_000_001_000))
    // The date is in whole seconds, as LiteRT's own cache names it.
    assertEquals(base, key(mtime = 1_700_000_000_999))
  }

  @Test
  fun partsDoNotRunTogether() {
    assertNotEquals(
      KvPersist.key("a", 1, 0, "cpu", 1, "bc"),
      KvPersist.key("ab", 1, 0, "cpu", 1, "c"),
    )
  }

  @Test
  fun pruneKeepsEachKindsNewestAndTheOneAskedFor() {
    val dir = java.nio.file.Files.createTempDirectory("kv").toFile()
    try {
      val side = (1..KvPersist.MAX_SIDE_FILES + 2).map { KvPersist.file(dir, "s$it").apply { writeText("x"); setLastModified(1_000L * it) } }
      val chat = (1..3).map { KvPersist.file(dir, "c$it", KvPersist.Kind.CHAT).apply { writeText("x"); setLastModified(100_000L + it) } }
      File(dir, "kv-9.bin.tmp").writeText("half")
      File(dir, "other.txt").writeText("not ours")
      // The oldest side state is asked for: it stays, and the next two oldest go.
      val gone = KvPersist.prune(dir, keep = side[0])
      assertTrue(side[0].exists())
      assertFalse(side[1].exists() || side[2].exists())
      assertTrue(side.drop(3).all { it.exists() })
      // Of the chat's, only the newest: the chat's never count against the side prompts'.
      assertFalse(chat[0].exists() || chat[1].exists())
      assertTrue(chat[2].exists())
      assertFalse(File(dir, "kv-9.bin.tmp").exists())
      assertFalse(File(dir, "other.txt").exists())
      assertEquals(
        setOf("kv-s2.bin", "kv-s3.bin", "kv-chat-c1.bin", "kv-chat-c2.bin", "kv-9.bin.tmp", "other.txt"),
        gone.toSet(),
      )
    } finally {
      dir.deleteRecursively()
    }
  }

  @Test
  fun pruneKeepsTheSidePromptsUnderTheirSizeTogether() {
    val dir = java.nio.file.Files.createTempDirectory("kv").toFile()
    try {
      // Five states of 10 bytes each, oldest first; 25 bytes may stay.
      val side = (1..5).map { KvPersist.file(dir, "s$it").apply { writeText("0123456789"); setLastModified(1_000L * it) } }
      val chat = KvPersist.file(dir, "c", KvPersist.Kind.CHAT).apply { writeText("0123456789012345678901234567890") }
      // The oldest is the one just used: it stays; the next oldest go until the rest fit.
      val gone = KvPersist.prune(dir, keep = side[0], maxSideBytes = 25)
      assertEquals(setOf("kv-s2.bin", "kv-s3.bin", "kv-s4.bin"), gone.toSet())
      assertTrue(side[0].exists() && side[4].exists())
      // The chat's state never counts against the side prompts'.
      assertTrue(chat.exists())
      // Under the size nothing goes.
      assertTrue(KvPersist.prune(dir, keep = null, maxSideBytes = 25).isEmpty())
    } finally {
      dir.deleteRecursively()
    }
  }

  @Test
  fun whenRoomRunsShortThePromptsNamedFirstStayLongest() {
    val dir = java.nio.file.Files.createTempDirectory("kv").toFile()
    try {
      // Named: the sorter's (first), the risk check's, an answer's check. Not named: two tools'
      // argument prompts and an older version's sorter prompt, all used more recently.
      val sorter = KvPersist.file(dir, "sorter").apply { writeText("0123456789"); setLastModified(1_000L) }
      val risk = KvPersist.file(dir, "risk").apply { writeText("0123456789"); setLastModified(2_000L) }
      val look = KvPersist.file(dir, "look").apply { writeText("0123456789"); setLastModified(3_000L) }
      val tools = (1..3).map { KvPersist.file(dir, "tool$it").apply { writeText("0123456789"); setLastModified(10_000L * it) } }
      val first = listOf(sorter.name, risk.name, look.name)
      // Room for four: the two tools' prompts used longest ago go, none of the named.
      assertEquals(setOf(tools[0].name, tools[1].name), KvPersist.prune(dir, keep = null, maxSideBytes = 40, first = first).toSet())
      // Room for two: the last tool's, then the last named; the sorter's and the risk check's stay.
      assertEquals(setOf(tools[2].name, look.name), KvPersist.prune(dir, keep = null, maxSideBytes = 20, first = first).toSet())
      assertTrue(sorter.exists() && risk.exists())
    } finally {
      dir.deleteRecursively()
    }
  }

  /** Pixel 5, 27 Dec: the fixed prompts filled the room, and each tool's state pushed out the last one's. */
  @Test
  fun theToolsUsedLastStayWhenTheFixedPromptsFillTheRoom() {
    val dir = java.nio.file.Files.createTempDirectory("kv").toFile()
    try {
      var clock = 1_000_000L
      fun use(name: String, size: Long): Boolean {
        clock += 60_000
        val f = KvPersist.file(dir, name)
        val had = f.isFile
        if (!had) java.io.RandomAccessFile(f, "rw").use { it.setLength(size) }
        KvPersist.touch(f, clock)
        KvPersist.prune(dir, keep = f, maxSideBytes = 1_600, first = (1..20).map { KvPersist.file(dir, "check$it").name })
        return had
      }
      for (n in 1..20) use("check$n", 80)
      use("old tool", 60)
      use("timer", 30)
      use("sum", 30)
      // The next start reads the check that made way for them again.
      use("check20", 80)
      // Both are there at the next use, and the one used long ago is not.
      assertTrue(use("timer", 30) && use("sum", 30))
      assertEquals(false, KvPersist.file(dir, "old tool").isFile)
      // One of those named last made the room; the first of them stay.
      assertTrue((1..18).all { KvPersist.file(dir, "check$it").isFile })
    } finally {
      dir.deleteRecursively()
    }
  }

  @Test
  fun theRoomForSavedStatesFollowsTheFreeSpace() {
    val mb = 1024L * 1024
    // Plenty free: the whole limit.
    assertEquals(KvPersist.MAX_SIDE_BYTES, KvPersist.budget(20_000 * mb, 300 * mb))
    // 1 GB free and 360 MB used: a quarter of what they make up.
    assertEquals(340 * mb, KvPersist.budget(1_000 * mb, 360 * mb))
    // Nearly full: next to nothing, and never below zero.
    assertEquals(25 * mb, KvPersist.budget(0, 100 * mb))
    assertEquals(0L, KvPersist.budget(-5, 0))
  }

  @Test
  fun aFileThereBeforeAndNotWrittenAgainWasRestored() {
    val dir = java.nio.file.Files.createTempDirectory("kv").toFile()
    try {
      val f = KvPersist.file(dir, "k")
      assertEquals("none", KvPersist.outcome(false, 0, null))
      assertEquals("none", KvPersist.outcome(false, 0, f))
      f.writeText("x")
      f.setLastModified(5_000)
      assertEquals("saved", KvPersist.outcome(false, 0, f))
      assertEquals("restored", KvPersist.outcome(true, 5_000, f))
      // Written again by the library (the file did not fit): saved, not restored.
      assertEquals("saved", KvPersist.outcome(true, 4_000, f))
    } finally {
      dir.deleteRecursively()
    }
  }

  /**
   * The cold start (Pixel 5, 15 Dec): the sorter's prompt (15,039 chars) was read again after every
   * restart, 48.6 s, and a request sent in that time waited for it. Its saved state was written
   * first at the start, then the chat's, the reply pass's, both checks' and the argument pass's
   * were saved after it, and with three files kept the oldest, the sorter's, was deleted within
   * the session; a state loaded at a start was never written again, so it stayed the oldest.
   * Replayed here the way LlmEngine reads prompts in (kvDone), over several days of restarts: the
   * sorter's state is restored at every start after the first, never read again.
   */
  @Test
  fun theSortersStateSurvivesSessionsOfOtherPrompts() {
    val dir = java.nio.file.Files.createTempDirectory("kv").toFile()
    var clock = 1_000_000L
    // One read-in as LlmEngine.baseFor does it: restored when there, else read and saved; then
    // marked used and the stale ones pruned. Returns the outcome.
    fun readIn(name: String, kind: KvPersist.Kind = KvPersist.Kind.SIDE): String {
      clock += 60_000
      val f = KvPersist.file(dir, name, kind)
      val before = f.isFile
      val modified = f.lastModified()
      if (!before) f.writeText("kv of $name").also { f.setLastModified(clock) }
      val outcome = KvPersist.outcome(before, modified, f)
      KvPersist.touch(f, clock)
      KvPersist.prune(dir, keep = f)
      return outcome
    }
    try {
      val sorter = mutableListOf<String>()
      for (day in 1..5) {
        // A start: the sorter's at once (EarlyLoad), the chat's and the reply pass's after the load.
        sorter += readIn("sorter")
        readIn("chat-$day", KvPersist.Kind.CHAT)
        readIn("reply")
        // A day of requests: the checks, the argument pass, the card's and delete passes, the chat
        // restarting with a new summary, and argument prompts of a few tools.
        for (p in listOf("care", "asked", "router", "card", "delete", "fill-alarm", "fill-reminder", "fill-message")) readIn(p)
        repeat(4) { readIn("chat-$day-$it", KvPersist.Kind.CHAT) }
      }
      assertEquals(listOf("saved", "restored", "restored", "restored", "restored"), sorter)
      // The small prompts are restored too after the first day.
      assertEquals("restored", readIn("asked"))
      assertTrue(KvPersist.file(dir, "sorter").exists())
    } finally {
      dir.deleteRecursively()
    }
  }

  /**
   * Pixel 5, 27 Dec: the four prompts read at the start and 34 checks filled the room there was, so
   * each start read the last three again and an alarm's argument prompt never stayed. Sizes about
   * as on the phone (38 KB a token); nothing named and none of a dozen tools' may go.
   */
  @Test
  fun everyFixedPromptAndADozenToolsStayAcrossRestarts() {
    val dir = java.nio.file.Files.createTempDirectory("kv").toFile()
    val mb = 1024L * 1024
    var clock = 1_000_000L
    try {
      val fixed = listOf("sorter" to 145L, "asked" to 52L) + (1..36).map { "check$it" to 16L }
      val tools = (1..12).map { "fill$it" to 10L }
      val first = fixed.map { KvPersist.file(dir, it.first).name }
      fun readIn(name: String, size: Long): String {
        clock += 60_000
        val f = KvPersist.file(dir, name)
        val before = f.isFile
        val modified = f.lastModified()
        // Only its length counts: a file with no blocks written.
        if (!before) java.io.RandomAccessFile(f, "rw").use { it.setLength(size * mb) }.also { f.setLastModified(clock) }
        val outcome = KvPersist.outcome(before, modified, f)
        KvPersist.touch(f, clock)
        KvPersist.prune(dir, keep = f, maxSideBytes = KvPersist.budget(80_000 * mb, KvPersist.sideBytes(dir)), first = first)
        return outcome
      }
      for (p in fixed + tools) readIn(p.first, p.second)
      for (start in 1..2) assertEquals(setOf("restored"), (fixed + tools).map { readIn(it.first, it.second) }.toSet())
    } finally {
      dir.deleteRecursively()
    }
  }

  @Test
  fun aSavedStateThatChangedIsNeverUsed() {
    val dir = java.nio.file.Files.createTempDirectory("kv").toFile()
    try {
      val f = KvPersist.file(dir, "a")
      assertEquals("none", KvPersist.check(f))
      f.writeBytes(ByteArray(300_000) { (it % 7).toByte() })
      // From a build before the notes: said so, never taken for checked.
      assertEquals("unsealed", KvPersist.check(f))
      KvPersist.seal(f)
      assertEquals("ok", KvPersist.check(f))
      // One byte changed, same size; then cut short; then another state's note.
      val whole = f.readBytes()
      f.writeBytes(whole.copyOf().also { it[200_000] = 99 })
      assertEquals("mismatch", KvPersist.check(f))
      f.writeBytes(whole.copyOf(100_000))
      assertEquals("mismatch", KvPersist.check(f))
      f.writeBytes(whole)
      KvPersist.note(f).writeText("300000 0")
      assertEquals("mismatch", KvPersist.check(f))
      KvPersist.discard(f)
      assertFalse(f.exists() || KvPersist.note(f).exists())
    } finally {
      dir.deleteRecursively()
    }
  }

  @Test
  fun aNoteStaysAsLongAsItsState() {
    val dir = java.nio.file.Files.createTempDirectory("kv").toFile()
    try {
      val chat = (1..2).map { KvPersist.file(dir, "c$it", KvPersist.Kind.CHAT).apply { writeText("x$it"); KvPersist.seal(this); setLastModified(1_000L * it) } }
      assertEquals(listOf(chat[0].name), KvPersist.prune(dir, keep = chat[1]))
      assertFalse(KvPersist.note(chat[0]).exists())
      assertEquals("ok", KvPersist.check(chat[1]))
    } finally {
      dir.deleteRecursively()
    }
  }

  @Test
  fun pruneOfAMissingFolderIsQuiet() {
    assertEquals(emptyList<String>(), KvPersist.prune(File("/no/such/folder"), null))
  }
}
