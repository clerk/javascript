@file:OptIn(FrameworkIntegrationApi::class)

package expo.modules.clerk

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.clerk.api.Clerk
import com.clerk.api.ClerkConfigurationOptions
import com.clerk.api.FrameworkIntegrationApi
import com.clerk.api.network.model.client.Client
import com.clerk.api.network.model.error.firstMessage
import com.clerk.api.network.serialization.ClerkResult
import com.clerk.api.ui.ClerkColors
import com.clerk.api.ui.ClerkDesign
import com.clerk.api.ui.ClerkTheme
import com.clerk.ui.reverification.reverify
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

private const val TAG = "ClerkExpoModule"
private const val NATIVE_AUTH_FLOW_CHANGED_EVENT = "clerkNativeAuthFlowChanged"
private const val NATIVE_CLIENT_INVALIDATED_EVENT = "clerkNativeClientInvalidated"
private const val HOST_SDK_HEADER = "x-clerk-host-sdk"
private const val HOST_SDK_VERSION_HEADER = "x-clerk-host-sdk-version"
private const val HOST_SDK = "expo"

private fun debugLog(tag: String, message: String) {
    if (BuildConfig.DEBUG) {
        Log.d(tag, message)
    }
}

class ClerkExpoModule : Module() {
    private val coroutineScope = CoroutineScope(Dispatchers.Main)
    private var authFlowStateObserverJob: Job? = null
    private var configuredPublishableKey: String? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private var clientInvalidationObserverJob: Job? = null
    private var restoreCredentialSignOutObserverJob: Job? = null
    private val clientInvalidationTracker = ClerkClientInvalidationTracker(
        schedule = { flush -> mainHandler.post(flush) },
        emit = { sendEvent(NATIVE_CLIENT_INVALIDATED_EVENT, emptyMap<String, Any?>()) }
    )
    private var configuredProxyUrl: String? = null
    @Volatile private var updateRequiredViewEnabled = true

    private data class AuthFlowStateSnapshot(
        val isLoaded: Boolean,
        val isAuthFlowComplete: Boolean
    )

    override fun definition() = ModuleDefinition {
        Name("ClerkExpo")

        Events(NATIVE_AUTH_FLOW_CHANGED_EVENT, NATIVE_CLIENT_INVALIDATED_EVENT)

        Constant("bridgeVersion") { 2 }

        OnCreate {
            startAuthFlowStateObserver()
        }

        OnDestroy {
            authFlowStateObserverJob?.cancel()
            authFlowStateObserverJob = null
            clientInvalidationObserverJob?.cancel()
            clientInvalidationObserverJob = null
            restoreCredentialSignOutObserverJob?.cancel()
            restoreCredentialSignOutObserverJob = null
            mainHandler.removeCallbacksAndMessages(null)
        }

        AsyncFunction("configure") { pubKey: String, seedDeviceToken: String?, proxyUrl: String?, promise: Promise ->
            configure(pubKey, seedDeviceToken, proxyUrl, promise)
        }

        AsyncFunction("setUpdateRequiredViewEnabled") { enabled: Boolean ->
            updateRequiredViewEnabled = enabled
        }

        AsyncFunction("getDeviceToken") { promise: Promise ->
            getDeviceToken(promise)
        }

        AsyncFunction("setDeviceToken") { token: String?, expected: String?, promise: Promise ->
            setDeviceToken(token, expected, promise)
        }

        AsyncFunction("refreshClient") { promise: Promise ->
            refreshClient(promise)
        }

        AsyncFunction("reverify") { level: String?, promise: Promise ->
            reverify(level, promise)
        }

        AsyncFunction("getAuthFlowState") { promise: Promise ->
            promise.resolve(authFlowStatePayload())
        }
    }

    private val reactContext: Context?
        get() = appContext.reactContext

