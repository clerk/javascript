import UIKit
import XCTest
@testable import ClerkExpo

final class ClerkReactContentContainerViewTests: XCTestCase {
  @MainActor
  func testContainerOnScreenKeepsContentFromNewOffscreenContainer() {
    let content = UIView()
    let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 400, height: 800))
    let onScreen = ClerkReactContentContainerView(contentView: content)
    window.addSubview(onScreen)

    let offScreen = ClerkReactContentContainerView(contentView: content)

    XCTAssertTrue(onScreen.ownsContent)
    XCTAssertFalse(offScreen.ownsContent)
  }

  @MainActor
  func testContainerTakesContentWhenItMovesOnScreen() {
    let content = UIView()
    let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 400, height: 800))
    let first = ClerkReactContentContainerView(contentView: content)
    window.addSubview(first)
    let second = ClerkReactContentContainerView(contentView: content)

    window.addSubview(second)
    first.removeFromSuperview()

    XCTAssertTrue(second.ownsContent)
    XCTAssertFalse(first.ownsContent)
  }

  @MainActor
  func testUpdatingAnOnScreenContainerKeepsContentWithTheNewerOnScreenOwner() {
    let content = UIView()
    let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 400, height: 800))
    let first = ClerkReactContentContainerView(contentView: content)
    window.addSubview(first)
    let second = ClerkReactContentContainerView(contentView: content)
    window.addSubview(second)

    first.setContentView(content)

    XCTAssertTrue(second.ownsContent)
    XCTAssertFalse(first.ownsContent)
  }

  @MainActor
  func testContainerLeavingScreenHandsContentToAnotherOnScreen() {
    let content = UIView()
    let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 400, height: 800))
    let remaining = ClerkReactContentContainerView(contentView: content)
    window.addSubview(remaining)
    let leaving = ClerkReactContentContainerView(contentView: content)
    window.addSubview(leaving)

    leaving.removeFromSuperview()

    XCTAssertTrue(remaining.ownsContent)
  }

  @MainActor
  func testOnlyTheOwnerReportsItsSize() {
    let content = UIView()
    let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 400, height: 800))
    let owner = ClerkReactContentContainerView(contentView: content)
    owner.frame = CGRect(x: 0, y: 0, width: 300, height: 500)
    window.addSubview(owner)
    let other = ClerkReactContentContainerView(contentView: content)
    other.frame = CGRect(x: 0, y: 0, width: 100, height: 200)
    var ownerSizes: [CGSize] = []
    var otherSizes: [CGSize] = []
    owner.onResize = { ownerSizes.append($0) }
    other.onResize = { otherSizes.append($0) }

    owner.layoutSubviews()
    other.layoutSubviews()

    XCTAssertEqual(ownerSizes, [CGSize(width: 300, height: 500)])
    XCTAssertEqual(otherSizes, [])
    XCTAssertEqual(content.frame, owner.bounds)
  }

  @MainActor
  func testContainerReportsEachMoveOnAndOffScreenOnce() {
    let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 400, height: 800))
    let container = ClerkReactContentContainerView(contentView: UIView())
    var changes: [Bool] = []
    container.onScreenChange = { changes.append($0) }

    window.addSubview(container)
    container.removeFromSuperview()
    container.removeFromSuperview()

    XCTAssertEqual(changes, [true, false])
  }

  @MainActor
  func testContainerOutsideAReactRootAttachesItsOwnTouchHandler() {
    let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 400, height: 800))
    let container = ClerkReactContentContainerView(contentView: UIView(), touchHandlers: .fake)

    window.addSubview(container)

    XCTAssertTrue(container.ownTouchHandler is FakeTouchHandler)
    XCTAssertTrue(container.gestureRecognizers?.contains { $0 === container.ownTouchHandler } == true)
  }

  @MainActor
  func testContainerUnderAReactRootLeavesTouchesToIt() {
    let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 400, height: 800))
    let reactRoot = UIView()
    reactRoot.addGestureRecognizer(FakeTouchHandler())
    window.addSubview(reactRoot)
    let container = ClerkReactContentContainerView(contentView: UIView(), touchHandlers: .fake)

    reactRoot.addSubview(container)

    XCTAssertNil(container.ownTouchHandler)
    XCTAssertTrue(container.gestureRecognizers?.isEmpty ?? true)
  }

  @MainActor
  func testContainerMovingUnderAReactRootRemovesItsOwnTouchHandler() {
    let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 400, height: 800))
    let reactRoot = UIView()
    reactRoot.addGestureRecognizer(FakeTouchHandler())
    window.addSubview(reactRoot)
    let container = ClerkReactContentContainerView(contentView: UIView(), touchHandlers: .fake)
    window.addSubview(container)

    container.removeFromSuperview()
    reactRoot.addSubview(container)

    XCTAssertNil(container.ownTouchHandler)
    XCTAssertTrue(container.gestureRecognizers?.isEmpty ?? true)
  }
}

private final class FakeTouchHandler: UIGestureRecognizer {}

@MainActor
private extension ClerkReactTouchHandlers {
  static let fake = ClerkReactTouchHandlers(
    isTouchHandler: { $0 is FakeTouchHandler },
    attach: { view in
      let handler = FakeTouchHandler()
      view.addGestureRecognizer(handler)
      return handler
    },
    detach: { handler, view in view.removeGestureRecognizer(handler) }
  )
}
