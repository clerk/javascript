@testable import ClerkExpo
@testable import ClerkKitUI
import UIKit
import XCTest

final class ClerkUserProfileCustomPageStateTests: XCTestCase {
  @MainActor
  func testOpeningARoutePresentsItsPageOnce() {
    let (state, events) = makeState()

    state.openPathsDidChange(["billing"])
    state.openPathsDidChange(["billing"])

    XCTAssertEqual(events.recorded, [.presented(path: "billing")])
  }

  @MainActor
  func testACoveredPageStaysPresentedWhileOffScreen() {
    let (state, events) = makeState()
    state.openPathsDidChange(["billing"])
    state.pageDidMoveOnScreen(path: "billing")

    state.openPathsDidChange(["billing", "invoices"])
    state.pageDidMoveOffScreen(path: "billing")

    XCTAssertEqual(events.recorded, [.presented(path: "billing"), .presented(path: "invoices")])
    XCTAssertEqual(state.stackedPaths, ["billing", "invoices"])
  }

  @MainActor
  func testAClosedPageIsRemovedOnceItLeavesTheScreen() {
    let (state, events) = makeState()
    state.openPathsDidChange(["billing", "invoices"])
    state.pageDidMoveOnScreen(path: "invoices")

    state.openPathsDidChange(["billing"])
    XCTAssertEqual(events.recorded.last, .presented(path: "invoices"))

    state.pageDidMoveOffScreen(path: "invoices")
    XCTAssertEqual(events.recorded.last, .removed(path: "invoices"))
  }

  @MainActor
  func testAClosedPageThatIsNotOnScreenIsRemovedRightAway() {
    let (state, events) = makeState()
    state.openPathsDidChange(["billing", "invoices"])

    state.openPathsDidChange([])

    let removals = events.recorded.suffix(2)
    XCTAssertEqual(removals.count, 2)
    XCTAssertTrue(removals.contains(.removed(path: "billing")))
    XCTAssertTrue(removals.contains(.removed(path: "invoices")))
    XCTAssertTrue(state.stackedPaths.isEmpty)
  }

  @MainActor
  func testAPageWaitsForEveryCopyOnScreenToLeave() {
    let (state, events) = makeState()
    state.openPathsDidChange(["billing"])
    state.pageDidMoveOnScreen(path: "billing")
    state.pageDidMoveOnScreen(path: "billing")
    state.openPathsDidChange([])

    state.pageDidMoveOffScreen(path: "billing")
    XCTAssertEqual(events.recorded, [.presented(path: "billing")])

    state.pageDidMoveOffScreen(path: "billing")
    XCTAssertEqual(events.recorded, [.presented(path: "billing"), .removed(path: "billing")])
  }

  @MainActor
  func testReopeningAPageBeforeItLeavesTheScreenKeepsItPresented() {
    let (state, events) = makeState()
    state.openPathsDidChange(["invoices"])
    state.pageDidMoveOnScreen(path: "invoices")
    state.openPathsDidChange([])

    state.openPathsDidChange(["invoices"])
    state.pageDidMoveOffScreen(path: "invoices")

    XCTAssertEqual(events.recorded, [.presented(path: "invoices")])
  }

  @MainActor
  func testReopeningAPageBeforeItLeavesTheScreenReportsASizeMeasuredWhileClosed() {
    let (state, events) = makeState()
    state.openPathsDidChange(["billing"])
    state.pageDidMoveOnScreen(path: "billing")
    state.pageDidResize(path: "billing", to: CGSize(width: 700, height: 800))
    state.openPathsDidChange([])
    state.pageDidResize(path: "billing", to: CGSize(width: 900, height: 800))

    state.openPathsDidChange(["billing"])

    XCTAssertEqual(
      events.recorded,
      [
        .presented(path: "billing"),
        .resized(path: "billing", size: CGSize(width: 700, height: 800)),
        .resized(path: "billing", size: CGSize(width: 900, height: 800)),
      ]
    )
  }

  @MainActor
  func testResizingReportsEachNewSizeOfAnOpenPage() {
    let (state, events) = makeState()
    state.openPathsDidChange(["billing"])

    state.pageDidResize(path: "billing", to: .zero)
    state.pageDidResize(path: "billing", to: CGSize(width: 700, height: 1200))
    state.pageDidResize(path: "billing", to: CGSize(width: 700, height: 1200))
    state.pageDidResize(path: "billing", to: CGSize(width: 1032, height: 1200))

    XCTAssertEqual(
      events.recorded,
      [
        .presented(path: "billing"),
        .resized(path: "billing", size: CGSize(width: 700, height: 1200)),
        .resized(path: "billing", size: CGSize(width: 1032, height: 1200)),
      ]
    )
  }

