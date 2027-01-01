import ExpoModulesCore
import UIKit

public class ClerkUserProfileNativeView: ClerkUserProfileCustomPageHost {
  private var currentDismissible: Bool = true
  private var currentHostBackButton: Bool = false
  private var currentLayout: String?
  private var didSendDismiss = false
  private let hostModel = ClerkUserProfileHostModel()

  let onProfileEvent = EventDispatcher()
  let onHostBack = EventDispatcher()
  let onCustomPageEvent = EventDispatcher()

  override var customPageEventDispatcher: EventDispatcher? { onCustomPageEvent }

  func setDismissible(_ isDismissible: Bool?) {
    let newDismissible = isDismissible ?? true
    guard newDismissible != currentDismissible else { return }
    currentDismissible = newDismissible
    setNeedsHostedViewUpdate()
  }

  func setHostBackButton(_ hostBackButton: Bool?) {
    let newHostBackButton = hostBackButton ?? false
    guard newHostBackButton != currentHostBackButton else { return }
    currentHostBackButton = newHostBackButton
    setNeedsHostedViewUpdate()
  }

  func setLayout(_ layout: String?) {
    guard layout != currentLayout else { return }
    currentLayout = layout
    setNeedsHostedViewUpdate()
  }

  private func sendProfileEvent(type: ClerkNativeViewEvent) {
    onProfileEvent(["type": type.rawValue])
  }

  private func sendDismissIfNeeded() {
    // SwiftUI dismissals detach the hosted view without calling UIKit dismiss().
    guard currentDismissible, !didSendDismiss else { return }
    didSendDismiss = true
    sendProfileEvent(type: .dismissed)
  }

  override func hostedViewDidAttachToWindow() {
    didSendDismiss = false
  }

  override func hostedViewDidDetachFromWindow() {
    sendDismissIfNeeded()
  }

  override var keepsHostedControllerWhileDetached: Bool { true }

  override func updateHostedControllerInPlace() -> Bool {
    applyProps()
    return true
  }

  private func applyProps() {
    hostModel.dismissible = currentDismissible
    hostModel.hostBackAction = currentHostBackButton
      ? { [weak self] in self?.onHostBack([:]) }
      : nil
    hostModel.customRows = customRows()
    hostModel.layout = currentLayout
  }

  override func makeHostedController() -> UIViewController? {
    applyProps()
    return ClerkNativeBridge.shared.makeUserProfileViewController(
      model: hostModel,
      customPageState: customPageState,
      onDismiss: { [weak self] in self?.sendDismissIfNeeded() }
    )
  }
}

public class ClerkUserProfileViewModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ClerkUserProfileView")

    View(ClerkUserProfileNativeView.self) {
      Events("onProfileEvent", "onCustomPageEvent", "onHostBack")

      Prop("isDismissible") { (view: ClerkUserProfileNativeView, isDismissible: Bool?) in
        view.setDismissible(isDismissible)
      }

      Prop("hostBackButton") { (view: ClerkUserProfileNativeView, hostBackButton: Bool?) in
        view.setHostBackButton(hostBackButton)
      }

      Prop("customPages") { (view: ClerkUserProfileNativeView, customPages: String?) in
        view.setCustomPages(customPages)
      }

      Prop("layout") { (view: ClerkUserProfileNativeView, layout: String?) in
        view.setLayout(layout)
      }

      AsyncFunction("navigateCustomPage") {
        (view: ClerkUserProfileNativeView, action: String, routeKey: String?) in
        view.navigateCustomPage(action: action, routeKey: routeKey)
      }
    }
  }
}