    private fun clerkConfigurationOptions(proxyUrl: String?): ClerkConfigurationOptions {
        val hostSdkVersion = BuildConfig.CLERK_EXPO_VERSION.trim()
        val customHeaders = buildMap {
            put(HOST_SDK_HEADER, HOST_SDK)
            if (hostSdkVersion.isNotEmpty()) {
                put(HOST_SDK_VERSION_HEADER, hostSdkVersion)
            }
        }

        // JS owns client state. The native foreground refresh races SSO completion and mints duplicate clients (#9217).
        val options = ClerkConfigurationOptions(proxyUrl = proxyUrl).withForegroundRefreshDisabled()
        return (if (updateRequiredViewEnabled) options else options.withUpdateRequiredViewDisabled())
            .withCustomHeaders(customHeaders)
    }

    private fun startAuthFlowStateObserver() {
        if (authFlowStateObserverJob != null) {
            return
        }

        authFlowStateObserverJob = coroutineScope.launch {
            combine(Clerk.isInitialized, Clerk.isAuthFlowCompleteFlow) { isLoaded, isAuthFlowComplete ->
                AuthFlowStateSnapshot(
                    isLoaded = isLoaded,
                    isAuthFlowComplete = isLoaded && isAuthFlowComplete
                )
            }
                .distinctUntilChanged()
                .collect { state ->
                    sendEvent(NATIVE_AUTH_FLOW_CHANGED_EVENT, authFlowStatePayload(state))
                }
        }
    }

    private fun authFlowStatePayload(
        state: AuthFlowStateSnapshot = AuthFlowStateSnapshot(
            isLoaded = Clerk.isInitialized.value,
            isAuthFlowComplete = Clerk.isInitialized.value && Clerk.isAuthFlowComplete
        )
    ): Map<String, Boolean> {
        return mapOf(
            "isLoaded" to state.isLoaded,
            "isAuthFlowComplete" to state.isAuthFlowComplete
        )
    }

    // MARK: - single-token client sync

    private fun configure(pubKey: String, seedDeviceToken: String?, proxyUrl: String?, promise: Promise) {
        val context = reactContext ?: run {
            promise.reject("E_CONFIGURE_FAILED", "React context is not available", null)
            return
        }

        coroutineScope.launch {
            try {
                val normalizedProxyUrl = proxyUrl?.trim()?.takeIf { it.isNotEmpty() }
                val activePublishableKey = configuredPublishableKey ?: Clerk.publishableKey
                val activeProxyUrl = configuredProxyUrl ?: Clerk.proxyUrl
                val didConfigure = when {
                    activePublishableKey == null -> {
                        Clerk.initialize(context, pubKey, clerkConfigurationOptions(normalizedProxyUrl))
                        true
                    }
                    activePublishableKey != pubKey || activeProxyUrl != normalizedProxyUrl -> {
                        Clerk.switchConfiguration(context, pubKey, clerkConfigurationOptions(normalizedProxyUrl))
                        true
                    }
                    else -> false
                }
                if (didConfigure) {
                    configuredPublishableKey = pubKey
                    configuredProxyUrl = normalizedProxyUrl
                    appContext.currentActivity?.let { Clerk.attachActivity(it) }
                    // Must follow initialize(), which resets customTheme.
                    loadThemeFromAssets(context)
                }

                val didAdoptSeed = adoptSeedDeviceTokenIfNeeded(seedDeviceToken)
                startClientInvalidationObserver()
                startRestoreCredentialSignOutObserver()
                if (didAdoptSeed) {
                    // An initialization refresh started before the seed was stored is fenced off by the token change.
                    launch {
                        val result = Clerk.refreshClient()
                        if (result is ClerkResult.Failure) {
                            debugLog(TAG, "configure - refresh after seed adoption failed: ${result.error}")
                        }
                        clientInvalidationTracker.observe(clientFingerprint())
                    }
                }
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("E_CONFIGURE_FAILED", "Failed to configure Clerk SDK: ${e.message}", e)
            }
        }
    }

