import UIKit
import XCTest
@testable import ClerkExpo

final class ClerkNativeViewHostTests: XCTestCase {
  @MainActor
  func testConfigureNotificationDoesNotReplaceAttachedController() {
    let hostView = TestClerkNativeViewHost(appContext: nil)
    let controller = UIViewController()
    hostView.controller = controller
    let window = mountInWindow(hostView)
    let callsBeforeNotification = hostView.makeHostedControllerCallCount

    NotificationCenter.default.post(name: .clerkNativeSDKDidConfigure, object: nil)

    XCTAssertEqual(hostView.makeHostedControllerCallCount, callsBeforeNotification)
    XCTAssertTrue(controller.view.superview === hostView)
    unmount(hostView, from: window)
  }

  @MainActor
  func testConfigureNotificationAttachesControllerWhenInitiallyUnavailable() {
    let hostView = TestClerkNativeViewHost(appContext: nil)
    let window = mountInWindow(hostView)
    let callsBeforeConfiguration = hostView.makeHostedControllerCallCount
    let controller = UIViewController()
    hostView.controller = controller

    NotificationCenter.default.post(name: .clerkNativeSDKDidConfigure, object: nil)

    XCTAssertEqual(hostView.makeHostedControllerCallCount, callsBeforeConfiguration + 1)
    XCTAssertTrue(controller.view.superview === hostView)

    NotificationCenter.default.post(name: .clerkNativeSDKDidConfigure, object: nil)

    XCTAssertEqual(hostView.makeHostedControllerCallCount, callsBeforeConfiguration + 1)
    unmount(hostView, from: window)
  }

  @MainActor
  func testLeavingTheWindowRebuildsTheControllerByDefault() {
    let hostView = TestClerkNativeViewHost(appContext: nil)
    hostView.controller = UIViewController()
    let window = mountInWindow(hostView)
    let callsAfterMount = hostView.makeHostedControllerCallCount

    let secondWindow = moveToNewWindow(hostView)

    XCTAssertEqual(hostView.makeHostedControllerCallCount, callsAfterMount + 1)
    unmount(hostView, from: secondWindow)
    window.isHidden = true
  }

  @MainActor
  func testAKeptControllerSurvivesLeavingTheWindowAndJoinsTheNewParent() {
    let hostView = KeepingClerkNativeViewHost(appContext: nil)
    let controller = UIViewController()
    hostView.controller = controller
    let window = mountInWindow(hostView)
    let callsAfterMount = hostView.makeHostedControllerCallCount

    hostView.removeFromSuperview()
    XCTAssertNil(controller.parent)
    XCTAssertTrue(controller.view.superview === hostView)

    let secondWindow = mountInWindow(hostView)

    XCTAssertEqual(hostView.makeHostedControllerCallCount, callsAfterMount)
    XCTAssertTrue(controller.parent === secondWindow.rootViewController)
    XCTAssertTrue(controller.view.superview === hostView)
    unmount(hostView, from: secondWindow)
    window.isHidden = true
  }

  @MainActor
  func testAKeptControllerTakesNewPropsInPlace() {
    let hostView = KeepingClerkNativeViewHost(appContext: nil)
    hostView.controller = UIViewController()
    let window = mountInWindow(hostView)
    let callsAfterMount = hostView.makeHostedControllerCallCount

    hostView.setNeedsHostedViewUpdate()

    XCTAssertEqual(hostView.makeHostedControllerCallCount, callsAfterMount)
    XCTAssertEqual(hostView.inPlaceUpdateCount, 1)
    unmount(hostView, from: window)
  }

