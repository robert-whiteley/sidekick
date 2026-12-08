package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The country code read from the radio (TravelCountry.kt): only a clean two-letter code counts. */
class TravelCountryTest {
  @Test
  fun lowerCaseCodeFromTheRadioBecomesUpperCase() {
    assertEquals("FR", TravelCountry.normalise("fr"))
    assertEquals("GB", TravelCountry.normalise(" gb "))
  }

  @Test
  fun anUnknownNetworkIsNull() {
    assertNull(TravelCountry.normalise(null))
    assertNull(TravelCountry.normalise(""))
    assertNull(TravelCountry.normalise("  "))
  }

  @Test
  fun anythingThatIsNotATwoLetterCodeIsNull() {
    assertNull(TravelCountry.normalise("fra"))
    assertNull(TravelCountry.normalise("f"))
    assertNull(TravelCountry.normalise("1f"))
    assertNull(TravelCountry.normalise("f-"))
  }
}
