package dev.sidekick.engine

import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.EOFException
import java.io.File
import java.io.FilterOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.nio.ByteBuffer
import java.security.SecureRandom
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * The encrypted backup file (Settings → Backup): the same bytes on Android and iPhone
 * (ios/Backup.swift), so a file made on one phone opens on the other. Plain JVM, no Android.
 *
 * Header, 49 bytes, not secret, authenticated with every chunk:
 *   "SIDEKICK-BACKUP\n" (16) | format (1) | kdf (1: PBKDF2-HMAC-SHA256) | iterations (u32) |
 *   salt (16) | nonce prefix (7) | chunk size (u32)
 * Then the content in chunks of [chunk size] bytes, each sealed with AES-256-GCM (16-byte tag
 * after it) under the key PBKDF2 makes from the passphrase. A chunk's nonce is the prefix, its
 * number (u32) and one byte that is 1 only for the last chunk, so chunks can't be dropped,
 * reordered or cut off the end unnoticed (the "STREAM" construction).
 *
 * The content is a list of files: name length (u16) | name (UTF-8) | size (u64) | bytes, ended by
 * a name length of 0.
 */
object BackupFile {
  const val FORMAT = 1
  const val ITERATIONS = 600_000
  const val CHUNK = 1 shl 20
  private const val KDF_PBKDF2_SHA256 = 1
  private const val TAG = 16
  private const val HEADER = 49
  private val MAGIC = "SIDEKICK-BACKUP\n".toByteArray(Charsets.US_ASCII)
  private val SAFE_NAME = Regex("^[A-Za-z0-9_-]+(\\.[A-Za-z0-9_-]+)*(/[A-Za-z0-9_-]+(\\.[A-Za-z0-9_-]+)*)*$")

  /** [code]: not-a-backup, newer, wrong-passphrase, damaged. The message is plain and safe to show. */
  class BackupError(val code: String, message: String) : Exception(message)

  /**
   * Up to [n] bytes, fewer only at the end of the stream. InputStream.readNBytes(int) does the same
   * but exists only from Android 13 (API 33); on an older phone it threw NoSuchMethodError, which
   * the self-check before a backup saw as a failed format check.
   */
  internal fun readUpTo(src: InputStream, n: Int): ByteArray {
    val buf = ByteArray(n)
    var got = 0
    while (got < n) {
      val r = src.read(buf, got, n - got)
      if (r < 0) break
      got += r
    }
    return if (got == n) buf else buf.copyOf(got)
  }

  fun key(passphrase: String, salt: ByteArray, iterations: Int): SecretKeySpec {
    val spec = PBEKeySpec(passphrase.toCharArray(), salt, iterations, 256)
    try {
      val raw = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
      return SecretKeySpec(raw, "AES")
    } finally {
      spec.clearPassword()
    }
  }

  private fun nonce(prefix: ByteArray, n: Int, last: Boolean): ByteArray =
    ByteBuffer.allocate(12).put(prefix).putInt(n).put(if (last) 1 else 0).array()

  /** Seals what is written to it in chunks; close() writes the last chunk. */
  private class Sealer(out: OutputStream, val key: SecretKeySpec, val prefix: ByteArray, val aad: ByteArray, chunk: Int) :
    FilterOutputStream(out) {
    private val buf = ByteArray(chunk)
    private var used = 0
    private var n = 0
    private var closed = false

    override fun write(b: Int) = write(byteArrayOf(b.toByte()), 0, 1)

    override fun write(b: ByteArray, off: Int, len: Int) {
      var o = off
      var left = len
      while (left > 0) {
        // A full chunk is only written once more follows: the last one must be marked as last.
        if (used == buf.size) seal(false)
        val take = minOf(left, buf.size - used)
        System.arraycopy(b, o, buf, used, take)
        used += take
        o += take
        left -= take
      }
    }

    private fun seal(last: Boolean) {
      val c = Cipher.getInstance("AES/GCM/NoPadding")
      c.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(TAG * 8, nonce(prefix, n, last)))
      c.updateAAD(aad)
      out.write(c.doFinal(buf, 0, used))
      used = 0
      n++
    }

