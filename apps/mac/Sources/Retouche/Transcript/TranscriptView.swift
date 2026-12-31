import RetoucheKit
import SwiftUI

/// Every recording on the left, and on the right what an agent sees of the selected one.
struct TranscriptView: View {
  let transcripts: Transcripts
  let recorder: Recorder

  @State private var problem: String?

  var body: some View {
    HStack(spacing: 0) {
      HistoryList(transcripts: transcripts)
        .frame(width: 220)
      Group {
        if let problem {
          ContentUnavailableView(
            "Your recordings can't be listed", systemImage: "exclamationmark.triangle", description: Text(problem))
        } else if let selected = transcripts.selected {
          TranscriptDetail(transcript: selected, transcripts: transcripts)
            .id(selected.id)
        } else if transcripts.isLoaded {
          ContentUnavailableView(
            "No recordings yet", systemImage: "record.circle",
            description: Text("Click Record, point at something and talk."))
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
    .task {
      do {
        try await transcripts.follow(recorder)
      } catch {
        problem = error.localizedDescription
      }
    }
  }
}

/// How the selected recording is shown.
struct TranscriptPicker: View {
  let transcripts: Transcripts

  @AppStorage(showsAgentTextKey) private var showsAgentText = false

  var body: some View {
    Picker("Show", selection: $showsAgentText) {
      Text("Conversation").tag(false)
      Text("Exact Text").tag(true)
    }
    .pickerStyle(.segmented)
    .labelsHidden()
    .fixedSize()
    .help("The exact text is what your agent reads, word for word")
    .disabled(!isReadable)
  }

  private var isReadable: Bool {
    if case .seen = transcripts.selected?.content { true } else { false }
  }
}

private let showsAgentTextKey = "showsAgentText"

private struct TranscriptDetail: View {
  let transcript: Transcripts.Transcript
  let transcripts: Transcripts

  @AppStorage(showsAgentTextKey) private var showsAgentText = false

  var body: some View {
    switch transcript.content {
    case .seen(let view):
      Group {
        if showsAgentText {
          AgentText(answers: view.answers)
            .transition(AsymmetricTransition(insertion: .arrival, removal: .identity))
        } else {
          Conversation(view: view) { transcripts.picture($0, of: transcript.id) }
            .transition(.identity)
        }
      }
      .animation(.arrival, value: showsAgentText)
    case .unreadable(let reason):
      ContentUnavailableView(
        "This recording can't be read", systemImage: "exclamationmark.triangle", description: Text(reason))
    }
  }
}

/// Word for word what the agent reads, one answer after the other.
private struct AgentText: View {
  let answers: [AgentAnswer]

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 20) {
        ForEach(answers.indices, id: \.self) { index in
          if index > 0 {
            Divider()
          }
          Text(answers[index].text)
            .lineSpacing(3)
            .textSelection(.enabled)
        }
      }
      .frame(maxWidth: Conversation.width, alignment: .leading)
      .frame(maxWidth: .infinity)
      .padding(.horizontal, 20)
      .padding(.vertical, 28)
    }
    .hazyEdges()
  }
}
