// swift-tools-version: 6.0
import PackageDescription

let package = Package(
  name: "expo-biometrics",
  platforms: [
    .iOS("16.4")
  ],
  products: [
    .library(name: "ClerkExpoBiometrics", targets: ["ClerkExpoBiometrics"])
  ],
  dependencies: [
    .package(path: "../../ExpoModulesCoreHeaders")
  ],
  targets: [
    .target(
      name: "ClerkExpoBiometrics",
      dependencies: [
        .product(name: "ExpoModulesCoreHeaders", package: "ExpoModulesCoreHeaders")
      ],
      path: "ios",
      exclude: ["ClerkExpoBiometrics.podspec", "Tests"],
      linkerSettings: [
        .linkedFramework("CryptoKit"),
        .linkedFramework("LocalAuthentication"),
        .linkedFramework("Security"),
      ]
    )
  ],
  swiftLanguageModes: [.v5]
)