    override fun close() {
      if (closed) return
      closed = true
      seal(true)
      out.close()
    }
  }

  /** Opens the chunks one by one; fails on the first that doesn't verify. */
  private class Opener(val src: InputStream, val key: SecretKeySpec, val prefix: ByteArray, val aad: ByteArray, chunk: Int) :
    InputStream() {
    private val record = chunk + TAG
    private var next: ByteArray = readUpTo(src, record)
    private var plain = ByteArray(0)
    private var pos = 0
    private var n = 0
    private var done = false

    private fun fill(): Boolean {
      if (done) return false
      val cur = next
      next = readUpTo(src, record)
      val last = next.isEmpty()
      if (cur.size < TAG) throw BackupError("damaged", "The backup file is incomplete.")
      try {
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(TAG * 8, nonce(prefix, n, last)))
        c.updateAAD(aad)
        plain = c.doFinal(cur)
      } catch (e: AEADBadTagException) {
        throw if (n == 0) BackupError("wrong-passphrase", "Wrong passphrase, or the backup file is damaged.")
        else BackupError("damaged", "The backup file is damaged or incomplete.")
      }
      pos = 0
      n++
      done = last
      return true
    }

    override fun read(): Int {
      val one = ByteArray(1)
      return if (read(one, 0, 1) < 0) -1 else one[0].toInt() and 0xff
    }

    override fun read(b: ByteArray, off: Int, len: Int): Int {
      while (pos == plain.size) if (!fill()) return -1
      val take = minOf(len, plain.size - pos)
      System.arraycopy(plain, pos, b, off, take)
      pos += take
      return take
    }

    override fun close() = src.close()
  }

  /**
   * Writes [entries] (name in the backup, file on the phone) into [dest], sealed with
   * [passphrase]. A file that is gone is left out. Returns how many files went in. [job] counts
   * them and can end it: then, as on any failure, nothing is left behind.
   */
  fun write(
    dest: File,
    passphrase: String,
    entries: List<Pair<String, File>>,
    iterations: Int = ITERATIONS,
    chunk: Int = CHUNK,
    random: SecureRandom = SecureRandom(),
    job: FileJob = FileJob(),
  ): Int {
    job.total = entries.size
    for ((name, _) in entries) require(SAFE_NAME.matches(name)) { "bad backup entry name" }
    val salt = ByteArray(16).also { random.nextBytes(it) }
    val prefix = ByteArray(7).also { random.nextBytes(it) }
    val header = ByteBuffer.allocate(HEADER)
      .put(MAGIC).put(FORMAT.toByte()).put(KDF_PBKDF2_SHA256.toByte()).putInt(iterations)
      .put(salt).put(prefix).putInt(chunk).array()
    dest.parentFile?.mkdirs()
    var count = 0
    try {
      val raw = dest.outputStream().buffered()
      raw.write(header)
      DataOutputStream(Sealer(raw, key(passphrase, salt, iterations), prefix, header, chunk)).use { out ->
        val buf = ByteArray(1 shl 16)
        for ((name, file) in entries) {
          job.step()
          if (!file.isFile) continue
          val bytes = name.toByteArray(Charsets.UTF_8)
          val size = file.length()
          out.writeShort(bytes.size)
          out.write(bytes)
          out.writeLong(size)
          // Exactly [size] bytes, also if the file grows or shrinks while it is read.
          var left = size
          file.inputStream().use { input ->
            while (left > 0) {
              val got = input.read(buf, 0, minOf(left, buf.size.toLong()).toInt())
              if (got < 0) break
              out.write(buf, 0, got)
              left -= got
              job.check()
            }
          }
          if (left > 0) {
            buf.fill(0)
            while (left > 0) {
              val pad = minOf(left, buf.size.toLong()).toInt()
              out.write(buf, 0, pad)
              left -= pad
            }
          }
          count++
        }
        out.writeShort(0)
      }
    } catch (e: Throwable) {
      dest.delete()
      throw e
    }
    return count
  }

  /**
   * Opens [src] with [passphrase] and writes its files under [destDir]. Every chunk is verified;
   * on any failure [destDir] is removed and a [BackupError] says why. Returns the file count.
   */
  fun read(src: File, passphrase: String, destDir: File, job: FileJob = FileJob()): Int {
    var count = 0
    try {
      src.inputStream().buffered().use { raw ->
        val header = readUpTo(raw, HEADER)
        if (header.size < HEADER || !header.copyOfRange(0, 16).contentEquals(MAGIC))
          throw BackupError("not-a-backup", "This file is not a Sidekick backup.")
        val h = ByteBuffer.wrap(header, 16, HEADER - 16)
        val format = h.get().toInt() and 0xff
        val kdf = h.get().toInt() and 0xff
        val iterations = h.getInt()
        val salt = ByteArray(16).also { h.get(it) }
        val prefix = ByteArray(7).also { h.get(it) }
        val chunk = h.getInt()
        if (format > FORMAT || kdf != KDF_PBKDF2_SHA256)
          throw BackupError("newer", "This backup was made by a newer Sidekick. Update the app, then restore.")
        if (format < 1 || iterations !in 1..10_000_000 || chunk !in 1..(1 shl 26))
          throw BackupError("not-a-backup", "This file is not a Sidekick backup.")
        val root = destDir.canonicalFile
        root.mkdirs()
        DataInputStream(Opener(raw, key(passphrase, salt, iterations), prefix, header, chunk)).use { input ->
          val buf = ByteArray(1 shl 16)
          while (true) {
            val nameLen = input.readUnsignedShort()
            if (nameLen == 0) break
            val name = String(ByteArray(nameLen).also { input.readFully(it) }, Charsets.UTF_8)
            var left = input.readLong()
            val target = File(root, name).canonicalFile
            if (!SAFE_NAME.matches(name) || left < 0 || !target.path.startsWith(root.path + File.separator))
              throw BackupError("damaged", "The backup file is damaged or incomplete.")
            target.parentFile?.mkdirs()
            target.outputStream().use { out ->
              while (left > 0) {
                val got = input.read(buf, 0, minOf(left, buf.size.toLong()).toInt())
                if (got < 0) throw EOFException()
                out.write(buf, 0, got)
                left -= got
                job.check()
              }
            }
            count++
            job.step()
          }
          // Nothing may follow the end mark, and the last chunk must have been the marked one.
          if (input.read() >= 0) throw BackupError("damaged", "The backup file is damaged or incomplete.")
        }
      }
    } catch (e: Throwable) {
      destDir.deleteRecursively()
      throw when (e) {
        is BackupError -> e
        is EOFException -> BackupError("damaged", "The backup file is damaged or incomplete.")
        else -> e
      }
    }
    return count
  }

  /** Puts a restored file in its place, over the one that is there; false when it could not be. */
  fun moveInto(from: File, to: File): Boolean =
    try {
      to.parentFile?.mkdirs()
      // Within the app's own storage a move is a new name, not a copy.
      from.renameTo(to) || run { from.copyTo(to, overwrite = true); from.delete(); true }
    } catch (e: java.io.IOException) {
      false
    }
}
