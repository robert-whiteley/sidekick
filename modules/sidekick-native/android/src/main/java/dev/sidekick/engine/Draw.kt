package dev.sidekick.engine

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import java.io.File
import java.io.FileOutputStream
import org.json.JSONArray
import org.json.JSONObject

/**
 * Draws a picture from a list of plain shapes (src/files/draw-ops.ts: rect, line, poly, arc,
 * circle, text) into a PNG. What is drawn is decided in JS (a chart's bars and axes,
 * src/files/chart.ts); this only paints, with the phone's own fonts, so labels in any script show.
 */
object Draw {
  private fun color(o: JSONObject, key: String, fallback: Int = Color.BLACK): Int =
    try {
      Color.parseColor(o.optString(key, ""))
    } catch (e: IllegalArgumentException) {
      fallback
    }

  private fun points(o: JSONObject): FloatArray {
    val a = o.optJSONArray("pts") ?: JSONArray()
    return FloatArray(a.length()) { a.optDouble(it, 0.0).toFloat() }
  }

  private fun path(pts: FloatArray, close: Boolean): Path {
    val p = Path()
    var i = 0
    while (i + 1 < pts.size) {
      if (i == 0) p.moveTo(pts[0], pts[1]) else p.lineTo(pts[i], pts[i + 1])
      i += 2
    }
    if (close) p.close()
    return p
  }

  fun png(opsJson: String, width: Int, height: Int, outPath: String) {
    val w = width.coerceIn(16, 4096)
    val h = height.coerceIn(16, 4096)
    val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    try {
      val canvas = Canvas(bitmap)
      canvas.drawColor(Color.WHITE)
      val ops = JSONArray(opsJson)
      val paint = Paint(Paint.ANTI_ALIAS_FLAG)
      for (i in 0 until ops.length()) {
        val o = ops.optJSONObject(i) ?: continue
        paint.reset()
        paint.isAntiAlias = true
        fun f(key: String) = o.optDouble(key, 0.0).toFloat()
        when (o.optString("t")) {
          "rect" -> {
            paint.style = Paint.Style.FILL
            paint.color = color(o, "fill")
            canvas.drawRect(f("x"), f("y"), f("x") + f("w"), f("y") + f("h"), paint)
          }
          "line" -> {
            paint.style = Paint.Style.STROKE
            paint.strokeWidth = o.optDouble("width", 1.0).toFloat()
            paint.strokeJoin = Paint.Join.ROUND
            paint.strokeCap = Paint.Cap.ROUND
            paint.color = color(o, "stroke")
            canvas.drawPath(path(points(o), false), paint)
          }
          "poly" -> {
            paint.style = Paint.Style.FILL
            paint.color = color(o, "fill")
            canvas.drawPath(path(points(o), true), paint)
          }
          "arc" -> {
            // A pie slice: angles in degrees, clockwise from 12 o'clock.
            paint.style = Paint.Style.FILL
            paint.color = color(o, "fill")
            val r = f("r")
            val box = RectF(f("cx") - r, f("cy") - r, f("cx") + r, f("cy") + r)
            canvas.drawArc(box, f("from") - 90f, f("to") - f("from"), true, paint)
          }
          "circle" -> {
            paint.style = Paint.Style.FILL
            paint.color = color(o, "fill")
            canvas.drawCircle(f("cx"), f("cy"), f("r"), paint)
          }
          "text" -> {
            paint.style = Paint.Style.FILL
            paint.color = color(o, "fill")
            paint.textSize = o.optDouble("size", 24.0).toFloat()
            paint.typeface =
              if (o.optBoolean("bold")) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
            paint.textAlign =
              when (o.optString("align")) {
                "center" -> Paint.Align.CENTER
                "right" -> Paint.Align.RIGHT
                else -> Paint.Align.LEFT
              }
            val turn = f("rotate")
            if (turn != 0f) {
              canvas.save()
              canvas.rotate(turn, f("x"), f("y"))
              canvas.drawText(o.optString("text"), f("x"), f("y"), paint)
              canvas.restore()
            } else {
              canvas.drawText(o.optString("text"), f("x"), f("y"), paint)
            }
          }
        }
      }
      val out = File(outPath)
      out.parentFile?.mkdirs()
      FileOutputStream(out).use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
    } finally {
      bitmap.recycle()
    }
  }
}
