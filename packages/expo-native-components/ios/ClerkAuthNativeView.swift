import ExpoModulesCore
import UIKit

public class ClerkAuthNativeView: ClerkNativeViewHost {
  private var currentMode: String = "signInOrUp"
  private var currentDismissible: Bool = true
  private var currentLogoMaxHeight: CGFloat?
  let strategyState = ClerkInlineAuthStrategyState()
  let metadataState = ClerkInlineAuthMetadataState()
  let identifierState = ClerkInlineAuthIdentifierState()
  private let logoState = ClerkInlineAuthLogoState()
  private var logoBoundsObservation: NSKeyValueObservation?
  private var currentHostBackButton: Bool = false
  private var didSendDismiss = false

  let onAuthEvent = EventDispatcher()
  let onHostBack = EventDispatcher()

  func setMode(_ mode: String?) {
    let newMode = mode ?? "signInOrUp"
    guard newMode != currentMode else { return }
    currentMode = newMode
    setNeedsHostedViewUpdate()
  }

  func setDismissible(_ isDismissible: Bool?) {
    let newDismissible = isDismissible ?? true
    guard newDismissible != currentDismissible else { return }
    currentDismissible = newDismissible
    setNeedsHostedViewUpdate()
  }

  func setPreferredEmailStrategy(_ preferredEmailStrategy: String?) {
    strategyState.setPreferredEmailStrategy(preferredEmailStrategy)
  }

  func setUnsafeMetadata(_ unsafeMetadata: [String: Any]?) {
    metadataState.setUnsafeMetadata(unsafeMetadata)
  }

  func setPersistIdentifiers(_ persistIdentifiers: Bool?) {
    identifierState.setPersistIdentifiers(persistIdentifiers)
  }

  func setLogoMaxHeight(_ logoMaxHeight: CGFloat?) {
    guard logoMaxHeight != currentLogoMaxHeight else { return }
    currentLogoMaxHeight = logoMaxHeight
    setNeedsHostedViewUpdate()
  }

  func setHostBackButton(_ hostBackButton: Bool?) {
    let newHostBackButton = hostBackButton ?? false
    guard newHostBackButton != currentHostBackButton else { return }
    currentHostBackButton = newHostBackButton
    setNeedsHostedViewUpdate()
  }

  private func sendAuthEvent(type: ClerkNativeViewEvent) {
    onAuthEvent(["type": type.rawValue])
  }

  private func sendDismiss() {
    guard !didSendDismiss else { return }
    didSendDismiss = true
    sendAuthEvent(type: .dismissed)
  }

  override func hostedViewDidAttachToWindow() {
    didSendDismiss = false
  }

  override func hostedViewDidDetachFromWindow() {
    // SwiftUI dismissals detach the hosted view without calling UIKit dismiss().
    // A non-dismissible view never self-dismisses, so a detach there is the host
    // tearing the view down rather than a dismissal to report.
    guard currentDismissible else { return }
    sendDismiss()
  }

  override public func layoutSubviews() {
    super.layoutSubviews()
    guard let logoView = logoState.content?.view else { return }
    logoState.updateSize(for: logoView)
  }

#if RCT_NEW_ARCH_ENABLED
  override public func mountChildComponentView(_ childComponentView: UIView, index: Int) {
    setLogoView(childComponentView)
  }

  override public func unmountChildComponentView(_ childComponentView: UIView, index: Int) {
    removeLogoView(childComponentView)
  }
#else
  override public func insertReactSubview(_ subview: UIView!, at atIndex: Int) {
    super.insertReactSubview(subview, at: atIndex)
    setLogoView(subview)
  }

  override public func removeReactSubview(_ subview: UIView!) {
    removeLogoView(subview)
    super.removeReactSubview(subview)
  }

  override public func didUpdateReactSubviews() {}
#endif

  private func setLogoView(_ view: UIView) {
    guard logoState.content?.view !== view else { return }
    logoBoundsObservation = nil
    logoState.setView(view)
    logoBoundsObservation = view.observe(\.bounds, options: [.new]) { [weak self, weak view] _, _ in
      DispatchQueue.main.async { [weak self, weak view] in
        guard let self, let view, self.logoState.content?.view === view else { return }
        self.logoState.updateSize(for: view)
      }
    }
  }

  private func removeLogoView(_ view: UIView) {
    guard logoState.content?.view === view else { return }
    logoBoundsObservation = nil
    view.removeFromSuperview()
    logoState.removeView(view)
  }

  override func makeHostedController() -> UIViewController? {
    let hostBackAction: (() -> Void)? = currentHostBackButton
      ? { [weak self] in self?.onHostBack([:]) }
      : nil

    return ClerkNativeBridge.shared.makeAuthViewController(
      mode: currentMode,
      dismissible: currentDismissible,
      strategyState: strategyState,
      metadataState: metadataState,
      identifierState: identifierState,
      logoState: logoState,
      logoMaxHeight: currentLogoMaxHeight,
      hostBackAction: hostBackAction,
      onEvent: { [weak self] event, _ in
        if event == .dismissed {
          self?.sendDismiss()
        }
      }
    )
  }
}

public class ClerkAuthViewModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ClerkAuthView")

    View(ClerkAuthNativeView.self) {
      Events("onAuthEvent", "onHostBack")

      Prop("mode") { (view: ClerkAuthNativeView, mode: String?) in
        view.setMode(mode)
      }

      Prop("isDismissible") { (view: ClerkAuthNativeView, isDismissible: Bool?) in
        view.setDismissible(isDismissible)
      }

      Prop("preferredEmailStrategy") { (view: ClerkAuthNativeView, preferredEmailStrategy: String?) in
        view.setPreferredEmailStrategy(preferredEmailStrategy)
      }

      Prop("unsafeMetadata") { (view: ClerkAuthNativeView, unsafeMetadata: [String: Any]?) in
        view.setUnsafeMetadata(unsafeMetadata)
      }

      Prop("persistIdentifiers") { (view: ClerkAuthNativeView, persistIdentifiers: Bool?) in
        view.setPersistIdentifiers(persistIdentifiers)
      }

      Prop("logoMaxHeight") { (view: ClerkAuthNativeView, logoMaxHeight: CGFloat?) in
        view.setLogoMaxHeight(logoMaxHeight)
      }

      Prop("hostBackButton") { (view: ClerkAuthNativeView, hostBackButton: Bool?) in
        view.setHostBackButton(hostBackButton)
      }

    }
  }
}
