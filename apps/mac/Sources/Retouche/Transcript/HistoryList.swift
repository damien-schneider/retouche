import AppKit
import RetoucheKit
import SwiftUI

struct HistoryList: View {
  @Bindable var transcripts: Transcripts

  @FocusState private var isFocused: Bool

  var body: some View {
    List(selection: $transcripts.selection) {
      ForEach(days, id: \.start) { day in
        Section {
          ForEach(day.transcripts) { transcript in
            HistoryRow(transcript: transcript)
              .contextMenu {
                Button("Move to Trash") { moveToTrash(transcript) }
                  .disabled(transcript.isLive)
              }
          }
        } header: {
          Text(dayName(day.start))
            .foregroundStyle(.secondary)
        }
      }
    }
    .listStyle(.sidebar)
    .scrollContentBackground(.hidden)
    .focused($isFocused)
    .onAppear { isFocused = true }
    .onDeleteCommand {
      if let selected = transcripts.selected, !selected.isLive {
        moveToTrash(selected)
      }
    }
  }

  private var days: [(start: Date, transcripts: [Transcripts.Transcript])] {
    Dictionary(grouping: transcripts.all) { Calendar.current.startOfDay(for: $0.startedAt) }
      .map { (start: $0.key, transcripts: $0.value) }
      .sorted { $0.start > $1.start }
  }

  private func moveToTrash(_ transcript: Transcripts.Transcript) {
    do {
      try transcripts.moveToTrash(transcript)
    } catch {
      NSAlert(error: error).runModal()
    }
  }
}

private struct HistoryRow: View {
  let transcript: Transcripts.Transcript

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(transcript.title)
        .lineLimit(2)
        // A sidebar greys it while another app has the keyboard, which is most of the time.
        .foregroundStyle(.primary)
      HStack {
        Text(transcript.startedAt, format: .dateTime.hour().minute())
        Spacer()
        if transcript.isLive {
          Label("Recording", systemImage: "record.circle.fill")
            .foregroundStyle(.red)
        } else if case .seen(let view) = transcript.content {
          Text(Duration.milliseconds(view.lengthMs).formatted(.time(pattern: .minuteSecond)))
        }
      }
      .font(.caption)
      .monospacedDigit()
      .foregroundStyle(.secondary)
    }
    .padding(.vertical, 4)
  }
}

extension Transcripts.Transcript {
  /// The first words said, which is what the person remembers of it.
  fileprivate var title: String {
    guard case .seen(let view) = content else { return "Can't be read" }
    return view.answers.first?.sentences.first?.text ?? (view.isLive ? "Nothing said yet" : "Nothing said")
  }
}

private func dayName(_ day: Date) -> String {
  let format = DateFormatter()
  format.dateStyle = .medium
  format.doesRelativeDateFormatting = true
  return format.string(from: day)
}
