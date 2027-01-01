// ClerkNativeBridge - Provides Clerk SDK operations and SwiftUI view controllers to ClerkExpo.

import UIKit
import SwiftUI
import Observation
@_spi(FrameworkIntegration) import ClerkKit
@_spi(FrameworkIntegration) import ClerkKitUI

/// Events emitted by the native view wrappers to their React Native host views.
public enum ClerkNativeViewEvent: String {
  /// Emitted by the Expo host view when app-owned dismissible content leaves the window.
  case dismissed
}

extension Notification.Name {
  static let clerkNativeSDKDidConfigure = Notification.Name("com.clerk.expo.native-sdk.did-configure")
}

@Observable
final class ClerkInlineAuthLogoState {
  struct Content {
    let view: UIView
    let size: CGSize
  }

  private(set) var content: Content?

  func setView(_ view: UIView) {
    content = Content(view: view, size: view.bounds.size)
  }

  func updateSize(for view: UIView) {
    guard content?.view === view else { return }
    let currentSize = view.bounds.size
    guard content?.size != currentSize else { return }
    content = Content(view: view, size: currentSize)
  }

  func removeView(_ view: UIView) {
    guard content?.view === view else { return }
    content = nil
  }
}

@Observable
final class ClerkInlineAuthStrategyState {
  private(set) var preferredEmailStrategy: FactorStrategy?

  func setPreferredEmailStrategy(_ strategy: String?) {
    let resolved = Self.emailStrategy(from: strategy)
    guard resolved != preferredEmailStrategy else { return }
    preferredEmailStrategy = resolved
  }

  private static func emailStrategy(from strategy: String?) -> FactorStrategy? {
    [FactorStrategy.emailCode, .emailLink].first { $0.rawValue == strategy }
  }
}

@Observable
final class ClerkInlineAuthMetadataState {
  private(set) var unsafeMetadata: JSON?

  func setUnsafeMetadata(_ metadata: [String: Any]?) {
    let resolved = metadata.flatMap { try? JSON($0) }
    guard resolved != unsafeMetadata else { return }
    unsafeMetadata = resolved
  }
}

@MainActor
@Observable
final class ClerkUserProfileHostModel {
  var dismissible = true
  var hostBackAction: (() -> Void)?
  var customRows: [ClerkUserProfileCustomRowConfig] = []
  var layout: String?
}

enum ClerkUserProfileCustomPageEvent: Equatable {
  case presented(path: String)
  case removed(path: String)
  case resized(path: String, size: CGSize)
  case tapped(path: String)
  case userChanged

  var payload: [String: Any] {
    switch self {
    case .presented(let path):
      ["type": "presented", "path": path]
    case .removed(let path):
      ["type": "removed", "path": path]
    case .tapped(let path):
      ["type": "tapped", "path": path]
    case .userChanged:
      ["type": "userChanged"]
    case .resized(let path, let size):
      ["type": "resized", "path": path, "width": size.width, "height": size.height]
    }
  }
}

@MainActor
@Observable
final class ClerkUserProfileCustomPageState {
  private(set) var views: [UIView] = []
  @ObservationIgnored private var navigateBackAction: (() -> Void)?
  @ObservationIgnored private var popToRootAction: (() -> Void)?
  @ObservationIgnored private var pushAction: ((String) -> Void)?
  @ObservationIgnored private var pageEventHandler: ((ClerkUserProfileCustomPageEvent) -> Void)?
  @ObservationIgnored private var openPaths: [String] = []
  @ObservationIgnored private var pathsLeavingScreen: Set<String> = []
  @ObservationIgnored private var onScreenPageCounts: [String: Int] = [:]
  @ObservationIgnored private var measuredPageSizes: [String: CGSize] = [:]
  @ObservationIgnored private var reportedPageSizes: [String: CGSize] = [:]
  @ObservationIgnored private var observedUserID: String?

  var stackedPaths: Set<String> {
    Set(openPaths)
  }

  func insertView(_ view: UIView, at index: Int) {
    view.removeFromSuperview()
    views.insert(view, at: min(max(index, 0), views.count))
  }

  func removeView(_ view: UIView) {
    guard let index = views.firstIndex(where: { $0 === view }) else { return }
    view.removeFromSuperview()
    views.remove(at: index)
  }

  func configureNavigation(_ navigator: UserProfileNavigator<String>) {
    configureNavigation(
      navigateBack: navigator.pop,
      popToRoot: navigator.popToRoot,
      push: navigator.push
    )
  }

  func configureNavigation(
    navigateBack: @escaping () -> Void,
    popToRoot: @escaping () -> Void,
    push: @escaping (String) -> Void
  ) {
    navigateBackAction = navigateBack
    popToRootAction = popToRoot
    pushAction = push
  }

  func setPageEventHandler(_ handler: @escaping (ClerkUserProfileCustomPageEvent) -> Void) {
    pageEventHandler = handler
  }

  var openRoutesObserver: ClerkUserProfileOpenRoutesObserver {
    ClerkUserProfileOpenRoutesObserver { [weak self] routes in
      self?.openRoutesDidChange(routes)
    }
  }

  func openRoutesDidChange(_ routes: [AnyHashable]) {
    openPathsDidChange(routes.compactMap { $0.base as? String })
  }

