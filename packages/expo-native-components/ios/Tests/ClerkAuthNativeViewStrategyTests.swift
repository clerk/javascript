import ClerkKit
import Observation
import os
import UIKit
import XCTest
@testable import ClerkExpo

final class ClerkAuthNativeViewStrategyTests: XCTestCase {
  func testStrategyStateResolvesKnownStrategiesAndNormalizesUnknownValues() {
    let state = ClerkInlineAuthStrategyState()

    XCTAssertNil(state.preferredEmailStrategy)

    state.setPreferredEmailStrategy("email_code")
    XCTAssertEqual(state.preferredEmailStrategy, .emailCode)

    state.setPreferredEmailStrategy("email_link")
    XCTAssertEqual(state.preferredEmailStrategy, .emailLink)

    state.setPreferredEmailStrategy("password")
    XCTAssertNil(state.preferredEmailStrategy)

    state.setPreferredEmailStrategy(nil)
    XCTAssertNil(state.preferredEmailStrategy)
  }

  func testStrategyStateSuppressesRedundantNotifications() {
    let state = ClerkInlineAuthStrategyState()
    let didChange = OSAllocatedUnfairLock(initialState: false)

    withObservationTracking {
      _ = state.preferredEmailStrategy
    } onChange: {
      didChange.withLock { $0 = true }
    }

    state.setPreferredEmailStrategy("unsupported")
    XCTAssertFalse(didChange.withLock { $0 })

    state.setPreferredEmailStrategy(nil)
    XCTAssertFalse(didChange.withLock { $0 })

    state.setPreferredEmailStrategy("email_code")
    XCTAssertTrue(didChange.withLock { $0 })

    didChange.withLock { $0 = false }
    withObservationTracking {
      _ = state.preferredEmailStrategy
    } onChange: {
      didChange.withLock { $0 = true }
    }

    state.setPreferredEmailStrategy("email_code")
    XCTAssertFalse(didChange.withLock { $0 })
  }

  @MainActor
  func testUpdatingPreferredEmailStrategyDoesNotRecreateHostedController() {
    let authView = TestClerkAuthNativeView(appContext: nil)
    let window = UIWindow(frame: UIScreen.main.bounds)
    let viewController = UIViewController()
    window.rootViewController = viewController
    viewController.view.addSubview(authView)
    window.makeKeyAndVisible()

    let initialCallCount = authView.makeHostedControllerCallCount
    XCTAssertEqual(initialCallCount, 1)

    authView.setPreferredEmailStrategy("email_code")
    XCTAssertEqual(authView.strategyState.preferredEmailStrategy, .emailCode)
    XCTAssertEqual(authView.makeHostedControllerCallCount, initialCallCount)

    authView.setPreferredEmailStrategy("email_link")
    XCTAssertEqual(authView.strategyState.preferredEmailStrategy, .emailLink)
    XCTAssertEqual(authView.makeHostedControllerCallCount, initialCallCount)

    authView.setPreferredEmailStrategy(nil)
    XCTAssertNil(authView.strategyState.preferredEmailStrategy)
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
