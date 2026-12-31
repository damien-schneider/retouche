import RetoucheKit
import SwiftUI

/// Asks for the key Mistral online needs.
struct MistralKeyCard: View {
  let controls: Controls

  @State private var key = ""
  @State private var isChecking = false
  @State private var problem: MistralKeyProblem?

  var body: some View {
    let problem = problem ?? (controls.isMistralKeyRefused ? .refused : nil)
    VStack(alignment: .leading, spacing: 12) {
      Text("Your Mistral key")
        .font(.headline)
      HStack {
        SecureField("Paste it here", text: $key)
          .textFieldStyle(.roundedBorder)
          .onSubmit(save)
        Button("Save", action: save)
          // Never the field: it would lose the keyboard, and a refused key is pasted over.
          .disabled(key.isEmpty || isChecking)
      }
      Text(problem?.message ?? "Your voice is sent to Mistral, which bills you for it. The key is encrypted in your Mac's Keychain.")
        .font(.caption)
        .foregroundStyle(problem == nil ? Color.white.opacity(0.75) : .orange)
        // The rest stays where it is when an error takes its place.
        .lineLimit(2, reservesSpace: true)
      HStack {
        Link("Get a key", destination: URL(string: "https://console.mistral.ai/api-keys")!)
        Spacer()
        if isChecking {
          ProgressView()
            .controlSize(.small)
            .accessibilityLabel("Checking the key with Mistral")
        }
      }
    }
    .frame(width: 320)
  }

  private func save() {
    guard !key.isEmpty, !isChecking else { return }
    isChecking = true
    problem = nil
    Task {
      do throws(MistralKeyProblem) {
        try await controls.saveMistralKey(key)
        key = ""
      } catch {
        problem = error
      }
      isChecking = false
    }
  }
}

extension MistralKeyProblem {
  fileprivate var message: String {
    switch self {
    case .notSaved: "macOS didn't save the key in your Keychain. Unlock it, then save again."
    case .refused: "Mistral refused this key. Copy it again, then paste it here."
    case .unreachable: "Mistral can't be reached to check this key. Check your connection, then save again."
    }
  }
}