  func openPathsDidChange(_ paths: [String]) {
    let previousPaths = Set(openPaths)
    openPaths = paths
    var seenPaths: Set<String> = []
    for path in paths where seenPaths.insert(path).inserted && !previousPaths.contains(path) {
      if pathsLeavingScreen.remove(path) == nil {
        pageEventHandler?(.presented(path: path))
      }
      reportMeasuredSize(of: path)
    }
    for path in previousPaths.subtracting(seenPaths) {
      if onScreenPageCounts[path, default: 0] > 0 {
        pathsLeavingScreen.insert(path)
      } else {
        finishRemoving(path: path)
      }
    }
  }

  func pageDidMoveOnScreen(path: String) {
    onScreenPageCounts[path, default: 0] += 1
  }

  func pageDidMoveOffScreen(path: String) {
    let count = onScreenPageCounts[path, default: 0] - 1
    onScreenPageCounts[path] = count > 0 ? count : nil
    guard count <= 0, pathsLeavingScreen.remove(path) != nil else { return }
    finishRemoving(path: path)
  }

  private func finishRemoving(path: String) {
    measuredPageSizes[path] = nil
    reportedPageSizes[path] = nil
    if openPaths.isEmpty, pathsLeavingScreen.isEmpty {
      navigateBackAction = nil
      popToRootAction = nil
      pushAction = nil
    }
    pageEventHandler?(.removed(path: path))
  }

  func nativeRows(for rows: [ClerkUserProfileCustomRowConfig]) -> [UserProfileCustomRow<String>] {
    rows.filter(\.shouldShowAsRow).map { row in
      row.nativeRow { [weak self] path in
        self?.rowWasTapped(path: path)
      }
    }
  }

  func rowWasTapped(path: String) {
    pageEventHandler?(.tapped(path: path))
  }

  func pageDidResize(path: String, to size: CGSize) {
    guard size.width > 0, size.height > 0 else { return }
    measuredPageSizes[path] = size
    reportMeasuredSize(of: path)
  }

  private func reportMeasuredSize(of path: String) {
    guard openPaths.contains(path),
          let size = measuredPageSizes[path],
          reportedPageSizes[path] != size
    else { return }
    reportedPageSizes[path] = size
    pageEventHandler?(.resized(path: path, size: size))
  }

  func userDidChange(to userID: String?) {
    let previousUserID = observedUserID
    observedUserID = userID
    guard let previousUserID, previousUserID != userID else { return }
    popToRootAction?()
    pageEventHandler?(.userChanged)
  }

  func reconcileCustomPagePaths(_ validPaths: Set<String>) {
    guard !stackedPaths.isSubset(of: validPaths) else { return }
    popToRootAction?()
  }

  func navigate(action: String, routeKey: String?) {
    switch action {
    case "back":
      navigateBackAction?()
    case "popToRoot":
      popToRootAction?()
    case "push":
      guard let routeKey, !openPaths.contains(routeKey) else { return }
      pushAction?(routeKey)
    default:
      break
    }
  }
}

struct ClerkUserProfileCustomRowConfig: Decodable {
  struct Placement: Decodable {
    let type: String
    let section: String?
    let row: String?
  }

  let path: String
  let label: String
  let icon: String
  let placement: Placement
  let showAsRow: Bool?
  let opensLink: Bool?

  var shouldShowAsRow: Bool {
    showAsRow ?? true
  }

  @MainActor
  func nativeRow(onTap: @escaping @MainActor (String) -> Void) -> UserProfileCustomRow<String> {
    guard opensLink == true else {
      return UserProfileCustomRow(
        route: path,
        title: label,
        icon: .system(name: systemIconName),
        placement: nativePlacement
      )
    }
    return UserProfileCustomRow(
      title: label,
      icon: .system(name: systemIconName),
      placement: nativePlacement
    ) { [path] in
      onTap(path)
    }
  }

  private var systemIconName: String {
    switch icon {
    case "user": "person"
    case "profile": "person.crop.circle"
    case "security": "shield"
    case "billing": "creditcard"
    case "key": "key"
    case "lock": "lock"
    case "email": "envelope"
    case "phone": "phone"
    case "add": "plus"
    case "switch": "arrow.left.arrow.right"
    case "users": "person.2"
    case "warning": "exclamationmark.triangle"
    case "info": "info.circle"
    case "globe": "globe"
    case "folder": "folder"
    case "book": "book"
    default: "gearshape"
    }
  }

  private var nativePlacement: UserProfileCustomRowPlacement {
    switch placement.type {
    case "sectionStart": .sectionStart(nativeSection)
    case "before": .before(nativeAnchorRow)
    case "after": .after(nativeAnchorRow)
    default: .sectionEnd(nativeSection)
    }
  }

  private var nativeSection: UserProfileSection {
    placement.section == "account" ? .account : .profile
  }

  private var nativeAnchorRow: UserProfileRow {
    switch placement.row {
    case "security": .security
    case "switchAccount": .switchAccount
    case "addAccount": .addAccount
    case "signOut": .signOut
    default: .manageAccount
    }
  }
}

func decodeUserProfileCustomPages(_ json: String) -> [ClerkUserProfileCustomRowConfig] {
  guard let data = json.data(using: .utf8),
        let rows = try? JSONDecoder().decode([ClerkUserProfileCustomRowConfig].self, from: data)
  else {
    return []
  }
  return rows
}

