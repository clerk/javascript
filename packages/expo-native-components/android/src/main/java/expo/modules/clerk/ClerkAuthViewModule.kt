@file:OptIn(FrameworkIntegrationApi::class)

package expo.modules.clerk

import android.content.Context
import android.util.Log
import android.view.View
import android.view.ViewGroup
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.ViewModelStoreOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.clerk.api.Clerk
import com.clerk.api.FrameworkIntegrationApi
import com.clerk.api.auth.types.Strategy
import com.clerk.api.ui.ClerkDesign
import com.clerk.api.ui.ClerkTheme
import com.clerk.ui.auth.AuthMode
import com.clerk.ui.auth.AuthView
import com.clerk.ui.navigation.ClerkHostBackActionProvider
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.viewevent.EventDispatcher
import kotlinx.serialization.json.JsonNull

private const val TAG = "ClerkAuthViewModule"

private fun debugLog(tag: String, message: String) {
  if (BuildConfig.DEBUG) {
    Log.d(tag, message)
  }
}

class ClerkAuthNativeView(context: Context, appContext: AppContext) : ClerkComposeNativeViewHost(context, appContext) {
  var isDismissible: Boolean by mutableStateOf(true)
  var preferredEmailStrategy: String? by mutableStateOf(null)
  var unsafeMetadata: Map<String, Any>? by mutableStateOf(null)
  var persistIdentifiers: Boolean by mutableStateOf(true)
  var logoMaxHeight: Float? by mutableStateOf(null)
  var mode: String? by mutableStateOf(null)
  private var logoViewState by mutableStateOf<View?>(null)
  val logoView: View?
    get() = logoViewState
  var hostBackButton: Boolean by mutableStateOf(false)
  var enableRestoreCredentials: Boolean by mutableStateOf(false)

  private var logoWidth by mutableIntStateOf(0)
  private var logoHeight by mutableIntStateOf(0)
  private val logoLayoutListener =
    View.OnLayoutChangeListener { view, left, top, right, bottom, _, _, _, _ ->
      val width = right - left
      val height = bottom - top
      if (view === logoView && (width != logoWidth || height != logoHeight)) {
        logoWidth = width
        logoHeight = height
        setupView()
      }
    }

  private val onAuthEvent by EventDispatcher()
  private val onHostBack by EventDispatcher()

  init {
    // At cold start, ClerkExpoModule.configure() may run before React's
    // host-resume sync, so this view's construction is a reliable second hook.
    activity?.let { Clerk.attachActivity(it) }
  }

  // Per-view ViewModelStoreOwner so the AuthView's ViewModels (including its
  // navigation state) are scoped to THIS view instance, not the activity.
  // Without this, the AuthView's navigation persists across mount/unmount
  // cycles within the same activity, leaving the user stuck on whatever screen
  // (e.g. "Get help") was last navigated to before sign-out.
  private val viewModelStoreOwner = object : ViewModelStoreOwner {
    private val store = ViewModelStore()
    override val viewModelStore: ViewModelStore = store
  }

  private var dismissalEventSent: Boolean = false

  override fun localViewModelStoreOwner(): ViewModelStoreOwner = viewModelStoreOwner

  override fun onHostDetachedFromWindow() {
    // Clear our per-view ViewModelStore so any AuthView ViewModels are GC'd.
    viewModelStoreOwner.viewModelStore.clear()
    // Reset so a detached-then-reattached view can emit dismissed again.
    dismissalEventSent = false
  }

  @Composable
  override fun Content() {
    debugLog(TAG, "setupView - mode: $mode, isDismissible: $isDismissible, hostBackButton: $hostBackButton, activity: $activity")

    if (hostBackButton) {
      ClerkHostBackActionProvider(onHostBack = { onHostBack(mapOf()) }) { AuthContent() }
    } else {
      AuthContent()
    }
  }

  @Composable
  private fun AuthContent() {
    // An AuthView composed before Clerk has loaded the environment renders no
    // form and never recovers, so recreate it once loaded.
    val isInitialized by Clerk.isInitialized.collectAsStateWithLifecycle()
    key(isInitialized) {
      AuthContentBody()
    }
  }

  @Composable
  private fun AuthContentBody() {
    AuthView(
      modifier = Modifier.fillMaxSize(),
      clerkTheme = authTheme(),
      logo = logoView?.let { view ->
        { ReactLogoView(view = view, width = logoWidth, height = logoHeight) }
      },
      mode = authMode(mode),
      preferredEmailStrategy = emailStrategy(preferredEmailStrategy),
      unsafeMetadata = unsafeMetadata,
      persistIdentifiers = persistIdentifiers,
      isDismissible = isDismissible,
      enableRestoreCredentials = enableRestoreCredentials,
      onDismiss = ::sendDismissEvent,
      onAuthComplete = {
        sendDismissEvent()
      },
    )
  }

