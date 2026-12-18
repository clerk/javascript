import ClerkKit
import Observation
import os
import UIKit
import XCTest
@testable import ClerkExpo

final class ClerkAuthNativeViewMetadataTests: XCTestCase {
  func testMetadataStateConvertsBridgedValuesToJSON() {
    let state = ClerkInlineAuthMetadataState()

    XCTAssertNil(state.unsafeMetadata)

    state.setUnsafeMetadata([
      "referralCode": "SPRING26",
      "termsVersion": NSNumber(value: 3),
      "marketingOptIn": NSNumber(value: true),
      "tags": ["beta", "ios"] as NSArray,
      "address": ["city": "Lisbon"] as NSDictionary,
      "middleName": NSNull(),
    ])
    XCTAssertEqual(
      state.unsafeMetadata,
      [
        "referralCode": "SPRING26",
        "termsVersion": 3,
        "marketingOptIn": true,
        "tags": ["beta", "ios"],
        "address": ["city": "Lisbon"],
        "middleName": nil,
      ]
    )

    state.setUnsafeMetadata(nil)
    XCTAssertNil(state.unsafeMetadata)
  }

  func testMetadataStateSuppressesRedundantNotifications() {
    let state = ClerkInlineAuthMetadataState()
    let didChange = OSAllocatedUnfairLock(initialState: false)

    state.setUnsafeMetadata(["referralCode": "SPRING26"])

    withObservationTracking {
      _ = state.unsafeMetadata
    } onChange: {
      didChange.withLock { $0 = true }
    }

    state.setUnsafeMetadata(["referralCode": "SPRING26"])
    XCTAssertFalse(didChange.withLock { $0 })

    state.setUnsafeMetadata(["referralCode": "SUMMER26"])
    XCTAssertTrue(didChange.withLock { $0 })
  }

  @MainActor
  func testUpdatingUnsafeMetadataDoesNotRecreateHostedController() {
    let authView = TestClerkAuthNativeView(appContext: nil)
    let window = UIWindow(frame: UIScreen.main.bounds)
    let viewController = UIViewController()
    window.rootViewController = viewController
    viewController.view.addSubview(authView)
    window.makeKeyAndVisible()

    let initialCallCount = authView.makeHostedControllerCallCount
    XCTAssertEqual(initialCallCount, 1)

    authView.setUnsafeMetadata(["referralCode": "SPRING26"])
    XCTAssertEqual(authView.metadataState.unsafeMetadata, ["referralCode": "SPRING26"])
    XCTAssertEqual(authView.makeHostedControllerCallCount, initialCallCount)

    authView.setUnsafeMetadata(nil)
    XCTAssertNil(authView.metadataState.unsafeMetadata)
    XCTAssertEqual(authView.makeHostedControllerCallCount, initialCallCount)

    authView.removeFromSuperview()
    window.isHidden = true
  }
}

@MainActor
private final class TestClerkAuthNativeView: ClerkAuthNativeView {
  let controller = UIViewController()
  private(set) var makeHostedControllerCallCount = 0

  override func makeHostedController() -> UIViewController? {
    makeHostedControllerCallCount += 1
    return controller
  }
}