func parseUserProfileCustomPages(_ json: String, pageCount: Int) -> [ClerkUserProfileCustomRowConfig] {
  Array(decodeUserProfileCustomPages(json).prefix(pageCount))
}

func userProfileCustomPageLabel(
  for path: String,
  rows: [ClerkUserProfileCustomRowConfig]
) -> String {
  rows.first(where: { $0.path == path })?.label ?? ""
}

private let clerkNativeClientEventQueue = DispatchQueue(label: "com.clerk.expo.native-client-events")
private var clerkNativeAuthFlowChangedEmitter: (([String: Any]?) -> Void)?
private var clerkNativeClientInvalidatedEmitter: (() -> Void)?

private struct ClerkExpoHeaderMiddleware: ClerkRequestMiddleware {
  private static var hostSdkVersion: String? {
    Bundle.main.object(forInfoDictionaryKey: "ClerkExpoVersion") as? String
  }

  func prepare(_ request: inout URLRequest) async throws {
    request.addValue("expo", forHTTPHeaderField: "x-clerk-host-sdk")
    if let hostSdkVersion = Self.hostSdkVersion, !hostSdkVersion.isEmpty {
      request.addValue(hostSdkVersion, forHTTPHeaderField: "x-clerk-host-sdk-version")
    }
  }
}

// MARK: - Native Bridge Implementation

final class ClerkNativeBridge {
  static let shared = ClerkNativeBridge()

  private static var clerkConfigured = false
  private static var configuredPublishableKey: String?
  private static var configuredProxyUrl: String?
  private static var updateRequiredViewEnabled = true

  /// Parsed light and dark themes from Info.plist "ClerkTheme" dictionary.
  var lightTheme: ClerkTheme?
  var darkTheme: ClerkTheme?

  private var authFlowObservationGeneration = 0
  private var lastObservedAuthFlowState: AuthFlowStateSnapshot?
  private var configurationDepth = 0
  private var clientInvalidationGeneration = 0
  private var clientInvalidationTracker: ClerkClientInvalidationTracker?
  private var pendingURL: URL?
  private var shouldFlushPendingURL = false

  private init() {}

  private struct AuthFlowStateSnapshot: Equatable {
    let isLoaded: Bool
    let isAuthFlowComplete: Bool
  }

  /// Resolves the keychain service name, checking ClerkKeychainService in Info.plist first
  /// (for extension apps sharing a keychain group), then falling back to the bundle identifier.
  private static var keychainService: String? {
    if let custom = Bundle.main.object(forInfoDictionaryKey: "ClerkKeychainService") as? String, !custom.isEmpty {
      return custom
    }
    return Bundle.main.bundleIdentifier
  }

  @MainActor
  private func endConfiguration() {
    let authFlowState = Self.authFlowStateSnapshot()
    lastObservedAuthFlowState = authFlowState
    configurationDepth = max(0, configurationDepth - 1)
    Self.emitAuthFlowChanged(Self.authFlowStatePayload(authFlowState))

    // Overlapping calls can finish out of order, so replay once the last one settles and any
    // of them succeeded. A batch where every call threw keeps the URL for the next attempt.
    if configurationDepth == 0, shouldFlushPendingURL {
      shouldFlushPendingURL = false
      flushPendingURL()
    }
  }

  /// Configures ClerkKit without waiting for the client to load. ClerkKit's stored device token
  /// wins; `seedDeviceToken` is only adopted when ClerkKit has none.
  @MainActor
  func configure(publishableKey: String, seedDeviceToken: String?, proxyUrl: String? = nil) async throws {
    configurationDepth += 1
    defer { endConfiguration() }

    let normalizedProxyUrl = Self.normalizedProxyUrl(proxyUrl)

    loadThemes()

    var didConfigure = true
    if Self.shouldReconfigure(for: publishableKey, proxyUrl: normalizedProxyUrl) {
      try await Clerk.reconfigure(
        publishableKey: publishableKey, options: Self.makeClerkOptions(proxyUrl: normalizedProxyUrl))
      Self.configuredPublishableKey = publishableKey
      Self.configuredProxyUrl = normalizedProxyUrl
      startAuthFlowObserver(reset: true)
    } else if Self.clerkConfigured {
      didConfigure = false
      startAuthFlowObserver()
    } else {
      Self.clerkConfigured = true
      Self.configuredPublishableKey = publishableKey
      Self.configuredProxyUrl = normalizedProxyUrl
      Clerk.configure(publishableKey: publishableKey, options: Self.makeClerkOptions(proxyUrl: normalizedProxyUrl))
      startAuthFlowObserver()
    }

    let didAdoptSeed = try await Self.adoptSeedDeviceTokenIfNeeded(seedDeviceToken)
    startClientInvalidationObserver(reset: didConfigure)
    if didAdoptSeed {
      // A client load started before the seed was stored may have been fenced off by the token change.
      Task { @MainActor in
        _ = try? await Clerk.shared.refreshClient()
      }
    }
    Self.postConfiguredNotification()
    shouldFlushPendingURL = true
  }

  @MainActor
  private static func adoptSeedDeviceTokenIfNeeded(_ seedDeviceToken: String?) async throws -> Bool {
    guard let seed = seedDeviceToken?.trimmingCharacters(in: .whitespacesAndNewlines), !seed.isEmpty,
      Clerk.shared.deviceToken == nil
    else {
      return false
    }
    return try await Clerk.shared.setDeviceToken(seed, expected: nil)
  }

