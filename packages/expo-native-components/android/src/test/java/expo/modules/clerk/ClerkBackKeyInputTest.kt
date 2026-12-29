package expo.modules.clerk

import androidx.navigationevent.NavigationEventDispatcher
import androidx.navigationevent.NavigationEventHandler
import androidx.navigationevent.NavigationEventInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ClerkBackKeyInputTest {
  private val input = ClerkBackKeyInput()
  private val dispatcher = NavigationEventDispatcher().apply { addInput(input) }

  @Test
  fun leavesBackToTheHostWhenNoInnerPageIsOpen() {
    val page = InnerPage(isOpen = false)
    dispatcher.addHandler(page)

    assertFalse(input.onBackKey(isReleased = false))
    assertFalse(input.onBackKey(isReleased = true))
    assertEquals(0, page.backCount)
  }

  @Test
  fun goesBackOnceWhenTheKeyIsReleased() {
    val page = InnerPage(isOpen = true)
    dispatcher.addHandler(page)

    assertTrue(input.onBackKey(isReleased = false))
    assertEquals(0, page.backCount)
    assertTrue(input.onBackKey(isReleased = true))
    assertEquals(1, page.backCount)
  }

  @Test
  fun leavesBackToTheHostAfterTheLastInnerPageCloses() {
    val page = InnerPage(isOpen = true)
    dispatcher.addHandler(page)

    page.isBackEnabled = false

    assertFalse(input.onBackKey(isReleased = false))
  }

  private class InnerPage(isOpen: Boolean) :
    NavigationEventHandler<NavigationEventInfo>(NavigationEventInfo.None, isOpen) {
    var backCount = 0

    override fun onBackCompleted() {
      backCount++
    }
  }
}
