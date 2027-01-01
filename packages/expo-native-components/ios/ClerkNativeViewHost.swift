import ExpoModulesCore
import UIKit

public class ClerkNativeViewHost: ExpoView {
  private lazy var hostingCoordinator = ClerkNativeHostingCoordinator(containerView: self)
  private var hasInitialized: Bool = false
  private var configuredObserver: NSObjectProtocol?

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
  }

  @available(*, unavailable)
  public required init?(coder: NSCoder) {
    fatalError("init(coder:) has not been implemented")
  }

  deinit {
    removeConfiguredObserver()
  }

  override public func didMoveToWindow() {
    super.didMoveToWindow()

    guard window != nil else {
      if hasInitialized {
        hostedViewDidDetachFromWindow()
      }
      removeConfiguredObserver()
      if keepsHostedControllerWhileDetached {
        hostingCoordinator.suspend()
      } else {
        discardHostedController()
      }
      hasInitialized = false
      return
    }

    guard !hasInitialized else { return }
    hasInitialized = true
    addConfiguredObserver()
    hostedViewDidAttachToWindow()
    updateHostedView()
  }

  override public func layoutSubviews() {
    super.layoutSubviews()
    hostingCoordinator.layout()
  }

  func setNeedsHostedViewUpdate() {
    guard hasInitialized else { return }
    updateHostedView()
  }

  func makeHostedController() -> UIViewController? {
    nil
  }

  var keepsHostedControllerWhileDetached: Bool { false }

  func updateHostedControllerInPlace() -> Bool {
    false
  }

  func hostedControllerWillBeDiscarded() {}

  // Subclasses can observe attach/detach without making this host know about their RN event props.
  func hostedViewDidAttachToWindow() {}

  func hostedViewDidDetachFromWindow() {}

  private func addConfiguredObserver() {
    guard configuredObserver == nil else { return }

    configuredObserver = NotificationCenter.default.addObserver(
      forName: .clerkNativeSDKDidConfigure,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      guard let self, !hostingCoordinator.hasAttachedController else { return }
      setNeedsHostedViewUpdate()
    }
  }

  private func removeConfiguredObserver() {
    guard let configuredObserver else { return }
    NotificationCenter.default.removeObserver(configuredObserver)
    self.configuredObserver = nil
  }

  private func updateHostedView() {
    if hostingCoordinator.hasAttachedController, updateHostedControllerInPlace() {
      hostingCoordinator.resume()
      return
    }
    guard let controller = makeHostedController() else { return }
    discardHostedController()
    hostingCoordinator.attach(controller)
  }

  private func discardHostedController() {
    guard hostingCoordinator.hasAttachedController else { return }
    hostedControllerWillBeDiscarded()
    hostingCoordinator.detach()
  }
}

public class ClerkUserProfileCustomPageHost: ClerkNativeViewHost {
  private var currentCustomPages: String = "[]"
  let customPageState = ClerkUserProfileCustomPageState()

  // Expo resolves event dispatchers through `Mirror(reflecting:).children`, which skips
  // inherited properties, so subclasses must own the dispatcher and surface it here.
  var customPageEventDispatcher: EventDispatcher? { nil }

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    customPageState.setPageEventHandler { [weak self] event in
      self?.customPageEventDispatcher?(event.payload)
    }
  }

  func setCustomPages(_ customPages: String?) {
    let newCustomPages = customPages ?? "[]"
    guard newCustomPages != currentCustomPages else { return }
    let currentLinks = Set(decodeUserProfileCustomPages(currentCustomPages).filter { $0.opensLink == true }.map(\.path))
    let newPages = decodeUserProfileCustomPages(newCustomPages)
    let pagesThatBecameLinks = Set(newPages.filter { $0.opensLink == true }.map(\.path)).subtracting(currentLinks)
    customPageState.reconcileCustomPagePaths(Set(newPages.map(\.path)).subtracting(pagesThatBecameLinks))
    currentCustomPages = newCustomPages
    setNeedsHostedViewUpdate()
  }

  func navigateCustomPage(action: String, routeKey: String?) {
    customPageState.navigate(action: action, routeKey: routeKey)
  }

  func customRows() -> [ClerkUserProfileCustomRowConfig] {
    parseUserProfileCustomPages(currentCustomPages, pageCount: customPageState.views.count)
  }

  override func hostedControllerWillBeDiscarded() {
    customPageState.openRoutesDidChange([])
  }

#if RCT_NEW_ARCH_ENABLED
  override public func mountChildComponentView(_ childComponentView: UIView, index: Int) {
    customPageState.insertView(childComponentView, at: index)
    setNeedsHostedViewUpdate()
  }

  override public func unmountChildComponentView(_ childComponentView: UIView, index: Int) {
    customPageState.removeView(childComponentView)
    setNeedsHostedViewUpdate()
  }
#else
  override public func insertReactSubview(_ subview: UIView!, at atIndex: Int) {
    super.insertReactSubview(subview, at: atIndex)
    customPageState.insertView(subview, at: atIndex)
    setNeedsHostedViewUpdate()
  }

  override public func removeReactSubview(_ subview: UIView!) {
    customPageState.removeView(subview)
    super.removeReactSubview(subview)
    setNeedsHostedViewUpdate()
  }

  override public func didUpdateReactSubviews() {}
#endif
}

private final class ClerkNativeHostingCoordinator {
  private weak var containerView: UIView?
  private var hostingController: UIViewController?

  var hasAttachedController: Bool {
    hostingController != nil
  }

  init(containerView: UIView) {
    self.containerView = containerView
  }

  func attach(_ controller: UIViewController) {
    detach()

    guard let containerView else { return }

    controller.view.frame = containerView.bounds
    controller.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]

    if let parentVC = findViewController(from: containerView) {
      parentVC.addChild(controller)
      containerView.addSubview(controller.view)
      controller.didMove(toParent: parentVC)
    } else {
      containerView.addSubview(controller.view)
    }

    hostingController = controller
  }

  func detach() {
    guard let controller = hostingController else { return }

    if controller.parent != nil {
      controller.willMove(toParent: nil)
    }
    controller.view.removeFromSuperview()
    if controller.parent != nil {
      controller.removeFromParent()
    }
    hostingController = nil
  }

  func suspend() {
    guard let controller = hostingController, controller.parent != nil else { return }
    controller.willMove(toParent: nil)
    controller.removeFromParent()
  }

  func resume() {
    guard let controller = hostingController, let containerView else { return }
    if controller.view.superview !== containerView {
      containerView.addSubview(controller.view)
    }
    controller.view.frame = containerView.bounds
    guard let parentVC = findViewController(from: containerView), controller.parent !== parentVC else { return }
    if controller.parent != nil {
      controller.willMove(toParent: nil)
      controller.removeFromParent()
    }
    parentVC.addChild(controller)
    controller.didMove(toParent: parentVC)
  }

  func layout() {
    guard let containerView else { return }
    hostingController?.view.frame = containerView.bounds
  }

  private func findViewController(from view: UIView) -> UIViewController? {
    var responder: UIResponder? = view
    while let nextResponder = responder?.next {
      if let vc = nextResponder as? UIViewController {
        return vc
      }
      responder = nextResponder
    }
    return nil
  }
}
