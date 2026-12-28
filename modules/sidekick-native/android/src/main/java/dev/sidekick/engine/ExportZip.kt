package dev.sidekick.engine

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.util.zip.Deflater
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/**
 * "Export everything" as one ordinary zip, written straight to where it goes. Nothing is held but a
 * piece of one file at a time (and each file's name, which the list at the end of a zip needs), so its
 * size does not matter. Plain JVM, no Android.
 */
object ExportZip {
  class Entry(val name: String, val file: File)

  /** [missing]: files that were there when the export began and could not be read. */
  class Made(val files: Int, val missing: Int)

  private const val PIECE = 1 shl 18

  /** Already compressed: packing these again costs minutes and saves nothing. */
  private val PACKED =
    setOf("jpg", "jpeg", "png", "webp", "heic", "gif", "mp4", "mov", "webm", "opus", "ogg", "m4a", "aac", "mp3", "zip", "xlsx", "docx", "pdf")

  /** Every file under [dir], as "[prefix]/<path in it>". Read as it is used, never as one list. */
  fun under(prefix: String, dir: File): Sequence<Entry> =
    dir.walkTopDown().filter { it.isFile }.map { Entry("$prefix/${it.relativeTo(dir).invariantSeparatorsPath}", it) }

  /** [entries] is asked for its files as they are written. */
  fun write(out: OutputStream, entries: Sequence<Entry>, job: FileJob): Made {
    var files = 0
    var missing = 0
    val buf = ByteArray(PIECE)
    ZipOutputStream(out.buffered(PIECE)).use { zip ->
      for (e in entries) {
        job.check()
        val input = open(e.file)
        if (input == null) missing++
        else {
          input.use {
            zip.setLevel(if (e.file.extension.lowercase() in PACKED) Deflater.NO_COMPRESSION else Deflater.BEST_SPEED)
            zip.putNextEntry(ZipEntry(e.name).apply { time = e.file.lastModified() })
            if (!copy(it, zip, buf, job)) missing++
            zip.closeEntry()
          }
          files++
        }
        job.step()
      }
    }
    return Made(files, missing)
  }

  private fun open(f: File): InputStream? =
    try {
      f.inputStream()
    } catch (e: IOException) {
      null
    }

  /** False when the file could not be read to its end; a failure to write is thrown. */
  private fun copy(input: InputStream, out: OutputStream, buf: ByteArray, job: FileJob): Boolean {
    while (true) {
      val got =
        try {
          input.read(buf)
        } catch (e: IOException) {
          return false
        }
      if (got < 0) return true
      out.write(buf, 0, got)
      job.check()
    }
  }
}
