// swift-tools-version: 6.0
import PackageDescription

let package = Package(
  name: "expo-native-components",
  platforms: [
    .iOS(.v17)
  ],
  products: [
    .library(name: "ClerkExpo", targets: ["ClerkExpo"])
  ],
  dependencies: [
    .package(path: "../../ExpoModulesCoreHeaders"),
    .package(url: "https://github.com/clerk/clerk-ios.git", exact: "1.8.1"),
  ],
  targets: [
    .target(
      name: "ClerkExpo",
      dependencies: [
        .product(name: "ExpoModulesCoreHeaders", package: "ExpoModulesCoreHeaders"),
        .product(name: "ClerkKit", package: "clerk-ios"),
        .product(name: "ClerkKitUI", package: "clerk-ios"),
      ],
      path: "ios",
      exclude: ["ClerkExpo.podspec", "Tests"],
      swiftSettings: [.define("RCT_NEW_ARCH_ENABLED")]
    )
  ],
  swiftLanguageModes: [.v5]
)
