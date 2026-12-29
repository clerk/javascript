package expo.modules.clerk

import android.content.Context
import android.content.ContextWrapper
import android.os.Build
import android.view.KeyEvent
import android.view.View
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Recomposer
import androidx.compose.ui.platform.AndroidUiDispatcher
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
import androidx.core.view.ViewCompat
import androidx.lifecycle.ViewModelStoreOwner
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.lifecycle.setViewTreeViewModelStoreOwner
import androidx.lifecycle.viewmodel.compose.LocalViewModelStoreOwner
import androidx.navigationevent.NavigationEventDispatcher
import androidx.navigationevent.NavigationEventDispatcherOwner
import androidx.navigationevent.NavigationEventInput
import androidx.navigationevent.OnBackInvokedDefaultInput
import androidx.navigationevent.setViewTreeNavigationEventDispatcherOwner
import androidx.savedstate.compose.LocalSavedStateRegistryOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

abstract class ClerkComposeNativeViewHost(
  context: Context,
  appContext: AppContext,
  private val retainCompositionOnDetach: Boolean = false,
) : ExpoView(context, appContext) {
  protected val activity: ComponentActivity? = findActivity(context)

  private var recomposer: Recomposer? = null
  private var recomposerJob: Job? = null

  private val backKeyInput = ClerkBackKeyInput()
  private var backGestureInput: NavigationEventInput? = null
  private val backDispatcherOwner = object : NavigationEventDispatcherOwner {
    override val navigationEventDispatcher = NavigationEventDispatcher().apply { addInput(backKeyInput) }
  }

  private val composeView = ComposeView(context).also { view ->
    if (retainCompositionOnDetach) {
      // Native tab navigators detach inactive screens from the window. Keep the
      // composition alive until React actually destroys this Expo view so Clerk's
      // internal navigation back stack survives a tab switch.
      view.setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed)
    }
    activity?.let { act ->
      view.setViewTreeLifecycleOwner(act)
      view.setViewTreeViewModelStoreOwner(act)
      view.setViewTreeSavedStateRegistryOwner(act)
    }
    addView(view, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  init {
    // Fabric measures before window attach; without a parent composition context, ComposeView.onMeasure throws.
    startRecomposer()

    setViewTreeNavigationEventDispatcherOwner(backDispatcherOwner)
    // ReactActivity.onBackPressed sends back to JavaScript without asking the activity's back dispatcher,
    // so the key has to be handled before it reaches the activity.
    ViewCompat.addOnUnhandledKeyEventListener(this) { _, event -> onUnhandledKeyEvent(event) }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    addBackGestureInput()
    setupView()
  }

  override fun onDetachedFromWindow() {
    removeBackGestureInput()
    if (!retainCompositionOnDetach) {
      stopRecomposer()
    }
    onHostDetachedFromWindow()
    super.onDetachedFromWindow()
  }

  fun destroyHost() {
    composeView.disposeComposition()
    stopRecomposer()
    onHostDestroyed()
  }

  private fun onUnhandledKeyEvent(event: KeyEvent): Boolean =
    event.keyCode == KeyEvent.KEYCODE_BACK &&
      !isBeneathTransparentScreen() &&
      backKeyInput.onBackKey(isReleased = event.action == KeyEvent.ACTION_UP && !event.isCanceled)

  // react-native-screens keeps a screen attached beneath a transparent one, and hides it from accessibility.
  private fun isBeneathTransparentScreen(): Boolean =
    generateSequence(parent) { it.parent }
      .filterIsInstance<View>()
      .any { it.importantForAccessibility == View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS }

  private fun addBackGestureInput() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
    val invokedDispatcher = findOnBackInvokedDispatcher() ?: return
    backGestureInput = OnBackInvokedDefaultInput(invokedDispatcher).also {
      backDispatcherOwner.navigationEventDispatcher.addInput(it)
    }
  }

  private fun removeBackGestureInput() {
    backGestureInput?.let { backDispatcherOwner.navigationEventDispatcher.removeInput(it) }
    backGestureInput = null
  }

  private fun startRecomposer() {
    if (activity == null || recomposerJob?.isActive == true) return

    // Navigation can detach and later reattach the same host, so a reattached ComposeView needs a fresh recomposer.
    val recomposerContext = AndroidUiDispatcher.Main
    val newRecomposer = Recomposer(recomposerContext)
    recomposer = newRecomposer
    composeView.setParentCompositionContext(newRecomposer)
    recomposerJob = CoroutineScope(recomposerContext).launch {
      newRecomposer.runRecomposeAndApplyChanges()
    }
  }

  private fun stopRecomposer() {
    recomposer?.cancel()
    recomposerJob?.cancel()
    recomposer = null
    recomposerJob = null
  }

  fun setupView() {
    startRecomposer()
    composeView.setContent {
      val viewModelStoreOwner = localViewModelStoreOwner()

      if (activity != null && viewModelStoreOwner != null) {
        CompositionLocalProvider(
          LocalViewModelStoreOwner provides viewModelStoreOwner,
          LocalLifecycleOwner provides activity,
          LocalSavedStateRegistryOwner provides activity,
        ) {
          Content()
        }
      } else {
        Content()
      }
    }
  }

  protected open fun localViewModelStoreOwner(): ViewModelStoreOwner? = activity

  protected open fun onHostDetachedFromWindow() {}

  protected open fun onHostDestroyed() {}

  protected fun layoutAndroidViewHandler(view: View) {
    view.post {
      val holder = view.parent as? View ?: return@post
      val handler = holder.parent as? View ?: return@post
      val owner = handler.parent as? View ?: return@post

      // AndroidView's handler can enter the hierarchy after its Compose owner was laid out.
      handler.measure(
        View.MeasureSpec.makeMeasureSpec(owner.width, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(owner.height, View.MeasureSpec.EXACTLY),
      )
      handler.layout(0, 0, owner.width, owner.height)
    }
  }

  @Composable
  protected abstract fun Content()

  companion object {
    fun findActivity(context: Context): ComponentActivity? {
      var ctx: Context? = context
      while (ctx != null) {
        if (ctx is ComponentActivity) return ctx
        ctx = (ctx as? ContextWrapper)?.baseContext
      }
      return null
    }
  }
}
