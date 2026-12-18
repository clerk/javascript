import ClerkKit
import ClerkKitUI
import XCTest
@testable import ClerkExpo

final class ClerkReverificationTests: XCTestCase {
  func testConfigUsesTheRequestedLevel() {
    XCTAssertEqual(clerkReverificationConfig(level: "first_factor"), .custom(level: .firstFactor, afterMinutes: 1))
    XCTAssertEqual(clerkReverificationConfig(level: "second_factor"), .custom(level: .secondFactor, afterMinutes: 1))
    XCTAssertEqual(clerkReverificationConfig(level: "multi_factor"), .custom(level: .multiFactor, afterMinutes: 1))
  }

  func testConfigAsksForASecondFactorWithoutAKnownLevel() {
    XCTAssertEqual(clerkReverificationConfig(level: nil), .custom(level: .secondFactor, afterMinutes: 1))
    XCTAssertEqual(clerkReverificationConfig(level: "quadruple_factor"), .custom(level: .secondFactor, afterMinutes: 1))
  }

  func testVerifyingWithoutAResetReportsNoPasswordReset() {
    XCTAssertTrue(clerkReverificationPayload(ReverificationResult()).isEmpty)
  }

  func testAPasswordResetReachesJavaScript() {
    let payload = clerkReverificationPayload(
      ReverificationResult(passwordReset: .init(newPassword: "new-password", signOutOfOtherSessions: true))
    )
    let passwordReset = payload["passwordReset"] as? [String: Any]
    XCTAssertEqual(passwordReset?["newPassword"] as? String, "new-password")
    XCTAssertEqual(passwordReset?["signOutOfOtherSessions"] as? Bool, true)
  }

  func testClosingTheSheetRejectsAsCancelled() {
    XCTAssertEqual(clerkReverificationErrorDescriptor(ReverificationCancelledError()).code, "E_REVERIFICATION_CANCELLED")
    XCTAssertEqual(clerkReverificationErrorDescriptor(CancellationError()).code, "E_REVERIFICATION_CANCELLED")
  }

  func testOtherFailuresKeepTheirMessage() {
    XCTAssertEqual(
      clerkReverificationErrorDescriptor(ClerkClientSyncError.notConfigured),
      .init(code: "E_NOT_CONFIGURED", message: ClerkClientSyncError.notConfigured.localizedDescription)
    )
    let failure = NSError(domain: "test", code: 1, userInfo: [NSLocalizedDescriptionKey: "No window"])
    XCTAssertEqual(
      clerkReverificationErrorDescriptor(failure),
      .init(code: "E_REVERIFICATION_FAILED", message: "No window")
    )
  }
}
