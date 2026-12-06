package dev.sidekick.engine.camera

import kotlin.math.max
import kotlin.math.min

/** A clip to cut from closed video segments (pure, unit-tested; [ClipStitcher] writes the file). */
data class ClipPlan(
  /** Segments to join, oldest first. */
  val segments: List<Segment>,
  /** Wall-clock time the joined file starts (the first segment's start): the file's time zero. */
  val fileStartMs: Long,
  /** Where to start playing in the file: the wanted start (with its lead-in), or 0 if the video begins later. */
  val offsetMs: Long,
  /** How long to play from [offsetMs]. */
  val playMs: Long,
  /** The part of the wanted time the video really covers (the video may have been deleted or the camera off). */
  val coveredFromMs: Long,
  val coveredToMs: Long,
  /** The video starts later or ends earlier than asked (by more than a segment). */
  val partial: Boolean,
)

object Clips {
  /** A clip is never longer than this (a share or a player, not a recording). */
  const val MAX_MS = 5 * 60_000L

  /**
   * The segments for a clip of what happened between [fromMs] and [toMs]: from [padBeforeMs]
   * before (so the clip shows what led up to it) to [padAfterMs] after. Segments are whole files
   * (3 s each), joined without re-encoding, so the file can start up to one segment earlier than
   * wanted; [ClipPlan.offsetMs] says where playing should start. Null when no video covers any of
   * it (the video is gone, or the camera was off); the caller then falls back to keyframes.
   */
  fun plan(
    all: List<Segment>,
    fromMs: Long,
    toMs: Long,
    padBeforeMs: Long = 4_000,
    padAfterMs: Long = 2_000,
    maxMs: Long = MAX_MS,
  ): ClipPlan? {
    val wantFrom = fromMs - max(0, padBeforeMs)
    val wantTo = min(max(toMs, fromMs) + max(0, padAfterMs), wantFrom + maxMs)
    val inside = all.filter { it.endMs > wantFrom && it.startMs < wantTo }.sortedBy { it.startMs }
    if (inside.isEmpty()) return null
    val fileStart = inside.first().startMs
    val coveredFrom = max(wantFrom, fileStart)
    val coveredTo = min(wantTo, inside.last().endMs)
    if (coveredTo <= coveredFrom) return null
    val slack = inside.maxOf { it.endMs - it.startMs }
    return ClipPlan(
      segments = inside,
      fileStartMs = fileStart,
      offsetMs = coveredFrom - fileStart,
      playMs = coveredTo - coveredFrom,
      coveredFromMs = coveredFrom,
      coveredToMs = coveredTo,
      partial = coveredFrom - wantFrom > slack || wantTo - coveredTo > slack,
    )
  }

  /**
   * Time of a segment's first frame in the joined file, in microseconds: its place on the wall
   * clock relative to the first segment, so gaps (camera off) stay gaps. Always after the last
   * time written ([lastUs]) so the muxer never sees time go back.
   */
  fun baseUs(segmentStartMs: Long, fileStartMs: Long, lastUs: Long): Long = max((segmentStartMs - fileStartMs) * 1000, lastUs + 1)
}
