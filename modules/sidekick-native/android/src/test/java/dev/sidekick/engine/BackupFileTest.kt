package dev.sidekick.engine

import java.io.File
import java.nio.file.Files
import java.util.Base64
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/** The encrypted backup file: what one side writes the other reads, and nothing altered opens. */
class BackupFileTest {
  // Made by the Node reference (scripts/backup-file-reference.ts); the same bytes are in
  // __tests__/backup-file-test.ts and src/backup/self-check.ts.
  private val reference =
    "U0lERUtJQ0stQkFDS1VQCgEBAAAD6AABAgMEBQYHCAkKCwwNDg+goaKjpKWmAAAAQDECC7FZmdtPG+6BByJeotptraEBLgqmIXwAtg4RbMIwUpADOBwJedwJ34AVayAvnAUv4BLMQo5h4OotEYdsC+eM1tXvCsUhHBx12U/HRfbNFBCZW0o9eJ8JlnP+YZyYwGMy5+6BSMxZfueMfwxQlU5HUkj0SW1hgsA149LDd/wXtNwE2GN3X3UkVwq/9A0tmvIWYn8Fh4yOYi8kn+tL1z0yupfXhjhHEEgHd+AM9jF/GUcm6oWbpjg2EUSUHuoHbXr5bbqVFRy2fN6X0X2ZxaZC8MJaVLdp20fE2aoxjVQl3wQH6xfxeJoqg5oCE/KyxuZ9V46qVIxa6A3INdEuAaJn/McIirtP1YX4RHr15qxP"
  private val pass = "correct horse – ö"

  private fun tmp(): File = Files.createTempDirectory("backup").toFile()

  private fun code(block: () -> Unit): String =
    try {
      block()
      "opened"
    } catch (e: BackupFile.BackupError) {
      e.code
    }

  @Test
  fun opensTheReferenceFile() {
    val dir = tmp()
    val src = File(dir, "ref.sidekick").apply { writeBytes(Base64.getDecoder().decode(reference)) }
    val out = File(dir, "out")
    assertEquals(2, BackupFile.read(src, pass, out))
    assertEquals("{\"check\":\"sidekick\"}", File(out, "manifest.json").readText())
    assertArrayEquals(ByteArray(150) { ((it * 7) % 256).toByte() }, File(out, "f/0").readBytes())
  }

  @Test
  fun writesTheReferenceFileByteForByte() {
    val dir = tmp()
    val a = File(dir, "a").apply { writeText("{\"check\":\"sidekick\"}") }
    val b = File(dir, "b").apply { writeBytes(ByteArray(150) { ((it * 7) % 256).toByte() }) }
    val fixed =
      object : java.security.SecureRandom() {
        var call = 0

        override fun nextBytes(bytes: ByteArray) {
          val start = if (call++ == 0) 0x00 else 0xa0
          for (i in bytes.indices) bytes[i] = (start + i).toByte()
        }
      }
    val dest = File(dir, "made.sidekick")
    BackupFile.write(dest, pass, listOf("manifest.json" to a, "f/0" to b), iterations = 1000, chunk = 64, random = fixed)
    assertEquals(reference, Base64.getEncoder().encodeToString(dest.readBytes()))
  }

  @Test
  fun roundTripAcrossChunkEdges() {
    for (size in listOf(0, 1, 63, 64, 65, 128, 1000)) {
      val dir = tmp()
      val data = ByteArray(size) { (it * 31).toByte() }
      val f = File(dir, "in").apply { writeBytes(data) }
      val dest = File(dir, "x.sidekick")
      BackupFile.write(dest, "pw", listOf("data.json" to f, "f/1" to f, "gone" to File(dir, "missing")), iterations = 10, chunk = 64)
      val out = File(dir, "out")
      assertEquals(2, BackupFile.read(dest, "pw", out))
      assertArrayEquals(data, File(out, "data.json").readBytes())
      assertArrayEquals(data, File(out, "f/1").readBytes())
    }
  }

  @Test
  fun aWrongPassphraseOrAnAlteredFileDoesNotOpenAndLeavesNothing() {
    val dir = tmp()
    val bytes = Base64.getDecoder().decode(reference)
    val src = File(dir, "ref.sidekick").apply { writeBytes(bytes) }
    val out = File(dir, "out")
    assertEquals("wrong-passphrase", code { BackupFile.read(src, "correct horse", out) })
    assertFalse(out.exists())
    // One bit flipped in a later chunk.
    src.writeBytes(bytes.copyOf().also { it[200] = (it[200].toInt() xor 1).toByte() })
    assertEquals("damaged", code { BackupFile.read(src, pass, out) })
    assertFalse(out.exists())
    // The header is covered too (here: the iteration count's neighbour, the salt).
    src.writeBytes(bytes.copyOf().also { it[30] = (it[30].toInt() xor 1).toByte() })
    assertEquals("wrong-passphrase", code { BackupFile.read(src, pass, out) })
    // Cut at a chunk edge: the last chunk kept is not the marked last one.
    src.writeBytes(bytes.copyOf(49 + 2 * 80))
    assertEquals("damaged", code { BackupFile.read(src, pass, out) })
    // Cut mid-chunk, and cut to nothing.
    src.writeBytes(bytes.copyOf(bytes.size - 5))
    assertEquals("damaged", code { BackupFile.read(src, pass, out) })
    src.writeBytes(bytes.copyOf(49))
    assertEquals("damaged", code { BackupFile.read(src, pass, out) })
    // Two chunks swapped.
    val swapped = bytes.copyOf()
    System.arraycopy(bytes, 49 + 80, swapped, 49, 80)
    System.arraycopy(bytes, 49, swapped, 49 + 80, 80)
    src.writeBytes(swapped)
    assertEquals("wrong-passphrase", code { BackupFile.read(src, pass, out) })
    assertFalse(out.exists())
  }

