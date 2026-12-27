package dev.sidekick.engine

import android.icu.text.DisplayContext
import android.icu.text.LocaleDisplayNames
import android.icu.text.MeasureFormat
import android.icu.text.RelativeDateTimeFormatter
import android.icu.text.RelativeDateTimeFormatter.AbsoluteUnit
import android.icu.text.RelativeDateTimeFormatter.Direction
import android.icu.text.SimpleDateFormat
import android.icu.util.Measure
import android.icu.util.MeasureUnit
import android.icu.util.TimeZone
import android.icu.util.ULocale
import java.util.Date
import org.json.JSONArray
import org.json.JSONObject

/**
 * The words a language has for today and tomorrow, for the parts of the day and for the units of
 * time, from Android's own locale data (ICU), for src/memory/moment-words.ts. The JavaScript engine
 * on the phone gives none of these: it has no Intl.RelativeTimeFormat, and its date and number
 * formats leave out the parts of the day and the name of a unit. Read from the phone; nothing is
 * asked of the network.
 */
object LocaleWords {
  /** The shape of LocaleWords in moment-words.ts, as JSON; null when the phone cannot say. */
  fun json(tag: String): String? =
    runCatching { read(ULocale.forLanguageTag(tag)).toString() }.getOrNull()

  /** The word for one and for several of every unit of measure, as a JSON list (code-shape.ts). */
  fun measures(tag: String): String? =
    runCatching {
        val format =
          MeasureFormat.getInstance(ULocale.forLanguageTag(tag), MeasureFormat.FormatWidth.WIDE)
        val words =
          MeasureUnit.getAvailable()
            .filter { it.type != "currency" }
            .flatMap { u ->
              listOf(1, 5).mapNotNull { n ->
                runCatching { format.formatMeasures(Measure(n, u)).replace(NUMBER, "").trim() }
                  .getOrNull()
              }
            }
        JSONArray(words.distinct()).toString()
      }
      .getOrNull()

  /** The currencies in use, by ISO code, as a JSON list. */
  fun currencies(): String? =
    runCatching {
        JSONArray(java.util.Currency.getAvailableCurrencies().map { it.currencyCode }).toString()
      }
      .getOrNull()

  /** The countries' names in the language, long and short, by ISO code, as a JSON object. */
  fun countries(tag: String): String? =
    runCatching {
        val locale = ULocale.forLanguageTag(tag)
        val names =
          listOf(DisplayContext.LENGTH_FULL, DisplayContext.LENGTH_SHORT).map {
            LocaleDisplayNames.getInstance(locale, it)
          }
        val all = JSONObject()
        for (code in java.util.Locale.getISOCountries())
          all.put(code, JSONArray(names.mapNotNull { it.regionDisplayName(code) }.distinct()))
        all.toString()
      }
      .getOrNull()

  private fun read(locale: ULocale): JSONObject {
    val relative = RelativeDateTimeFormatter.getInstance(locale)
    fun said(to: Direction, unit: AbsoluteUnit) =
      runCatching { relative.format(to, unit) }.getOrNull() ?: ""
    fun gone(unit: AbsoluteUnit) =
      JSONArray(listOf(said(Direction.THIS, unit), said(Direction.LAST, unit)))

    // One part of the day for each hour ("in the evening", "du soir", "夜").
    val part = SimpleDateFormat("BBBB", locale).apply { timeZone = TimeZone.GMT_ZONE }
    val periods =
      (0 until 24).map { h ->
        runCatching { part.format(Date(FOURTH_OF_JANUARY + h * HOUR)) }.getOrDefault("")
      }

    val measure = MeasureFormat.getInstance(locale, MeasureFormat.FormatWidth.WIDE)
    fun unit(u: MeasureUnit) =
      JSONArray(
        listOf(1, 2, 5).map { n ->
          runCatching { measure.formatMeasures(Measure(n, u)).replace(NUMBER, "").trim() }
            .getOrDefault("")
        }
      )

    return JSONObject()
      .put(
        "days",
        JSONArray(
          listOf(Direction.THIS, Direction.NEXT, Direction.NEXT_2).map { said(it, AbsoluteUnit.DAY) }
        ),
      )
      .put(
        "past",
        JSONObject()
          .put(
            "day",
            JSONArray(listOf(Direction.LAST, Direction.LAST_2).map { said(it, AbsoluteUnit.DAY) }),
          )
          .put("week", gone(AbsoluteUnit.WEEK))
          .put("month", gone(AbsoluteUnit.MONTH))
          .put("year", gone(AbsoluteUnit.YEAR)),
      )
      .put("periods", JSONArray(periods))
      .put(
        "units",
        JSONObject()
          .put("hour", unit(MeasureUnit.HOUR))
          .put("minute", unit(MeasureUnit.MINUTE))
          .put("day", unit(MeasureUnit.DAY))
          .put("week", unit(MeasureUnit.WEEK)),
      )
  }

  private val NUMBER = Regex("\\p{Nd}+")
  private const val HOUR = 3_600_000L

  /** 4 January 2026, 00:00 GMT. */
  private const val FOURTH_OF_JANUARY = 1_767_484_800_000L
}
