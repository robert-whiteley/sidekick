package dev.sidekick.engine

import dev.sidekick.engine.integrations.Share
import org.junit.Assert.assertEquals
import org.junit.Test

class ShareTest {
  @Test fun oneTypeStaysTheSame() {
    assertEquals("image/jpeg", Share.commonType(listOf("image/jpeg", "IMAGE/JPEG")))
  }

  @Test fun sameKindBecomesAWildcard() {
    assertEquals("image/*", Share.commonType(listOf("image/jpeg", "image/png")))
  }

  @Test fun mixedKindsAreAny() {
    assertEquals("*/*", Share.commonType(listOf("image/jpeg", "application/pdf")))
  }
}