  @MainActor
  func getDeviceToken() -> String? {
    guard Self.clerkConfigured else { return nil }
    return Clerk.shared.deviceToken
  }

  @MainActor
  func setDeviceToken(_ token: String?, expected: String?) async throws -> Bool {
    guard Self.clerkConfigured else { throw ClerkClientSyncError.notConfigured }

    let didSet = try await Clerk.shared.setDeviceToken(token, expected: expected)
    let fingerprint = Self.clientFingerprint()
    if didSet {
      clientInvalidationTracker?.acknowledgeDeviceToken(fingerprint.deviceToken, current: fingerprint)
    } else {
      clientInvalidationTracker?.observe(fingerprint)
    }
    return didSet
  }

  @MainActor
  func refreshClient() async throws {
    guard Self.clerkConfigured else { throw ClerkClientSyncError.notConfigured }
    defer { recordClientFingerprint() }
    _ = try await Clerk.shared.refreshClient()
  }

  @MainActor
  private func startClientInvalidationObserver(reset: Bool) {
    let tracker = clientInvalidationTracker ?? ClerkClientInvalidationTracker { Self.emitClientInvalidated() }
    clientInvalidationTracker = tracker
    tracker.reset(to: Self.clientFingerprint())

    guard reset || clientInvalidationGeneration == 0 else { return }
    clientInvalidationGeneration += 1
    observeClientInvalidation(generation: clientInvalidationGeneration)
  }

  @MainActor
  private func observeClientInvalidation(generation: Int) {
    withObservationTracking {
      _ = Self.clientFingerprint()
    } onChange: { [weak self] in
      Task { @MainActor [weak self] in
        await Task.yield()

        guard let self, generation == self.clientInvalidationGeneration else { return }
        self.recordClientFingerprint()
        self.observeClientInvalidation(generation: generation)
      }
    }
  }

  @MainActor
  private func recordClientFingerprint() {
    clientInvalidationTracker?.observe(Self.clientFingerprint())
  }

  @MainActor
  private static func clientFingerprint() -> ClerkClientFingerprint {
    ClerkClientFingerprint(client: Clerk.shared.client, deviceToken: Clerk.shared.deviceToken)
  }

  @MainActor
  private func flushPendingURL() {
    guard let url = pendingURL else { return }
    pendingURL = nil
    handle(url: url)
  }

  /// `AuthView` only reaches `Clerk.handle(_:)` from `.onOpenURL`, which never fires for a UIKit-hosted controller.
  @MainActor
  func handle(url: URL) {
    // A cold launch delivers the callback before, or partway through, JS calling `configure`.
    guard Self.clerkConfigured, configurationDepth == 0 else {
      pendingURL = url
      return
    }

    Task { @MainActor in
      do {
        try await Clerk.shared.handle(url)
      } catch {
        NSLog("[Clerk] Failed to handle callback URL: \(error.localizedDescription)")
      }
    }
  }

  @MainActor
  private func startAuthFlowObserver(reset: Bool = false) {
    guard reset || authFlowObservationGeneration == 0 else {
      return
    }

    authFlowObservationGeneration += 1
    let generation = authFlowObservationGeneration
    lastObservedAuthFlowState = Self.authFlowStateSnapshot()
    observeAuthFlow(generation: generation)
  }

  @MainActor
  private func observeAuthFlow(generation: Int) {
    withObservationTracking {
      _ = Self.authFlowStateSnapshot()
    } onChange: { [weak self] in
      Task { @MainActor [weak self] in
        await Task.yield()

        guard let self, generation == self.authFlowObservationGeneration else { return }

        let newState = Self.authFlowStateSnapshot()
        if let previousState = self.lastObservedAuthFlowState, newState != previousState {
          self.lastObservedAuthFlowState = newState
          if self.configurationDepth == 0 {
            Self.emitAuthFlowChanged(Self.authFlowStatePayload(newState))
          }
        }

        self.observeAuthFlow(generation: generation)
      }
    }
  }

  @MainActor
  private static func authFlowStateSnapshot() -> AuthFlowStateSnapshot {
    guard clerkConfigured else {
      return AuthFlowStateSnapshot(isLoaded: false, isAuthFlowComplete: false)
    }

    return AuthFlowStateSnapshot(
      isLoaded: Clerk.shared.isLoaded,
      isAuthFlowComplete: Clerk.shared.isAuthFlowComplete
    )
  }

  private static func authFlowStatePayload(_ state: AuthFlowStateSnapshot) -> [String: Any] {
    [
      "isLoaded": state.isLoaded,
      "isAuthFlowComplete": state.isAuthFlowComplete,
    ]
  }

  private static func shouldReconfigure(for publishableKey: String, proxyUrl: String?) -> Bool {
    guard clerkConfigured, let configuredPublishableKey else { return false }
    return configuredPublishableKey != publishableKey || configuredProxyUrl != proxyUrl
  }

  private static func normalizedProxyUrl(_ proxyUrl: String?) -> String? {
    guard let trimmed = proxyUrl?.trimmingCharacters(in: .whitespacesAndNewlines), !trimmed.isEmpty else {
      return nil
    }
    return trimmed
  }

