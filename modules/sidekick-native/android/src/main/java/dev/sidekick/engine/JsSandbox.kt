package dev.sidekick.engine

import com.dokar.quickjs.QuickJs
import com.dokar.quickjs.QuickJsException
import com.dokar.quickjs.QuickJsInterruptedException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Runs a small piece of JavaScript for exact sums, dates and unit work (src/engine/sandbox.ts has
 * the idea and wraps the model's code). QuickJS (MIT, Fabrice Bellard) through quickjs-kt
 * (Apache-2.0), a fresh engine for every run and nothing defined in it: no console, timers,
 * fetch, `require`, `import` of files or native bindings, so the code can reach neither the
 * network, the files nor the app. It gets a time limit (the engine's own interrupt, which also
 * stops an endless loop), a memory limit and a stack limit. Fixed, not asked of the caller beyond
 * the numbers it passes, which the TypeScript side keeps small.
 *
 * Resolves {ok: true, result} with the text the wrapper returned, or {ok: false, error} where
 * error is "timeout", "memory" or the engine's one-line message.
 */
object JsSandbox {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

  /** The stack the code may use: deep enough for a recursive sum, small enough to be harmless. */
  private const val STACK_BYTES = 512L * 1024

  fun run(code: String, timeoutMs: Long, memoryBytes: Long, done: (Map<String, Any?>) -> Unit) {
    scope.launch {
      done(
        try {
          val js = QuickJs.create(Dispatchers.Default)
          try {
            js.memoryLimit = memoryBytes
            js.maxStackSize = STACK_BYTES
            js.evaluationTimeoutMillis = timeoutMs
            val text = js.evaluate<String?>(code, "sandbox.js", false)
            mapOf("ok" to true, "result" to (text ?: ""))
          } finally {
            js.close()
          }
        } catch (e: QuickJsInterruptedException) {
          mapOf("ok" to false, "error" to "timeout")
        } catch (e: OutOfMemoryError) {
          mapOf("ok" to false, "error" to "memory")
        } catch (e: QuickJsException) {
          val m = (e.message ?: "error").lineSequence().firstOrNull().orEmpty().take(200)
          mapOf("ok" to false, "error" to if (m.contains("out of memory", true)) "memory" else m)
        } catch (e: Throwable) {
          mapOf("ok" to false, "error" to "failed")
        },
      )
    }
  }
}
