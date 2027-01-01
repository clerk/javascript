import ClerkKit
import ClerkKitUI

struct ClerkReverificationErrorDescriptor: Equatable {
  let code: String
  let message: String
}

func clerkReverificationConfig(level: String?) -> ReverificationConfig {
  let verificationLevel: SessionVerification.Level =
    switch level.map(SessionVerification.Level.init(rawValue:)) {
    case .firstFactor: .firstFactor
    case .multiFactor: .multiFactor
    default: .secondFactor
    }
  // FAPI has already asked for reverification, and `.custom` needs a positive age.
  return .custom(level: verificationLevel, afterMinutes: 1)
}

func clerkReverificationPayload(_ result: ReverificationResult) -> [String: Any] {
  guard let passwordReset = result.passwordReset else { return [:] }
  return [
    "passwordReset": [
      "newPassword": passwordReset.newPassword,
      "signOutOfOtherSessions": passwordReset.signOutOfOtherSessions,
    ],
  ]
}

func clerkReverificationErrorDescriptor(_ error: Error) -> ClerkReverificationErrorDescriptor {
  switch error {
  case is ReverificationCancelledError, is CancellationError:
    return .init(
      code: "E_REVERIFICATION_CANCELLED",
      message: "The user closed reverification before verifying their identity."
    )
  case ClerkClientSyncError.notConfigured:
    return .init(code: "E_NOT_CONFIGURED", message: error.localizedDescription)
  default:
    return .init(code: "E_REVERIFICATION_FAILED", message: error.localizedDescription)
  }
}
