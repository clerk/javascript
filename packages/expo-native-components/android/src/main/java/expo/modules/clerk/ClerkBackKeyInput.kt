package expo.modules.clerk

import androidx.navigationevent.NavigationEventInput

internal class ClerkBackKeyInput : NavigationEventInput() {
  private var canGoBack = false

  override fun onHasEnabledHandlersChanged(hasEnabledHandlers: Boolean) {
    canGoBack = hasEnabledHandlers
  }

  fun onBackKey(isReleased: Boolean): Boolean {
    if (!canGoBack) return false
    if (isReleased) dispatchOnBackCompleted()
    return true
  }
}
