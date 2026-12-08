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
  fun pruneKeepsTheNewestAndTheOneAskedFor() {
    val dir = java.nio.file.Files.createTempDirectory("kv").toFile()
    try {
      val files = (1..5).map { File(dir, "kv-$it.bin").apply { writeText("x"); setLastModified(1_000L * it) } }
      File(dir, "kv-9.bin.tmp").writeText("half")
      File(dir, "other.txt").writeText("not ours")
      // The oldest is asked for: it stays, and the next two oldest go.
      val gone = KvPersist.prune(dir, keep = files[0])
      assertTrue(files[0].exists())
      assertFalse(files[1].exists())
      assertFalse(files[2].exists())
      assertTrue(files[3].exists() && files[4].exists())
      assertFalse(File(dir, "kv-9.bin.tmp").exists())
      assertFalse(File(dir, "other.txt").exists())
      assertEquals(setOf("kv-2.bin", "kv-3.bin", "kv-9.bin.tmp", "other.txt"), gone.toSet())
    } finally {
      dir.deleteRecursively()
    }
  }

  @Test
  fun pruneOfAMissingFolderIsQuiet() {
    assertEquals(emptyList<String>(), KvPersist.prune(File("/no/such/folder"), null))
  }
}
