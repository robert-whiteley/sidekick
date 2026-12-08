package dev.sidekick.engine.integrations

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CalendarLogicTest {
  @Test
  fun accessLevelsAreWords() {
    assertEquals("owner", CalendarLogic.accessWord(700))
    assertEquals("contributor", CalendarLogic.accessWord(500))
    assertEquals("read", CalendarLogic.accessWord(200))
    assertEquals("", CalendarLogic.accessWord(null))
    assertEquals("", CalendarLogic.accessWord(123))
  }

  @Test
  fun aRepeatingEventGetsADurationNotAnEnd() {
    assertEquals("P3600S", CalendarLogic.duration(0, 3_600_000, false))
    assertEquals("P60S", CalendarLogic.duration(0, 0, false))
    assertEquals("P1D", CalendarLogic.duration(0, 86_400_000, true))
    assertEquals("P1D", CalendarLogic.duration(0, 0, true))
  }

  @Test
  fun onlyTheOfferedRepeatsHaveARule() {
    assertEquals("FREQ=WEEKLY", CalendarLogic.rrule("weekly"))
    assertEquals("FREQ=YEARLY", CalendarLogic.rrule("yearly"))
    assertNull(CalendarLogic.rrule(""))
    assertNull(CalendarLogic.rrule("weekdays"))
  }

  @Test
  fun anEmptyAllowedColumnIsAnEmptyList() {
    assertEquals(listOf(0, 1, 2), CalendarLogic.ints("0,1, 2"))
    assertEquals(emptyList<Int>(), CalendarLogic.ints(null))
    assertEquals(listOf(1), CalendarLogic.ints("x,1,"))
  }
}