  fun setLogoView(view: View) {
    if (logoViewState === view) return
    logoViewState?.removeOnLayoutChangeListener(logoLayoutListener)
    logoViewState = view
    logoWidth = view.width
    logoHeight = view.height
    view.addOnLayoutChangeListener(logoLayoutListener)
    setupView()
  }

  fun removeLogoView(view: View) {
    if (logoViewState !== view) return
    view.removeOnLayoutChangeListener(logoLayoutListener)
    logoViewState = null
    logoWidth = 0
    logoHeight = 0
    setupView()
  }

  private fun authTheme(): ClerkTheme? {
    val maxHeight = logoMaxHeight ?: return Clerk.customTheme
    val theme = Clerk.customTheme ?: ClerkTheme()
    val design = theme.design ?: ClerkDesign()
    return theme.copy(design = design.copy(logoMaxHeight = maxHeight.dp))
  }

  private fun sendEvent(type: String) {
    onAuthEvent(mapOf("type" to type))
  }

  private fun sendDismissEvent() {
    if (dismissalEventSent) return
    dismissalEventSent = true
    sendEvent("dismissed")
  }

  private fun authMode(mode: String?): AuthMode = when (mode) {
    "signIn" -> AuthMode.SignIn
    "signUp" -> AuthMode.SignUp
    else -> AuthMode.SignInOrUp
  }

  private fun emailStrategy(strategy: String?): Strategy? =
    listOf(Strategy.EmailCode, Strategy.EmailLink).firstOrNull { it.value == strategy }
}

@Composable
private fun ReactLogoView(view: View, width: Int, height: Int) {
  val density = LocalDensity.current
  val modifier =
    if (width > 0 && height > 0) {
      with(density) { Modifier.size(width.toDp(), height.toDp()) }
    } else {
      Modifier.wrapContentSize()
    }

  AndroidView(
    modifier = modifier,
    factory = {
      (view.parent as? ViewGroup)?.removeView(view)
      view
    },
  )
}

class ClerkAuthViewModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ClerkAuthView")

    View(ClerkAuthNativeView::class) {
      Events("onAuthEvent", "onHostBack")

      GroupView<ClerkAuthNativeView> {
        AddChildView<View> { parent, child, _ ->
          parent.setLogoView(child)
        }
        GetChildCount { parent ->
          if (parent.logoView == null) 0 else 1
        }
        GetChildViewAt<View> { parent, index ->
          if (index == 0) parent.logoView else null
        }
        RemoveChildView<View> { parent, child ->
          parent.removeLogoView(child)
        }
        RemoveChildViewAt { parent, index ->
          if (index == 0) {
            parent.logoView?.let(parent::removeLogoView)
          }
        }
      }

      Prop("mode") { view: ClerkAuthNativeView, mode: String? ->
        view.mode = mode
      }

      Prop("isDismissible") { view: ClerkAuthNativeView, isDismissible: Boolean ->
        view.isDismissible = isDismissible
      }

      Prop("preferredEmailStrategy") { view: ClerkAuthNativeView, preferredEmailStrategy: String? ->
        view.preferredEmailStrategy = preferredEmailStrategy
      }

      Prop("unsafeMetadata") { view: ClerkAuthNativeView, unsafeMetadata: Map<String, Any?>? ->
        view.unsafeMetadata = unsafeMetadata?.mapValues { (_, value) -> value ?: JsonNull }
      }

      Prop("persistIdentifiers") { view: ClerkAuthNativeView, persistIdentifiers: Boolean? ->
        view.persistIdentifiers = persistIdentifiers ?: true
      }

      Prop("logoMaxHeight") { view: ClerkAuthNativeView, logoMaxHeight: Float? ->
        view.logoMaxHeight = logoMaxHeight
      }

      Prop("hostBackButton") { view: ClerkAuthNativeView, hostBackButton: Boolean ->
        view.hostBackButton = hostBackButton
      }

      Prop("enableRestoreCredentials") { view: ClerkAuthNativeView, enableRestoreCredentials: Boolean? ->
        view.enableRestoreCredentials = enableRestoreCredentials ?: false
      }

      OnViewDidUpdateProps { view: ClerkAuthNativeView ->
        view.setupView()
      }
    }
  }
}
