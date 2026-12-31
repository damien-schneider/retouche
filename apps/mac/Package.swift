// swift-tools-version: 6.2
import PackageDescription

let concurrency: [SwiftSetting] = [
  .enableUpcomingFeature("NonisolatedNonsendingByDefault"),
  .enableUpcomingFeature("InferIsolatedConformances"),
]

let package = Package(
  name: "Retouche",
  platforms: [.macOS(.v26)],
  targets: [
    .target(name: "RetoucheKit", swiftSettings: concurrency),
    .executableTarget(
      name: "Retouche",
      dependencies: ["RetoucheKit"],
      swiftSettings: concurrency + [.defaultIsolation(MainActor.self)]
    ),
    .testTarget(name: "RetoucheKitTests", dependencies: ["RetoucheKit"], swiftSettings: concurrency),
  ]
)