  @MainActor
  func testASizeMeasuredBeforeThePageOpensIsReportedWhenItOpens() {
    let (state, events) = makeState()
    state.pageDidResize(path: "billing", to: CGSize(width: 700, height: 1200))
    XCTAssertTrue(events.recorded.isEmpty)

    state.openPathsDidChange(["billing"])

    XCTAssertEqual(
      events.recorded,
      [.presented(path: "billing"), .resized(path: "billing", size: CGSize(width: 700, height: 1200))]
    )
  }

  @MainActor
  func testAReopenedPageReportsItsSizeAgain() {
    let (state, events) = makeState()
    state.openPathsDidChange(["billing"])
    state.pageDidResize(path: "billing", to: CGSize(width: 700, height: 1200))
    state.openPathsDidChange([])
    state.openPathsDidChange(["billing"])

    state.pageDidResize(path: "billing", to: CGSize(width: 700, height: 1200))

    XCTAssertEqual(events.recorded.last, .resized(path: "billing", size: CGSize(width: 700, height: 1200)))
  }

  @MainActor
  func testTheObserverReportsStringRoutes() {
    let (state, events) = makeState()

    state.openRoutesDidChange([AnyHashable("billing"), AnyHashable(42)])

    XCTAssertEqual(events.recorded, [.presented(path: "billing")])
  }

  @MainActor
  func testTheEventPayloadsMatchWhatJavaScriptReads() {
    XCTAssertEqual(
      ClerkUserProfileCustomPageEvent.presented(path: "billing").payload as? [String: String],
      ["type": "presented", "path": "billing"]
    )
    XCTAssertEqual(
      ClerkUserProfileCustomPageEvent.removed(path: "billing").payload as? [String: String],
      ["type": "removed", "path": "billing"]
    )
    XCTAssertEqual(
      ClerkUserProfileCustomPageEvent.userChanged.payload as? [String: String],
      ["type": "userChanged"]
    )
    let layout = ClerkUserProfileCustomPageEvent.resized(path: "billing", size: CGSize(width: 700, height: 1200)).payload
    XCTAssertEqual(layout["type"] as? String, "resized")
    XCTAssertEqual(layout["path"] as? String, "billing")
    XCTAssertEqual(layout["width"] as? CGFloat, 700)
    XCTAssertEqual(layout["height"] as? CGFloat, 1200)
  }

  @MainActor
  func testTheFirstUserObservationAndAUserArrivingLateKeepNavigation() {
    let (state, _) = makeState()
    let navigation = configureRecordingNavigation(state)

    state.userDidChange(to: nil)
    state.userDidChange(to: "user_1")
    state.userDidChange(to: "user_1")

    XCTAssertEqual(navigation.popToRootCount, 0)
  }

  @MainActor
  func testOnlyARealUserChangeTellsJavaScriptToRemountPages() {
    let (state, events) = makeState()

    state.userDidChange(to: nil)
    state.userDidChange(to: "user_1")
    state.userDidChange(to: "user_1")
    XCTAssertTrue(events.recorded.isEmpty)

    state.userDidChange(to: "user_2")
    XCTAssertEqual(events.recorded, [.userChanged])
  }

  @MainActor
  func testSwitchingUsersPopsToTheRoot() {
    let (state, _) = makeState()
    let navigation = configureRecordingNavigation(state)
    state.userDidChange(to: "user_1")

    state.userDidChange(to: "user_2")
    state.userDidChange(to: nil)

    XCTAssertEqual(navigation.popToRootCount, 2)
  }

  @MainActor
  func testRemovingAStackedRoutePopsToTheRoot() {
    let (state, _) = makeState()
    let navigation = configureRecordingNavigation(state)
    state.openPathsDidChange(["billing", "invoice-details"])

    state.reconcileCustomPagePaths(["billing", "invoice-details", "preferences"])
    XCTAssertEqual(navigation.popToRootCount, 0)

    state.reconcileCustomPagePaths(["billing", "preferences"])
    XCTAssertEqual(navigation.popToRootCount, 1)
  }

  @MainActor
  func testPushingAPathAlreadyInTheStackDoesNothing() {
    let (state, _) = makeState()
    let navigation = configureRecordingNavigation(state)
    state.openPathsDidChange(["billing"])

    state.navigate(action: "push", routeKey: "billing")
    state.navigate(action: "push", routeKey: "invoice-details")

    XCTAssertEqual(navigation.pushedPaths, ["invoice-details"])
  }

