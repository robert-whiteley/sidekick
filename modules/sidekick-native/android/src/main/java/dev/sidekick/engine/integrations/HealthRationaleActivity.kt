package dev.sidekick.engine.integrations

import android.app.Activity
import android.os.Bundle
import android.widget.ScrollView
import android.widget.TextView

/**
 * Shown by Health Connect ("Read privacy policy" on its permission screen, and the phone's
 * permission-usage screen): how Sidekick uses health data, in plain words. The same text is in
 * PRIVACY.md ("Health").
 */
class HealthRationaleActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    title = "Sidekick and your health data"
    val pad = (20 * resources.displayMetrics.density).toInt()
    val text =
      TextView(this).apply {
        textSize = 16f
        setPadding(pad, pad, pad, pad)
        text = TEXT
      }
    setContentView(ScrollView(this).apply { addView(text) })
  }

  companion object {
    const val TEXT =
      "Sidekick reads health data only when you ask it a question about it, such as " +
        "\"how many steps today?\" or \"how did I sleep this week?\".\n\n" +
        "What it can read, each only after you allow it in Health Connect: steps, distance, " +
        "sleep, heart rate and workouts.\n\n" +
        "The numbers are read on this phone, given to the AI model that runs on this phone to " +
        "write your answer, and then dropped. Sidekick does not store them as health records, " +
        "does not write to Health Connect, and does not send them to anyone: there is no " +
        "account, no server and no advertising.\n\n" +
        "Your question and its answer are kept in the chat and in Sidekick's memory on this " +
        "phone like any other, unless you use Off the record.\n\n" +
        "You can take the permissions away at any time in Health Connect, or turn Health off " +
        "in Sidekick: Settings, Connections, Health."
  }
}