    private suspend fun adoptSeedDeviceTokenIfNeeded(seedDeviceToken: String?): Boolean {
        val seed = seedDeviceToken?.trim()?.takeIf { it.isNotEmpty() } ?: return false
        return withContext(Dispatchers.IO) {
            Clerk.getDeviceToken() == null && Clerk.setDeviceToken(seed, null)
        }
    }

    private fun startClientInvalidationObserver() {
        clientInvalidationTracker.reset(clientFingerprint())
        if (clientInvalidationObserverJob != null) {
            return
        }

        clientInvalidationObserverJob = coroutineScope.launch {
            Clerk.clientFlow.collect { client ->
                clientInvalidationTracker.observe(clientFingerprint(client))
            }
        }
    }

    private fun startRestoreCredentialSignOutObserver() {
        if (restoreCredentialSignOutObserverJob != null) {
            return
        }

        // Collect on IO so RestoreCredentials.clear()'s synchronous file write and fsync never run
        // on the main thread, while UNDISPATCHED enters clear() before the next client emission.
        restoreCredentialSignOutObserverJob = coroutineScope.launch(Dispatchers.IO) {
            val signOutDetector = ClerkSignOutDetector()
            Clerk.clientFlow.collect { client ->
                if (signOutDetector.signedOut(client, System.currentTimeMillis())) {
                    launch(start = CoroutineStart.UNDISPATCHED) { clearRestoreCredential() }
                }
            }
        }
    }

    private fun clientFingerprint(client: Client? = Clerk.clientFlow.value): ClerkClientFingerprint {
        return ClerkClientFingerprint.from(client, currentDeviceToken())
    }

    private fun currentDeviceToken(): String? {
        return try {
            Clerk.getDeviceToken()
        } catch (e: Exception) {
            debugLog(TAG, "getDeviceToken failed: ${e.message}")
            null
        }
    }

    private fun isClerkConfigured(): Boolean = Clerk.publishableKey != null

    private fun getDeviceToken(promise: Promise) {
        if (!isClerkConfigured()) {
            promise.resolve(null)
            return
        }
        try {
            promise.resolve(Clerk.getDeviceToken())
        } catch (e: Exception) {
            promise.reject("E_GET_DEVICE_TOKEN_FAILED", e.message ?: "Unable to read the device token", e)
        }
    }

    private fun setDeviceToken(token: String?, expected: String?, promise: Promise) {
        coroutineScope.launch {
            try {
                val didSet = withContext(Dispatchers.IO) { Clerk.setDeviceToken(token, expected) }
                val fingerprint = clientFingerprint()
                if (didSet) {
                    clientInvalidationTracker.acknowledgeDeviceToken(fingerprint.deviceToken, fingerprint)
                } else {
                    clientInvalidationTracker.observe(fingerprint)
                }
                promise.resolve(didSet)
            } catch (e: Exception) {
                val error = clerkSetDeviceTokenBridgeError(e)
                promise.reject(error.code, error.message, e)
            }
        }
    }

    private fun refreshClient(promise: Promise) {
        if (!isClerkConfigured()) {
            promise.reject(
                "E_NOT_CONFIGURED",
                "Clerk must be configured before syncing client state.",
                null
            )
            return
        }

        coroutineScope.launch {
            try {
                val result = Clerk.refreshClient()
                clientInvalidationTracker.observe(clientFingerprint())
                when (result) {
                    is ClerkResult.Success -> promise.resolve(null)
                    is ClerkResult.Failure -> promise.reject(
                        "E_REFRESH_CLIENT_FAILED",
                        result.error?.firstMessage() ?: result.throwable?.message ?: "Client refresh failed",
                        result.throwable
                    )
                }
            } catch (e: Exception) {
                promise.reject("E_REFRESH_CLIENT_FAILED", e.message ?: "Client refresh failed", e)
            }
        }
    }

