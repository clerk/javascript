package expo.modules.clerk

import com.clerk.api.session.ReverificationConfig
import com.clerk.api.session.SessionVerification
import com.clerk.ui.reverification.ReverificationCancellationException
import com.clerk.ui.reverification.ReverificationResult
import kotlinx.coroutines.CancellationException

internal data class ClerkReverificationBridgeError(val code: String, val message: String)

internal fun clerkReverificationConfig(level: String?): ReverificationConfig {
    val verificationLevel = SessionVerification.Level.entries.firstOrNull {
        it.value == level && it != SessionVerification.Level.UNKNOWN
    } ?: SessionVerification.Level.SECOND_FACTOR
    // FAPI has already asked for reverification, and Custom needs a positive age.
    return ReverificationConfig.Custom(level = verificationLevel, afterMinutes = 1)
}

internal fun clerkReverificationPayload(result: ReverificationResult): Map<String, Any> {
    val passwordReset = result.passwordReset ?: return emptyMap()
    return mapOf(
        "passwordReset" to mapOf(
            "newPassword" to passwordReset.newPassword,
            "signOutOfOtherSessions" to passwordReset.signOutOfOtherSessions
        )
    )
}

internal fun clerkReverificationBridgeError(throwable: Throwable?): ClerkReverificationBridgeError = when (throwable) {
    is ReverificationCancellationException, is CancellationException -> ClerkReverificationBridgeError(
        "E_REVERIFICATION_CANCELLED",
        "The user closed reverification before verifying their identity."
    )
    else -> ClerkReverificationBridgeError(
        "E_REVERIFICATION_FAILED",
        throwable?.message ?: "Reverification failed."
    )
}
