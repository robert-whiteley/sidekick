package dev.sidekick.engine

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import android.system.ErrnoException
import android.system.Os
import android.system.OsConstants
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.io.OutputStream

/**
 * One file into a folder, under a name that ends in ".part" until all of it is there: whatever ends the
 * work (a stop, a full storage, the phone closing the app), no part of a file looks like a whole one.
 */
object SaveTo {
  /** A folder that takes a new file. */
  interface Folder {
    fun create(name: String): Doc
  }

  interface Doc {
    fun open(): OutputStream

    /** Bytes free where it is, or null when that is not known. */
    fun free(): Long?

    /** Gives it its final name and returns the name it got (another one when that name is taken). */
    fun rename(name: String): String

    fun delete()
  }

  /** Writes with [write]; on any failure the unfinished file is removed. Returns its name. */
  fun save(folder: Folder, name: String, needs: Long, job: FileJob, write: (OutputStream) -> Unit): String {
    job.check()
    val doc = folder.create("$name.part")
    try {
      doc.free()?.let { if (it < needs) throw FileJob.NoSpace() }
      doc.open().use(write)
      job.check()
      return doc.rename(name)
    } catch (e: Throwable) {
      runCatching { doc.delete() }
      throw e
    }
  }

  /** The folder of a "file://" or "content://…/tree/…" address. */
  fun folder(context: Context, uri: String): Folder {
    val u = Uri.parse(uri)
    return if (u.scheme == "content") Tree(context, u) else Local(File(u.path ?: throw IOException("no folder")))
  }

  /** A folder of the phone's own files. */
  class Local(private val dir: File) : Folder {
    override fun create(name: String): Doc {
      dir.mkdirs()
      val part = unused(File(dir, name))
      return object : Doc {
        override fun open() = part.outputStream()

        override fun free(): Long? = dir.usableSpace.takeIf { it > 0 }

        override fun rename(name: String): String {
          val to = unused(File(dir, name))
          if (!part.renameTo(to)) throw IOException("rename failed")
          return to.name
        }

        override fun delete() {
          part.delete()
        }
      }
    }

    private fun unused(f: File): File =
      if (!f.exists()) f
      else generateSequence(1) { it + 1 }.map { File(dir, "${f.nameWithoutExtension} ($it).${f.extension}") }.first { !it.exists() }
  }

  /**
   * A folder picked in the system's folder picker. Each call goes to the app that owns the folder, so
   * there is a fixed handful of them whatever the folder holds: nothing here lists it.
   */
  private class Tree(context: Context, private val tree: Uri) : Folder {
    private val resolver = context.contentResolver

    private fun make(name: String): Uri {
      val id =
        if (DocumentsContract.isTreeUri(tree) && tree.pathSegments.size > 2) DocumentsContract.getDocumentId(tree)
        else DocumentsContract.getTreeDocumentId(tree)
      val dir = DocumentsContract.buildDocumentUriUsingTree(tree, id)
      // This type leaves the name as it is: with another, Android adds the type's own ending.
      return DocumentsContract.createDocument(resolver, dir, "application/octet-stream", name)
        ?: throw IOException("the folder took no file")
    }

    private fun <T> ask(doc: Uri, column: String, read: (android.database.Cursor) -> T): T? =
      try {
        resolver.query(doc, arrayOf(column), null, null, null)?.use { if (it.moveToFirst() && !it.isNull(0)) read(it) else null }
      } catch (e: Exception) {
        null
      }

    override fun create(name: String): Doc {
      var uri = make(name)
      // Some apps' folders can't rename: there the file has its own name from the start, and one that
      // was cut off does not open (the list a zip is read by comes last; a backup's last piece is marked).
      val renames = (ask(uri, Document.COLUMN_FLAGS) { it.getInt(0) } ?: 0) and Document.FLAG_SUPPORTS_RENAME != 0
      if (!renames) {
        DocumentsContract.deleteDocument(resolver, uri)
        uri = make(name.removeSuffix(".part"))
      }
      return object : Doc {
        override fun open(): OutputStream {
          val fd = resolver.openFileDescriptor(uri, "w") ?: throw IOException("the file did not open")
          return object : FileOutputStream(fd.fileDescriptor) {
            private var closed = false

            override fun close() {
              if (closed) return
              closed = true
              // On the storage before it gets its name: a full one may say so only here.
              try {
                Os.fsync(fd.fileDescriptor)
              } catch (e: ErrnoException) {
                // A folder that is no real disk (EINVAL) can't, and needn't.
                if (e.errno != OsConstants.EINVAL) throw IOException(e)
              } finally {
                super.close()
                fd.close()
              }
            }
          }
        }

        override fun free(): Long? =
          runCatching {
            resolver.openFileDescriptor(uri, "r")?.use { val s = Os.fstatvfs(it.fileDescriptor); s.f_bavail * s.f_frsize }
          }.getOrNull()?.takeIf { it > 0 }

        override fun rename(name: String): String {
          // Null means the address did not change, as some folders have it.
          if (renames) uri = DocumentsContract.renameDocument(resolver, uri, name) ?: uri
          return ask(uri, Document.COLUMN_DISPLAY_NAME) { it.getString(0) } ?: name
        }

        override fun delete() {
          DocumentsContract.deleteDocument(resolver, uri)
        }
      }
    }
  }

  /** Copies [src] as it is, counting in MB (JS shows how much of it is done). */
  fun copy(src: File, out: OutputStream, job: FileJob) {
    val buf = ByteArray(1 shl 20)
    job.total = (src.length() shr 20).toInt() + 1
    FileInputStream(src).use { input ->
      while (true) {
        val got = input.read(buf)
        if (got < 0) break
        out.write(buf, 0, got)
        job.step()
      }
    }
  }
}