  private static func makeClerkOptions(proxyUrl: String?) -> Clerk.Options {
    let middleware = Clerk.Options.MiddlewareConfig(request: [ClerkExpoHeaderMiddleware()])
    guard let service = keychainService else {
      return .init(proxyUrl: proxyUrl, middleware: middleware, updateRequiredViewEnabled: updateRequiredViewEnabled)
    }
    return .init(
      keychainConfig: .init(service: service),
      proxyUrl: proxyUrl,
      middleware: middleware,
      updateRequiredViewEnabled: updateRequiredViewEnabled
    )
  }

  @MainActor
  static func setUpdateRequiredViewEnabled(_ enabled: Bool) {
    updateRequiredViewEnabled = enabled
  }

  @MainActor
  func getAuthFlowState() -> [String: Any] {
    Self.authFlowStatePayload(Self.authFlowStateSnapshot())
  }

  private static func bridgeValue<Value>(_ value: Value?) -> Any {
    guard let value else { return NSNull() }
    return value
  }

  // MARK: - Inline View Creation

  @MainActor
  func makeAuthViewController(
    mode: String,
    dismissible: Bool,
    strategyState: ClerkInlineAuthStrategyState,
    metadataState: ClerkInlineAuthMetadataState,
    logoState: ClerkInlineAuthLogoState,
    logoMaxHeight: CGFloat?,
    hostBackAction: (() -> Void)? = nil,
    onEvent: @escaping (ClerkNativeViewEvent, [String: Any]) -> Void
  ) -> UIViewController? {
    guard Self.clerkConfigured else { return nil }

    let onDismiss: (() -> Void)? = dismissible ? { onEvent(.dismissed, [:]) } : nil

    return makeHostingController(
      rootView: ClerkInlineAuthWrapperView(
        mode: Self.authMode(from: mode),
        dismissible: dismissible,
        strategyState: strategyState,
        metadataState: metadataState,
        hostBackAction: hostBackAction.map(ClerkHostBackAction.init),
        hostDismissAction: onDismiss.map(ClerkHostDismissAction.init),
        lightTheme: lightTheme,
        darkTheme: darkTheme,
        logoState: logoState,
        logoMaxHeight: logoMaxHeight,
        onAuthComplete: { onEvent(.dismissed, [:]) }
      ),
      onDismiss: onDismiss
    )
  }

  @MainActor
  func makeUserProfileViewController(
    model: ClerkUserProfileHostModel,
    customPageState: ClerkUserProfileCustomPageState,
    onDismiss: @escaping () -> Void
  ) -> UIViewController? {
    guard Self.clerkConfigured else { return nil }

    let hostedController = ClerkHostedControllerReference()
    let controller = makeHostingController(
      rootView: ClerkInlineProfileWrapperView(
        model: model,
        lightTheme: lightTheme,
        darkTheme: darkTheme,
        customPageState: customPageState
      )
      .environment(Clerk.shared)
      .environment(\.clerkHostDismissAction, ClerkHostDismissAction {
        hostedController.controller?.dismiss(animated: true)
      }),
      onDismiss: onDismiss
    )
    hostedController.controller = controller
    return controller
  }

  @MainActor
  func makeUserButtonViewController(
    customRows: [ClerkUserProfileCustomRowConfig],
    customPageState: ClerkUserProfileCustomPageState
  ) -> UIViewController? {
    guard Self.clerkConfigured else { return nil }

    return makeHostingController(
      rootView: ClerkInlineUserButtonWrapperView(
        lightTheme: lightTheme,
        darkTheme: darkTheme,
        customRows: customRows,
        customPageState: customPageState
      )
      .environment(Clerk.shared)
    )
  }

  private static func postConfiguredNotification() {
    NotificationCenter.default.post(name: .clerkNativeSDKDidConfigure, object: nil)
  }

  static func setClientInvalidatedEmitter(_ emitter: (() -> Void)?) {
    clerkNativeClientEventQueue.sync {
      clerkNativeClientInvalidatedEmitter = emitter
    }
  }

  static func emitClientInvalidated() {
    let emitter = clerkNativeClientEventQueue.sync {
      clerkNativeClientInvalidatedEmitter
    }
    emitter?()
  }

  static func setAuthFlowChangedEmitter(_ emitter: (([String: Any]?) -> Void)?) {
    clerkNativeClientEventQueue.sync {
      clerkNativeAuthFlowChangedEmitter = emitter
    }
  }

  static func emitAuthFlowChanged(_ body: [String: Any]? = nil) {
    let emitter = clerkNativeClientEventQueue.sync {
      clerkNativeAuthFlowChangedEmitter
    }
    emitter?(body)
  }

  static func userProfileLayout(from layout: String?) -> UserProfileLayout {
    layout == "stack" ? .stack : .automatic
  }

  private static func authMode(from mode: String) -> AuthView.Mode {
    switch mode {
    case "signIn":
      .signIn
    case "signUp":
      .signUp
    default:
      .signInOrUp
    }
  }

  // MARK: - Theme Parsing

