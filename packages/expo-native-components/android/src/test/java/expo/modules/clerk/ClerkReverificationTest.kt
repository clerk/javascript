package expo.modules.clerk

import com.clerk.api.session.ReverificationConfig
import com.clerk.api.session.SessionVerification
import com.clerk.ui.reverification.ReverificationResult
import kotlinx.coroutines.CancellationException
import org.junit.Assert.assertEquals
import org.junit.Test

class ClerkReverificationTest {
    @Test
    fun configUsesTheRequestedLevel() {
        assertEquals(custom(SessionVerification.Level.FIRST_FACTOR), clerkReverificationConfig("first_factor"))
        assertEquals(custom(SessionVerification.Level.SECOND_FACTOR), clerkReverificationConfig("second_factor"))
        assertEquals(custom(SessionVerification.Level.MULTI_FACTOR), clerkReverificationConfig("multi_factor"))
    }

    @Test
    fun configAsksForASecondFactorWithoutAKnownLevel() {
        assertEquals(custom(SessionVerification.Level.SECOND_FACTOR), clerkReverificationConfig(null))
        assertEquals(custom(SessionVerification.Level.SECOND_FACTOR), clerkReverificationConfig("unknown"))
        assertEquals(custom(SessionVerification.Level.SECOND_FACTOR), clerkReverificationConfig("quadruple_factor"))
    }

    @Test
    fun verifyingWithoutAResetReportsNoPasswordReset() {
        assertEquals(emptyMap<String, Any>(), clerkReverificationPayload(ReverificationResult()))
    }

    @Test
    fun aPasswordResetReachesJavaScript() {
        assertEquals(
            mapOf("passwordReset" to mapOf("newPassword" to "new-password", "signOutOfOtherSessions" to true)),
            clerkReverificationPayload(
                ReverificationResult(ReverificationResult.PasswordReset("new-password", signOutOfOtherSessions = true))
            )
        )
    }

    @Test
    fun cancelledCoroutineRejectsAsCancelled() {
        assertEquals("E_REVERIFICATION_CANCELLED", clerkReverificationBridgeError(CancellationException()).code)
    }

    @Test
    fun otherFailuresKeepTheirMessage() {
        assertEquals(
            ClerkReverificationBridgeError("E_REVERIFICATION_FAILED", "No activity"),
            clerkReverificationBridgeError(IllegalStateException("No activity"))
        )
    }

    private fun custom(level: SessionVerification.Level) = ReverificationConfig.Custom(level = level, afterMinutes = 1)
}