  @MainActor
  func testNavigationActionsReachTheTopPage() {
    let (state, _) = makeState()
    let navigation = configureRecordingNavigation(state)
    state.openPathsDidChange(["billing"])

    state.navigate(action: "back", routeKey: nil)
    state.navigate(action: "popToRoot", routeKey: nil)

    XCTAssertEqual(navigation.backCount, 1)
    XCTAssertEqual(navigation.popToRootCount, 1)
  }

  @MainActor
  func testAnEmptyStackDropsTheLastPagesNavigation() {
    let (state, _) = makeState()
    let navigation = configureRecordingNavigation(state)
    state.openPathsDidChange(["billing"])
    state.openPathsDidChange([])

    state.navigate(action: "back", routeKey: nil)
    state.navigate(action: "push", routeKey: "invoice-details")

    XCTAssertEqual(navigation.backCount, 0)
    XCTAssertTrue(navigation.pushedPaths.isEmpty)
  }

  @MainActor
  func testBackPopsThroughTheProfilesNavigator() {
    let (state, _) = makeState()
    var popCount = 0
    let navigator = UserProfileNavigator<String>(push: { _ in }, pop: { popCount += 1 }, popToRoot: {})
    state.configureNavigation(navigator)
    state.openPathsDidChange(["invoices"])

    state.navigate(action: "back", routeKey: nil)

    XCTAssertEqual(popCount, 1)
  }

  @MainActor
  func testALinkRowReportsATapInsteadOfOpeningAPage() async {
    let (state, events) = makeState()
    let rows = parseUserProfileCustomPages(
      """
      [
        {"path":"docs","label":"Docs","icon":"book","placement":{"type":"sectionEnd","section":"profile"},"opensLink":true},
        {"path":"billing","label":"Billing","icon":"billing","placement":{"type":"sectionEnd","section":"profile"}}
      ]
      """,
      pageCount: 2
    )

    let nativeRows = state.nativeRows(for: rows)

    XCTAssertNil(nativeRows[0].route)
    XCTAssertEqual(nativeRows[1].route, "billing")
    guard case .action(let action) = nativeRows[0].target else {
      return XCTFail("Expected the link row to run an action")
    }
    await action()
    XCTAssertEqual(events.recorded, [.tapped(path: "docs")])
  }

  func testCustomPageLabelComesFromTheMatchingRow() {
    let rows = parseUserProfileCustomPages(
      """
      [{"path":"billing","label":"Billing details","icon":"billing","placement":{"type":"sectionEnd","section":"profile"}}]
      """,
      pageCount: 1
    )

    XCTAssertEqual(userProfileCustomPageLabel(for: "billing", rows: rows), "Billing details")
  }

  func testPushOnlyDestinationsKeepTheirTitleWithoutCreatingRows() {
    let pages = parseUserProfileCustomPages(
      """
      [
        {"path":"billing","label":"Billing","icon":"billing","placement":{"type":"sectionEnd","section":"profile"}},
        {"path":"invoice-details","label":"Invoice details","icon":"settings","placement":{"type":"sectionEnd","section":"profile"},"showAsRow":false}
      ]
      """,
      pageCount: 2
    )

    XCTAssertEqual(pages.filter(\.shouldShowAsRow).map(\.path), ["billing"])
    XCTAssertEqual(userProfileCustomPageLabel(for: "invoice-details", rows: pages), "Invoice details")
  }

  @MainActor
  private func makeState() -> (ClerkUserProfileCustomPageState, EventRecorder) {
    let state = ClerkUserProfileCustomPageState()
    let events = EventRecorder()
    state.setPageEventHandler { events.recorded.append($0) }
    return (state, events)
  }

  @MainActor
  private func configureRecordingNavigation(_ state: ClerkUserProfileCustomPageState) -> NavigationRecorder {
    let navigation = NavigationRecorder()
    state.configureNavigation(
      navigateBack: { navigation.backCount += 1 },
      popToRoot: { navigation.popToRootCount += 1 },
      push: { navigation.pushedPaths.append($0) }
    )
    return navigation
  }
}

private final class EventRecorder {
  var recorded: [ClerkUserProfileCustomPageEvent] = []
}

private final class NavigationRecorder {
  var backCount = 0
  var popToRootCount = 0
  var pushedPaths: [String] = []
}