    private fun reverify(level: String?, promise: Promise) {
        if (!isClerkConfigured()) {
            promise.reject(
                "E_NOT_CONFIGURED",
                "Clerk must be configured before syncing client state.",
                null
            )
            return
        }

        coroutineScope.launch {
            val outcome = try {
                when (val result = Clerk.reverify(clerkReverificationConfig(level))) {
                    is ClerkResult.Success -> Result.success(clerkReverificationPayload(result.value))
                    is ClerkResult.Failure ->
                        Result.failure(result.throwable ?: IllegalStateException("Reverification failed."))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
            outcome
                .onSuccess { promise.resolve(it) }
                .onFailure {
                    val error = clerkReverificationBridgeError(it)
                    promise.reject(error.code, error.message, it)
                }
        }
    }

    private suspend fun clearRestoreCredential() {
        val result = Clerk.restoreCredentials.clear()
        if (result is ClerkResult.Failure) {
            val detail = result.error?.firstMessage() ?: result.throwable?.message ?: result.error
            debugLog(TAG, "Restore credential cleanup after a sign-out did not complete: $detail")
        }
    }

    // MARK: - Theme Loading

    private fun loadThemeFromAssets(context: Context) {
        try {
            val jsonString = context.assets
                .open("clerk_theme.json")
                .bufferedReader()
                .use { it.readText() }
            val json = JSONObject(jsonString)
            Clerk.customTheme = parseClerkTheme(json)
        } catch (e: java.io.FileNotFoundException) {
            // No theme file provided — use defaults
        } catch (e: Exception) {
            debugLog(TAG, "Failed to load clerk_theme.json: ${e.message}")
        }
    }

    private fun parseClerkTheme(json: JSONObject): ClerkTheme {
        val colors = json.optJSONObject("colors")?.let { parseColors(it) }
        val darkColors = json.optJSONObject("darkColors")?.let { parseColors(it) }
        val design = json.optJSONObject("design")?.let { parseDesign(it) }
        return ClerkTheme(
            colors = colors,
            darkColors = darkColors,
            design = design
        )
    }

    private fun parseColors(json: JSONObject): ClerkColors {
        return ClerkColors(
            primary = json.optStringColor("primary"),
            background = json.optStringColor("background"),
            input = json.optStringColor("input"),
            danger = json.optStringColor("danger"),
            success = json.optStringColor("success"),
            warning = json.optStringColor("warning"),
            foreground = json.optStringColor("foreground"),
            mutedForeground = json.optStringColor("mutedForeground"),
            primaryForeground = json.optStringColor("primaryForeground"),
            inputForeground = json.optStringColor("inputForeground"),
            neutral = json.optStringColor("neutral"),
            border = json.optStringColor("border"),
            ring = json.optStringColor("ring"),
            muted = json.optStringColor("muted"),
            shadow = json.optStringColor("shadow"),
            secondaryButtonBackground = json.optStringColor("secondaryButtonBackground"),
            secondaryButtonForeground = json.optStringColor("secondaryButtonForeground")
        )
    }

    private fun parseDesign(json: JSONObject): ClerkDesign {
        return if (json.has("borderRadius")) {
            ClerkDesign(borderRadius = json.getDouble("borderRadius").toFloat().dp)
        } else {
            ClerkDesign()
        }
    }

    private fun parseHexColor(hex: String): Color? {
        val cleaned = hex.removePrefix("#")
        return try {
            when (cleaned.length) {
                6 -> Color(android.graphics.Color.parseColor("#FF$cleaned"))
                // Theme JSON uses RRGGBBAA; Android parseColor expects AARRGGBB
                8 -> {
                    val rrggbb = cleaned.substring(0, 6)
                    val aa = cleaned.substring(6, 8)
                    Color(android.graphics.Color.parseColor("#$aa$rrggbb"))
                }
                else -> null
            }
        } catch (e: Exception) {
            null
        }
    }

    private fun JSONObject.optStringColor(key: String): Color? {
        if (!has(key) || isNull(key)) return null
        val value = optString(key)
        return parseHexColor(value)
    }
}
