package dev.sidekick.engine

import android.content.Context
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.ModuleDefinitionBuilder
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/** What to export (ExportZip.kt): single files and whole folders, by the names they get in the zip. */
class ExportZipRecord : Record {
  /** The folder it goes to: "content://…/tree/…" from the folder picker, or "file://…". */
  @Field val folder: String = ""
  @Field val name: String = ""
  @Field val names: List<String> = emptyList()
  @Field val paths: List<String> = emptyList()
  @Field val dirNames: List<String> = emptyList()
  @Field val dirs: List<String> = emptyList()
}

/**
 * The outcome of file work for JS: what [work] made, or { ok: false, code }. Never an exception with a
 * path in it.
 */
private fun fileResult(work: () -> Map<String, Any>): Map<String, Any> =
  try {
    work() + ("ok" to true)
  } catch (e: BackupFile.BackupError) {
    mapOf("ok" to false, "code" to e.code)
  } catch (e: Throwable) {
    val why = FileJob.reason(e)
    if (why != null) mapOf("ok" to false, "code" to why)
    else {
      // The kind and message go to the app's log (never the passphrase or a file's content).
      android.util.Log.w("SidekickFiles", "file work failed", e)
      mapOf("ok" to false, "code" to "io", "detail" to "${e.javaClass.simpleName}: ${e.message ?: ""}".take(160))
    }
  }

/**
 * The long file work's functions, kept out of SidekickNativeModule.kt (one line there registers them):
 * all that is written there becomes one Java method, which may be 64 kB at most, and it is nearly that.
 */
fun ModuleDefinitionBuilder.fileFunctions(context: () -> Context) {
  // --- Long file work (FileJob.kt): one job at a time, off the thread the other calls share ---
  // How far a job is; null when it is not running.
  Function("fileJob") { job: String -> FileJob.find(job)?.let { mapOf("done" to it.done, "total" to it.total) } }

  Function("fileJobStop") { job: String -> FileJob.find(job)?.stop() }

  // Data export: everything in one zip, written straight into the folder the person picked.
  AsyncFunction("exportZip") { o: ExportZipRecord, promise: Promise ->
    FileJob.start("export") { job ->
      promise.resolve(
        fileResult {
          val all = {
            o.names.asSequence().zip(o.paths.asSequence()) { n, p -> ExportZip.Entry(n, java.io.File(p)) } +
              o.dirNames.indices.asSequence().flatMap { ExportZip.under(o.dirNames[it], java.io.File(o.dirs[it])) }
          }
          var bytes = 0L
          for (e in all()) {
            job.check()
            job.total++
            bytes += e.file.length()
          }
          var made = ExportZip.Made(0, 0)
          val name = SaveTo.save(SaveTo.folder(context(), o.folder), o.name, bytes, job) { made = ExportZip.write(it, all(), job) }
          mapOf("name" to name, "files" to made.files, "missing" to made.missing)
        }
      )
    }
  }

  // A finished file (a backup) into a folder the person picked.
  AsyncFunction("saveFile") { path: String, folder: String, name: String, promise: Promise ->
    FileJob.start("save") { job ->
      promise.resolve(
        fileResult {
          val src = java.io.File(path)
          mapOf("name" to SaveTo.save(SaveTo.folder(context(), folder), name, src.length(), job) { SaveTo.copy(src, it, job) })
        }
      )
    }
  }

  // A restore's files into place, in one call. False for each that could not be moved.
  AsyncFunction("moveFiles") { from: List<String>, to: List<String>, promise: Promise ->
    FileJob.start("move") {
      promise.resolve(from.zip(to) { a, b -> BackupFile.moveInto(java.io.File(a), java.io.File(b)) })
    }
  }

  // The encrypted backup file (BackupFile.kt).
  AsyncFunction("backupWrite") { destPath: String, passphrase: String, names: List<String>, paths: List<String>, promise: Promise ->
    FileJob.start("backup") { job ->
      promise.resolve(
        fileResult {
          val entries = names.zip(paths) { n, p -> n to java.io.File(p) }
          mapOf("files" to BackupFile.write(java.io.File(destPath), passphrase, entries, job = job))
        }
      )
    }
  }

  AsyncFunction("backupRead") { srcPath: String, passphrase: String, destDir: String, promise: Promise ->
    FileJob.start("restore") { job ->
      promise.resolve(
        fileResult { mapOf("files" to BackupFile.read(java.io.File(srcPath), passphrase, java.io.File(destDir), job)) }
      )
    }
  }

  // After Delete everything when the system did not clear and close the app itself.
  Function("endProcess") { android.os.Process.killProcess(android.os.Process.myPid()) }
}