  @MainActor
  func testReplacingTheControllerRemovesTheOpenPages() {
    let hostView = TestCustomPageHost(appContext: nil)
    let window = mountInWindow(hostView)
    var events: [ClerkUserProfileCustomPageEvent] = []
    hostView.customPageState.setPageEventHandler { events.append($0) }
    hostView.customPageState.openPathsDidChange(["billing"])

    hostView.setCustomPages(#"[{"path":"billing","label":"Billing details","icon":"billing","placement":{"type":"sectionEnd","section":"profile"}}]"#)

    XCTAssertEqual(events, [.presented(path: "billing"), .removed(path: "billing")])
    unmount(hostView, from: window)
  }

  @MainActor
  func testAnOpenPageWhoseRowBecomesALinkPopsToTheRoot() {
    let hostView = TestCustomPageHost(appContext: nil)
    let window = mountInWindow(hostView)
    hostView.setCustomPages(#"[{"path":"billing","label":"Billing","icon":"billing","placement":{"type":"sectionEnd","section":"profile"}}]"#)
    var popToRootCount = 0
    hostView.customPageState.configureNavigation(navigateBack: {}, popToRoot: { popToRootCount += 1 }, push: { _ in })
    hostView.customPageState.openPathsDidChange(["billing"])

    hostView.setCustomPages(#"[{"path":"billing","label":"Billing","icon":"billing","placement":{"type":"sectionEnd","section":"profile"},"opensLink":true}]"#)

    XCTAssertEqual(popToRootCount, 1)
    unmount(hostView, from: window)
  }

  @MainActor
  func testAnOpenLinkPageSurvivesAnUnrelatedRowUpdate() {
    let hostView = InPlaceCustomPageHost(appContext: nil)
    let window = mountInWindow(hostView)
    var events: [ClerkUserProfileCustomPageEvent] = []
    hostView.customPageState.setPageEventHandler { events.append($0) }
    hostView.setCustomPages(#"[{"path":"billing","label":"Billing","icon":"billing","placement":{"type":"sectionEnd","section":"profile"}},{"path":"docs","label":"Docs","icon":"book","placement":{"type":"sectionEnd","section":"profile"},"opensLink":true}]"#)
    var popToRootCount = 0
    hostView.customPageState.configureNavigation(navigateBack: {}, popToRoot: { popToRootCount += 1 }, push: { _ in })
    hostView.customPageState.openPathsDidChange(["billing", "docs"])
    let inPlaceUpdatesBefore = hostView.inPlaceUpdateCount

    hostView.setCustomPages(#"[{"path":"billing","label":"Billing details","icon":"billing","placement":{"type":"sectionEnd","section":"profile"}},{"path":"docs","label":"Docs","icon":"book","placement":{"type":"sectionEnd","section":"profile"},"opensLink":true}]"#)

    XCTAssertEqual(popToRootCount, 0)
    XCTAssertEqual(hostView.inPlaceUpdateCount, inPlaceUpdatesBefore + 1)
    XCTAssertEqual(hostView.customPageState.stackedPaths, ["billing", "docs"])
    XCTAssertFalse(events.contains(.removed(path: "docs")))
    unmount(hostView, from: window)
  }

  @MainActor
  private func moveToNewWindow(_ hostView: UIView) -> UIWindow {
    hostView.removeFromSuperview()
    return mountInWindow(hostView)
  }

  @MainActor
  private func mountInWindow(_ hostView: UIView) -> UIWindow {
    let window = UIWindow(frame: UIScreen.main.bounds)
    let viewController = UIViewController()
    window.rootViewController = viewController
    viewController.view.addSubview(hostView)
    window.makeKeyAndVisible()
    return window
  }

  @MainActor
  private func unmount(_ hostView: UIView, from window: UIWindow) {
    hostView.removeFromSuperview()
    window.isHidden = true
  }
}

@MainActor
private final class TestClerkNativeViewHost: ClerkNativeViewHost {
  var controller: UIViewController?
  private(set) var makeHostedControllerCallCount = 0

  override func makeHostedController() -> UIViewController? {
    makeHostedControllerCallCount += 1
    return controller
  }
}

@MainActor
private final class KeepingClerkNativeViewHost: ClerkNativeViewHost {
  var controller: UIViewController?
  private(set) var makeHostedControllerCallCount = 0
  private(set) var inPlaceUpdateCount = 0

  override var keepsHostedControllerWhileDetached: Bool { true }

  override func makeHostedController() -> UIViewController? {
    makeHostedControllerCallCount += 1
    return controller
  }

  override func updateHostedControllerInPlace() -> Bool {
    inPlaceUpdateCount += 1
    return true
  }
}

@MainActor
private final class TestCustomPageHost: ClerkUserProfileCustomPageHost {
  override func makeHostedController() -> UIViewController? {
    UIViewController()
  }
}

@MainActor
private final class InPlaceCustomPageHost: ClerkUserProfileCustomPageHost {
  private(set) var inPlaceUpdateCount = 0

  override func makeHostedController() -> UIViewController? {
    UIViewController()
  }

  override func updateHostedControllerInPlace() -> Bool {
    inPlaceUpdateCount += 1
    return true
  }
}