  /// Reads the "ClerkTheme" dictionary from Info.plist and builds light / dark themes.
  @MainActor func loadThemes() {
    guard let themeDictionary = Bundle.main.object(forInfoDictionaryKey: "ClerkTheme") as? [String: Any] else {
      return
    }

    // Build light theme from top-level "colors" and "design"
    let lightColors = (themeDictionary["colors"] as? [String: String]).flatMap { parseColors(from: $0) }
    let design = (themeDictionary["design"] as? [String: Any]).flatMap { parseDesign(from: $0) }
    let fonts = (themeDictionary["design"] as? [String: Any]).flatMap { parseFonts(from: $0) }

    if lightColors != nil || design != nil || fonts != nil {
      lightTheme = ClerkTheme(colors: lightColors ?? .default, fonts: fonts ?? .default, design: design ?? .default)
    }

    // Build dark theme from "darkColors" (inherits same design/fonts)
    if let darkColorsDict = themeDictionary["darkColors"] as? [String: String] {
      let darkColors = parseColors(from: darkColorsDict)
      if darkColors != nil || design != nil || fonts != nil {
        darkTheme = ClerkTheme(colors: darkColors ?? .default, fonts: fonts ?? .default, design: design ?? .default)
      }
    }
  }

  private func parseColors(from dict: [String: String]) -> ClerkTheme.Colors? {
    let hasAny = dict.values.contains { colorFromHex($0) != nil }
    guard hasAny else { return nil }

    return ClerkTheme.Colors(
      primary: dict["primary"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultPrimaryColor,
      background: dict["background"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultBackgroundColor,
      input: dict["input"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultInputColor,
      danger: dict["danger"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultDangerColor,
      success: dict["success"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultSuccessColor,
      warning: dict["warning"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultWarningColor,
      foreground: dict["foreground"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultForegroundColor,
      mutedForeground: dict["mutedForeground"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultMutedForegroundColor,
      primaryForeground: dict["primaryForeground"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultPrimaryForegroundColor,
      inputForeground: dict["inputForeground"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultInputForegroundColor,
      neutral: dict["neutral"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultNeutralColor,
      ring: dict["ring"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultRingColor,
      muted: dict["muted"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultMutedColor,
      secondaryButtonBackground: dict["secondaryButtonBackground"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultSecondaryButtonBackgroundColor,
      secondaryButtonForeground: dict["secondaryButtonForeground"].flatMap { colorFromHex($0) },
      shadow: dict["shadow"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultShadowColor,
      border: dict["border"].flatMap { colorFromHex($0) } ?? ClerkTheme.Colors.defaultBorderColor
    )
  }

  private func colorFromHex(_ hex: String) -> Color? {
    var cleaned = hex.trimmingCharacters(in: .whitespacesAndNewlines)
    if cleaned.hasPrefix("#") { cleaned.removeFirst() }

    var rgb: UInt64 = 0
    guard Scanner(string: cleaned).scanHexInt64(&rgb) else { return nil }

    switch cleaned.count {
    case 6:
      return Color(
        red: Double((rgb >> 16) & 0xFF) / 255.0,
        green: Double((rgb >> 8) & 0xFF) / 255.0,
        blue: Double(rgb & 0xFF) / 255.0
      )
    case 8:
      return Color(
        red: Double((rgb >> 24) & 0xFF) / 255.0,
        green: Double((rgb >> 16) & 0xFF) / 255.0,
        blue: Double((rgb >> 8) & 0xFF) / 255.0,
        opacity: Double(rgb & 0xFF) / 255.0
      )
    default:
      return nil
    }
  }

  private func parseFonts(from dict: [String: Any]) -> ClerkTheme.Fonts? {
    guard let fontFamily = dict["fontFamily"] as? String, !fontFamily.isEmpty else { return nil }
    return ClerkTheme.Fonts(fontFamily: fontFamily)
  }

  private func parseDesign(from dict: [String: Any]) -> ClerkTheme.Design? {
    guard let radius = dict["borderRadius"] as? Double else { return nil }
    return ClerkTheme.Design(borderRadius: CGFloat(radius))
  }

  private func makeHostingController<Content: View>(
    rootView: Content,
    onDismiss: (() -> Void)? = nil
  ) -> UIViewController {
    let hostingController = ClerkNativeHostingController(rootView: rootView, onDismiss: onDismiss)
    hostingController.view.backgroundColor = .clear
    return hostingController
  }

}

// MARK: - Inline User Button Wrapper (for embedded rendering)

struct ClerkInlineUserButtonWrapperView: View {
  @Environment(Clerk.self) private var clerk
  @Environment(\.colorScheme) private var colorScheme

  let lightTheme: ClerkTheme?
  let darkTheme: ClerkTheme?
  let customRows: [ClerkUserProfileCustomRowConfig]
  let customPageState: ClerkUserProfileCustomPageState

  private var userID: String? {
    clerk.user?.id
  }

  var body: some View {
    let view = UserButton()
      .userProfileRows(customPageState.nativeRows(for: customRows))
      .userProfileDestination { [weak customPageState, customRows] routeKey in
        if let customPageState {
          ClerkReactUserProfileCustomPage(
            path: routeKey,
            rows: customRows,
            state: customPageState
          )
        }
      }
      .environment(\.clerkUserProfileOpenRoutesObserver, customPageState.openRoutesObserver)
    let theme = colorScheme == .dark ? (darkTheme ?? lightTheme) : lightTheme
    view
      .clerkTheme(ifSet: theme)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
      .onAppear {
        customPageState.userDidChange(to: userID)
      }
      .onChange(of: userID) { _, newUserID in
        customPageState.userDidChange(to: newUserID)
      }
  }
}

// MARK: - Inline Auth View Wrapper (for embedded rendering)

struct ClerkInlineAuthWrapperView: View {
  let mode: AuthView.Mode
  let dismissible: Bool
  let strategyState: ClerkInlineAuthStrategyState
  let metadataState: ClerkInlineAuthMetadataState
  let hostBackAction: ClerkHostBackAction?
  let hostDismissAction: ClerkHostDismissAction?
  let lightTheme: ClerkTheme?
  let darkTheme: ClerkTheme?
  let logoState: ClerkInlineAuthLogoState
  let logoMaxHeight: CGFloat?
  let onAuthComplete: @MainActor () -> Void

  @Environment(\.colorScheme) private var colorScheme

  @ViewBuilder private var themedAuthView: some View {
    let view = AuthView(
      mode: mode,
      isDismissible: dismissible,
      onAuthComplete: onAuthComplete
    )
      .preferredEmailStrategy(strategyState.preferredEmailStrategy)
      .unsafeMetadata(metadataState.unsafeMetadata)
      .environment(Clerk.shared)
      .environment(\.clerkHostBackAction, hostBackAction)
      .environment(\.clerkHostDismissAction, hostDismissAction)
    let theme = colorScheme == .dark ? (darkTheme ?? lightTheme) : lightTheme
    let themedView = Group {
      if let theme {
        view.environment(\.clerkTheme, theme)
      } else {
        view
      }
    }

    if let logo = logoState.content {
      themedView.clerkAppIconView {
        ClerkReactLogoView(view: logo.view)
          .frame(width: logo.size.width, height: logo.size.height)
      }
    } else if let logoMaxHeight {
      themedView.clerkAppIcon(maxHeight: logoMaxHeight)
    } else {
      themedView
    }
  }

  var body: some View {
    themedAuthView
  }
}

private struct ClerkReactLogoView: UIViewRepresentable {
  let view: UIView

  func makeUIView(context: Context) -> ClerkReactContentContainerView {
    return ClerkReactContentContainerView(contentView: view)
  }

  func updateUIView(_ uiView: ClerkReactContentContainerView, context: Context) {
    uiView.setContentView(view)
  }
}

// React Native delivers touches only to views below one of its touch handlers. A page that
// SwiftUI moves into a sheet is outside the app's root view, so it needs its own handler, as
// React Native's Modal and react-native-screens' sheets attach one. The class is looked up by
// name, as expo-modules-core and expo-router do, so this file needs no React Native headers.
@MainActor
struct ClerkReactTouchHandlers {
  let isTouchHandler: (UIGestureRecognizer) -> Bool
  let attach: (UIView) -> UIGestureRecognizer?
  let detach: (UIGestureRecognizer, UIView) -> Void

  static let reactNative = ClerkReactTouchHandlers(
    isTouchHandler: { recognizer in
      guard let handlerClass = NSClassFromString("RCTSurfaceTouchHandler") else { return false }
      return recognizer.isKind(of: handlerClass)
    },
    attach: { view in
      guard
        let handlerClass = NSClassFromString("RCTSurfaceTouchHandler") as? NSObject.Type,
        let handler = handlerClass.init() as? UIGestureRecognizer
      else { return nil }
      _ = handler.perform(NSSelectorFromString("attachToView:"), with: view)
      return handler
    },
    detach: { handler, view in
      _ = handler.perform(NSSelectorFromString("detachFromView:"), with: view)
    }
  )
}

final class ClerkReactContentContainerView: UIView {
  private static let containers = NSHashTable<ClerkReactContentContainerView>.weakObjects()

  private(set) var contentView: UIView?
  var onResize: ((CGSize) -> Void)?
  var onScreenChange: ((Bool) -> Void)?
  private var isOnScreen = false
  private let touchHandlers: ClerkReactTouchHandlers
  private(set) var ownTouchHandler: UIGestureRecognizer?

  var ownsContent: Bool {
    guard let contentView else { return false }
    return contentView.superview === self
  }

  init(contentView: UIView, touchHandlers: ClerkReactTouchHandlers = .reactNative) {
    self.touchHandlers = touchHandlers
    super.init(frame: .zero)
    Self.containers.add(self)
    setContentView(contentView)
  }

  required init?(coder: NSCoder) {
    return nil
  }

  func setContentView(_ view: UIView) {
    if contentView === view {
      guard !isShownByAnotherContainer else { return }
    } else {
      if ownsContent {
        contentView?.removeFromSuperview()
      }
      contentView = view
    }
    if window != nil || view.window == nil {
      claimContent()
    }
  }

  private var isShownByAnotherContainer: Bool {
    guard let contentView, contentView.superview !== self else { return false }
    return contentView.superview is ClerkReactContentContainerView && contentView.window != nil
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if isOnScreen != (window != nil) {
      isOnScreen = window != nil
      onScreenChange?(isOnScreen)
    }
    if window != nil {
      updateTouchHandler()
      claimContent()
    } else if ownsContent {
      handOffContent()
    }
  }

  private func updateTouchHandler() {
    if hasTouchHandlerAbove {
      guard let ownTouchHandler else { return }
      touchHandlers.detach(ownTouchHandler, self)
      self.ownTouchHandler = nil
    } else if ownTouchHandler == nil {
      ownTouchHandler = touchHandlers.attach(self)
    }
  }

  private var hasTouchHandlerAbove: Bool {
    var ancestor = superview
    while let view = ancestor {
      if view.gestureRecognizers?.contains(where: touchHandlers.isTouchHandler) == true {
        return true
      }
      ancestor = view.superview
    }
    return false
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    guard ownsContent else { return }
    contentView?.frame = bounds
    onResize?(bounds.size)
  }

  private func claimContent() {
    guard let contentView, contentView.superview !== self else { return }
    contentView.removeFromSuperview()
    addSubview(contentView)
    setNeedsLayout()
  }

  private func handOffContent() {
    let nextOwner = Self.containers.allObjects.first { container in
      container !== self && container.contentView === contentView && container.window != nil
    }
    nextOwner?.claimContent()
  }
}

@MainActor
private final class ClerkHostedControllerReference {
  weak var controller: UIViewController?
}

private final class ClerkNativeHostingController<Content: View>: UIHostingController<Content> {
  private let onDismiss: (() -> Void)?

  init(rootView: Content, onDismiss: (() -> Void)? = nil) {
    self.onDismiss = onDismiss
    super.init(rootView: rootView)
  }

  @MainActor @preconcurrency required dynamic init?(coder aDecoder: NSCoder) {
    fatalError("init(coder:) has not been implemented")
  }

  override func dismiss(animated flag: Bool, completion: (() -> Void)? = nil) {
    onDismiss?()
    super.dismiss(animated: flag, completion: completion)
  }
}

// MARK: - Inline Profile View Wrapper (for embedded rendering)

struct ClerkInlineProfileWrapperView: View {
  @Environment(Clerk.self) private var clerk
  @Environment(\.colorScheme) private var colorScheme

  let model: ClerkUserProfileHostModel
  let lightTheme: ClerkTheme?
  let darkTheme: ClerkTheme?
  let customPageState: ClerkUserProfileCustomPageState

  private var userID: String? {
    clerk.user?.id
  }

  var body: some View {
    let customRows = model.customRows
    let view = UserProfileView(isDismissible: model.dismissible)
      .userProfileRows(customPageState.nativeRows(for: customRows))
      .userProfileDestination { [weak customPageState] routeKey in
        if let customPageState {
          ClerkReactUserProfileCustomPage(
            path: routeKey,
            rows: customRows,
            state: customPageState
          )
        }
      }
      .userProfileLayout(ClerkNativeBridge.userProfileLayout(from: model.layout))
      .environment(\.clerkHostBackAction, model.hostBackAction.map(ClerkHostBackAction.init))
      .environment(\.clerkUserProfileOpenRoutesObserver, customPageState.openRoutesObserver)
    let theme = colorScheme == .dark ? (darkTheme ?? lightTheme) : lightTheme
    view
      .clerkTheme(ifSet: theme)
      .onAppear {
        customPageState.userDidChange(to: userID)
      }
      .onChange(of: userID) { _, newUserID in
        customPageState.userDidChange(to: newUserID)
      }
  }
}

extension View {
  fileprivate func clerkTheme(ifSet theme: ClerkTheme?) -> some View {
    transformEnvironment(\.self) { environment in
      if let theme {
        environment.clerkTheme = theme
      }
    }
  }
}

private struct ClerkReactUserProfileCustomPage: View {
  @Environment(UserProfileNavigator<String>.self) private var navigator

  let path: String
  let rows: [ClerkUserProfileCustomRowConfig]
  let state: ClerkUserProfileCustomPageState

  var body: some View {
    ClerkReactUserProfileCustomPageContent(path: path, rows: rows, state: state)
      .onAppear {
        state.configureNavigation(navigator)
      }
      .onChange(of: ObjectIdentifier(navigator)) {
        state.configureNavigation(navigator)
      }
  }
}

private struct ClerkReactUserProfileCustomPageContent: View {
  @Environment(\.clerkTheme) private var theme

  let path: String
  let rows: [ClerkUserProfileCustomRowConfig]
  let state: ClerkUserProfileCustomPageState

  var body: some View {
    Group {
      if let index = rows.firstIndex(where: { $0.path == path }),
         state.views.indices.contains(index)
      {
        ClerkReactCustomPageView(
          view: state.views[index],
          onResize: { size in
            state.pageDidResize(path: path, to: size)
          },
          onScreenChange: { isOnScreen in
            if isOnScreen {
              state.pageDidMoveOnScreen(path: path)
            } else {
              state.pageDidMoveOffScreen(path: path)
            }
          }
        )
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(theme.colors.muted)
    .navigationTitle(userProfileCustomPageLabel(for: path, rows: rows))
    .navigationBarTitleDisplayMode(.inline)
    .preGlassSolidNavBar()
    .background(theme.colors.background)
  }
}

private struct ClerkReactCustomPageView: UIViewRepresentable {
  let view: UIView
  let onResize: (CGSize) -> Void
  let onScreenChange: (Bool) -> Void

  func makeUIView(context: Context) -> ClerkReactContentContainerView {
    let container = ClerkReactContentContainerView(contentView: view)
    container.onResize = onResize
    container.onScreenChange = onScreenChange
    return container
  }

  func updateUIView(_ uiView: ClerkReactContentContainerView, context: Context) {
    uiView.onResize = onResize
    uiView.onScreenChange = onScreenChange
    uiView.setContentView(view)
  }
}
