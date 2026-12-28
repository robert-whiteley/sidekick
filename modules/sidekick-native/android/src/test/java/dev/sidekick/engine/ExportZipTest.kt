package dev.sidekick.engine

import java.io.File
import java.io.IOException
import java.io.OutputStream
import java.nio.file.Files
import java.util.zip.ZipFile
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The export zip and what puts it in the picked folder: whole or not there, whatever happens. */
class ExportZipTest {
  private fun tmp(): File = Files.createTempDirectory("export").toFile().apply { deleteOnExit() }

  /** As many small files as the phone had where the export took hours, in folders by hour. */
  private fun manyFiles(root: File, n: Int): File {
    for (i in 0 until n) {
      val dir = File(root, "h${i / 100}")
      if (i % 100 == 0) dir.mkdirs()
      File(dir, "$i.jpg").writeBytes(ByteArray(2_000 + i % 500) { (it * i).toByte() })
    }
    return root
  }

  /** A picked folder that counts what it is asked, and can run full. */
  private class Counted(val dir: File, val room: Long = Long.MAX_VALUE, val says: Long? = null) : SaveTo.Folder {
    val local = SaveTo.Local(dir)
    var calls = 0

    override fun create(name: String): SaveTo.Doc {
      calls++
      val doc = local.create(name)
      return object : SaveTo.Doc by doc {
        override fun open(): OutputStream {
          calls++
          val out = doc.open()
          return object : OutputStream() {
            var left = room

            override fun write(b: Int) = write(byteArrayOf(b.toByte()), 0, 1)

            override fun write(b: ByteArray, off: Int, len: Int) {
              if (len > left) throw IOException("write failed: ENOSPC (No space left on device)")
              left -= len
              out.write(b, off, len)
            }

            override fun close() = out.close()
          }
        }

        override fun free(): Long? = says

        override fun rename(name: String): String {
          calls++
          return doc.rename(name)
        }
      }
    }
  }

  private fun why(block: () -> Unit): String? =
    try {
      block()
      "done"
    } catch (e: Throwable) {
      FileJob.reason(e) ?: "io"
    }

  @Test(timeout = 60_000)
  fun fiveAndAHalfThousandFilesTakeSecondsAndAHandfulOfCalls() {
    val from = manyFiles(tmp(), 5_500)
    val folder = Counted(tmp())
    val job = FileJob()
    val t0 = System.nanoTime()
    var made: ExportZip.Made? = null
    val name = SaveTo.save(folder, "All.zip", 0, job) { made = ExportZip.write(it, ExportZip.under("thumbs", from), job) }
    val ms = (System.nanoTime() - t0) / 1_000_000
    println("export of 5,500 files: $ms ms")
    assertEquals("All.zip", name)
    assertEquals(5_500, made!!.files)
    assertEquals(0, made.missing)
    assertEquals(5_500, job.done)
    // The old way asked the folder for its whole list, name by name, for each file.
    assertEquals(3, folder.calls)
    assertTrue("$ms ms", ms < 20_000)
    ZipFile(File(folder.dir, name)).use { zip ->
      assertEquals(5_500, zip.size())
      for (i in listOf(0, 1234, 5_499))
        assertArrayEquals(File(from, "h${i / 100}/$i.jpg").readBytes(), zip.getInputStream(zip.getEntry("thumbs/h${i / 100}/$i.jpg")).readBytes())
    }
  }

  @Test
  fun memoryStaysFlatHoweverBigAFileIs() {
    val dir = tmp()
    val big = File(dir, "big.mp4")
    java.io.RandomAccessFile(big, "rw").use { it.setLength(600L shl 20) }
    val rt = Runtime.getRuntime()
    System.gc()
    val before = rt.totalMemory() - rt.freeMemory()
    var most = 0L
    val sink =
      object : OutputStream() {
        override fun write(b: Int) {}

        override fun write(b: ByteArray, off: Int, len: Int) {
          most = maxOf(most, rt.totalMemory() - rt.freeMemory() - before)
        }
      }
    ExportZip.write(sink, sequenceOf(ExportZip.Entry("video/big.mp4", big)), FileJob())
    assertTrue("${most shr 20} MB", most < 200L shl 20)
  }

  @Test
  fun aStopLeavesNothing() {
    val from = manyFiles(tmp(), 200)
    val folder = Counted(tmp())
    val job = FileJob()
    val entries = ExportZip.under("a", from).onEach { if (job.done == 50) job.stop() }
    assertEquals("stopped", why { SaveTo.save(folder, "All.zip", 0, job) { ExportZip.write(it, entries, job) } })
    assertEquals(emptyList<String>(), folder.dir.list()!!.toList())
  }

  @Test
  fun aFullStorageLeavesNothingAndSaysSo() {
    val from = manyFiles(tmp(), 200)
    val write = { f: Counted, needs: Long ->
      why { SaveTo.save(f, "All.zip", needs, FileJob()) { ExportZip.write(it, ExportZip.under("a", from), FileJob()) } }
    }
    val full = Counted(tmp(), room = 300_000)
    assertEquals("no-space", write(full, 0))
    assertEquals(emptyList<String>(), full.dir.list()!!.toList())
    // Known beforehand: nothing is written at all.
    val small = Counted(tmp(), says = 1_000)
    assertEquals("no-space", write(small, 2_000))
    assertEquals(1, small.calls)
    assertEquals(emptyList<String>(), small.dir.list()!!.toList())
  }

  @Test
  fun untilItIsWholeTheNameSaysItIsNot() {
    val dir = tmp()
    val seen = mutableListOf<String>()
    SaveTo.save(SaveTo.Local(dir), "All.zip", 0, FileJob()) { out ->
      seen += dir.list()!!
      out.write(1)
    }
    assertEquals(listOf("All.zip.part"), seen)
    assertEquals(listOf("All.zip"), dir.list()!!.toList())
    // A second one of that name goes beside it.
    assertEquals("All (1).zip", SaveTo.save(SaveTo.Local(dir), "All.zip", 0, FileJob()) { it.write(2) })
  }

  @Test
  fun aFileThatIsGoneIsCountedAndTheRestIsThere() {
    val dir = tmp()
    val a = File(dir, "a.json").apply { writeText("{}") }
    val out = File(dir, "x.zip")
    val made =
      ExportZip.write(
        out.outputStream(),
        sequenceOf(ExportZip.Entry("memory.json", a), ExportZip.Entry("gone.jpg", File(dir, "gone")), ExportZip.Entry("b/a.json", a)),
        FileJob(),
      )
    assertEquals(2, made.files)
    assertEquals(1, made.missing)
    ZipFile(out).use { assertEquals(listOf("memory.json", "b/a.json"), it.entries().toList().map { e -> e.name }) }
  }

  @Test
  fun otherFailuresHaveNoReasonOfTheirOwn() {
    assertNull(FileJob.reason(IOException("broken pipe")))
    assertEquals("no-space", FileJob.reason(RuntimeException(IOException("write failed: ENOSPC"))))
  }
}
