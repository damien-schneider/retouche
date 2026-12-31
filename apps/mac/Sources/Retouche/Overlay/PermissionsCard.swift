import SwiftUI

struct PermissionsCard: View {
  let missing: [Permission]

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("Allow Retouche to see and hear")
        .font(.headline)
      ForEach(missing) { permission in
        HStack {
          VStack(alignment: .leading, spacing: 2) {
            Text(permission.name)
            Text(permission.use)
              .font(.caption)
              .foregroundStyle(.secondary)
          }
          Spacer()
          Button("Allow…") {
            Task { await permission.ask() }
          }
          .accessibilityLabel("Allow \(permission.name)")
        }
      }
    }
    .frame(width: 320)
  }
}