  @Test
  fun otherFilesAndNewerFormatsAreToldApart() {
    val dir = tmp()
    val src = File(dir, "x")
    val out = File(dir, "out")
    src.writeText("PK not a backup at all, just some other file the user picked by mistake")
    assertEquals("not-a-backup", code { BackupFile.read(src, pass, out) })
    src.writeBytes(ByteArray(0))
    assertEquals("not-a-backup", code { BackupFile.read(src, pass, out) })
    val bytes = Base64.getDecoder().decode(reference)
    src.writeBytes(bytes.copyOf().also { it[16] = 2 })
    assertEquals("newer", code { BackupFile.read(src, pass, out) })
  }

  @Test
  fun namesThatWouldLeaveTheFolderAreRefused() {
    val dir = tmp()
    val f = File(dir, "in").apply { writeText("x") }
    for (bad in listOf("../x", "/etc/x", "a/../../x", "a\\b", "", "a//b", ".hidden", "a/..")) {
      try {
        BackupFile.write(File(dir, "x.sidekick"), "pw", listOf(bad to f), iterations = 10)
        fail("accepted $bad")
      } catch (e: IllegalArgumentException) {
        assertTrue(true)
      }
    }
  }

  // readNBytes(int) is Android 13+; the reader must work on a stream that returns a few bytes a time.
  @Test
  fun readUpToFillsFromAStreamThatReturnsLittle() {
    val data = ByteArray(1000) { it.toByte() }
    val slow =
      object : java.io.InputStream() {
        var pos = 0

        override fun read(): Int = if (pos < data.size) data[pos++].toInt() and 0xff else -1

        override fun read(b: ByteArray, off: Int, len: Int): Int {
          if (pos >= data.size) return -1
          val n = minOf(len, 7, data.size - pos)
          System.arraycopy(data, pos, b, off, n)
          pos += n
          return n
        }
      }
    assertArrayEquals(data.copyOf(300), BackupFile.readUpTo(slow, 300))
    assertEquals(700, BackupFile.readUpTo(slow, 5000).size)
    assertEquals(0, BackupFile.readUpTo(slow, 10).size)
  }

  @Test(timeout = 60_000)
  fun fiveAndAHalfThousandFilesGoInAndComeOutInSeconds() {
    val dir = tmp()
    val from = (0 until 5_500).map { n -> File(dir, "in$n").apply { writeBytes(ByteArray(2_000 + n % 500) { (it + n).toByte() }) } }
    val file = File(dir, "x.sidekick")
    val out = File(dir, "out")
    val made = FileJob()
    val opened = FileJob()
    val t0 = System.nanoTime()
    BackupFile.write(file, "pw", from.mapIndexed { n, f -> "f/$n" to f }, iterations = 10, job = made)
    BackupFile.read(file, "pw", out, opened)
    val moved = from.indices.count { BackupFile.moveInto(File(out, "f/$it"), File(dir, "phone/photos/$it.jpg")) }
    val ms = (System.nanoTime() - t0) / 1_000_000
    println("backup and restore of 5,500 files: $ms ms")
    assertEquals(listOf(5_500, 5_500, 5_500), listOf(made.done, opened.done, moved))
    assertArrayEquals(from[4321].readBytes(), File(dir, "phone/photos/4321.jpg").readBytes())
    assertTrue("$ms ms", ms < 20_000)
  }

  @Test
  fun aStopLeavesNoBackupAndNoOpenedFiles() {
    val dir = tmp()
    val f = File(dir, "in").apply { writeText("x") }
    val file = File(dir, "x.sidekick")
    val stopped = FileJob().apply { stop() }
    val ends = { block: () -> Unit -> try { block(); "done" } catch (e: Exception) { FileJob.reason(e) } }
    assertEquals("stopped", ends { BackupFile.write(file, "pw", listOf("a" to f), iterations = 10, job = stopped) })
    assertFalse(file.exists())
    BackupFile.write(file, "pw", listOf("a" to f), iterations = 10)
    assertEquals("stopped", ends { BackupFile.read(file, "pw", File(dir, "out"), stopped) })
    assertFalse(File(dir, "out").exists())
  }

  @Test
  fun aRestoredFileTakesThePlaceOfTheOneThere() {
    val dir = tmp()
    val from = File(dir, "new").apply { writeText("new") }
    val to = File(dir, "a/b.jpg").apply { parentFile!!.mkdirs(); writeText("old") }
    assertTrue(BackupFile.moveInto(from, to))
    assertEquals("new", to.readText())
    assertFalse(from.exists())
    assertFalse(BackupFile.moveInto(File(dir, "gone"), to))
    assertEquals("new", to.readText())
  }
}
