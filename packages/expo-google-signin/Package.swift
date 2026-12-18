// swift-tools-version: 6.0
import PackageDescription

let package = Package(
  name: "expo-google-signin",
  platforms: [
    .iOS("16.4")
  ],
  products: [
    .library(name: "ClerkGoogleSignIn", targets: ["ClerkGoogleSignIn"])
  ],
  dependencies: [
    .package(path: "../../ExpoModulesCoreHeaders"),
    .package(url: "https://github.com/google/GoogleSignIn-iOS.git", "9.0.0"..<"10.0.0"),
  ],
  targets: [
    .target(
      name: "ClerkGoogleSignIn",
      dependencies: [
        .product(name: "ExpoModulesCoreHeaders", package: "ExpoModulesCoreHeaders"),
        .product(name: "GoogleSignIn", package: "GoogleSignIn-iOS"),
      ],
      path: "ios",
      exclude: ["ClerkGoogleSignIn.podspec"]
    )
  ],
  swiftLanguageModes: [.v5]
)
