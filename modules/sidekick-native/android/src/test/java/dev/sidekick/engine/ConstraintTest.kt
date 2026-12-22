package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ConstraintTest {
  @Test
  fun `a regex or a schema is taken as sent`() {
    assertEquals(Constraint(json = false, value = "[ABC]"), Constraint.of("regex", "[ABC]", canTake = true))
    assertEquals(Constraint(json = true, value = "{}"), Constraint.of("json", "{}", canTake = true))
  }

  @Test
  fun `nothing asked, an unknown type or an empty pattern is no constraint`() {
    assertNull(Constraint.of(null, null, canTake = true))
    assertNull(Constraint.of("regex", null, canTake = true))
    assertNull(Constraint.of("regex", " ", canTake = true))
    assertNull(Constraint.of("lark", "start: /a/", canTake = true))
  }

  @Test
  fun `a conversation made without the response format takes none`() {
    assertNull(Constraint.of("regex", "[AB]", canTake = false))
  }
}
