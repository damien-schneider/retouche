import AppKit
import RetoucheKit
import SwiftUI

/// Retouche on screen: what is missing before the first recording, then Record, then Stop. It goes where it is dragged.
/// One surface, which grows to hold what it has to ask or tell, and the transcript.
struct RecordBar: View {
  /// Half the height of the bar alone, which is then a capsule.
  private static let shape = RoundedRectangle(cornerRadius: 20, style: .continuous)

  let controls: Controls

  @Environment(\.accessibilityReduceMotion) private var reducesMotion

  var body: some View {
    let phase = controls.recorder.phase
    let pane = controls.pane
    let open = pane.isOpen ? pane.size : nil
    let change: Animation? = reducesMotion ? nil : .smooth(duration: TranscriptPane.duration)
    VStack(alignment: .leading, spacing: 0) {
      if let transcripts = pane.transcripts {
        TranscriptView(transcripts: transcripts, recorder: controls.recorder)
          .safeAreaPadding(.top, GrabStrip.height)
          .overlay(alignment: .top) { GrabStrip() }
          .backgroundStyle(Color.pane)
          .transition(.focus)
      }
      VStack(alignment: .leading, spacing: 0) {
        BarNotice(controls: controls)
        if controls.missing.isEmpty || pane.isOpen {
          HStack(spacing: 12) {
            BarContent(phase: phase, controls: controls)
            if let transcripts = pane.transcripts {
              Spacer(minLength: 0)
              TranscriptPicker(transcripts: transcripts)
                .padding(.trailing, 8)
                .transition(.focus)
            }
          }
          .padding(4)
          .transition(.focus)
        }
      }
      .contentShape(.rect)
      .gesture(WindowDragGesture())
    }
    .frame(width: open?.width, height: open?.height, alignment: .bottomLeading)
    .clipShape(Self.shape)
    .overlay {
      if pane.isOpen {
        ResizeEdges(pane: pane)
      }
    }
    // Glass alone turns light over a white page, where white text is lost.
    .background(pane.isOpen ? Color.pane : .black.opacity(0.78), in: Self.shape)
    .glassEffect(.regular, in: Self.shape)
    .font(.system(size: 13, weight: .medium))
    .allowsWindowActivationEvents(true)
    .contextMenu { MenuContent(controls: controls) }
    .onExitCommand(perform: pane.close)
    .animation(change, value: phase)
    .animation(change, value: controls.missing)
    .animation(change, value: controls.needsMistralKey)
    .animation(change, value: pane.isOpen)
    .padding(barMargin)
    // The bar grows and shrinks from its left, so Stop comes under the pointer that clicked Record.
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
    .task { await controls.loadHearings() }
    .task(id: controls.missing.isEmpty) { await controls.waitForPermissions() }
  }
}

extension Color {
  /// Behind the transcript, opaque: it is read for longer than the bar.
  fileprivate static let pane = Color(white: 0.11)
}

/// What keeps the person from recording, above the button it disables.
private struct BarNotice: View {
  let controls: Controls

  var body: some View {
    Group {
      if !controls.missing.isEmpty {
        PermissionsCard(missing: controls.missing)
      } else if controls.needsMistralKey {
        MistralKeyCard(controls: controls)
      } else if case .idle(let problem?) = controls.recorder.phase {
        Label(problem.message, systemImage: "exclamationmark.triangle.fill")
          .frame(maxWidth: 380, alignment: .leading)
          .fixedSize(horizontal: false, vertical: true)
      }
    }
    .padding(16)
    .transition(.focus)
  }
}

/// Moves the window from the top of the transcript, as a title bar would.
private struct GrabStrip: View {
  static let height: CGFloat = 14

  var body: some View {
    Color.clear
      .frame(height: Self.height)
      .contentShape(.rect)
      .gesture(WindowDragGesture())
  }
}

/// The edges that move when the pane is resized. The bar holds the two others.
private struct ResizeEdges: View {
  private static let thickness: CGFloat = 5
  private static let cornerSide: CGFloat = 16

  let pane: TranscriptPane

  var body: some View {
    ZStack(alignment: .topTrailing) {
      ResizeEdge(pane: pane, position: .top)
        .frame(height: Self.thickness)
      ResizeEdge(pane: pane, position: .trailing)
        .frame(width: Self.thickness)
      ResizeEdge(pane: pane, position: .topTrailing)
        .frame(width: Self.cornerSide, height: Self.cornerSide)
    }
  }
}

private struct ResizeEdge: View {
  let pane: TranscriptPane
  let position: FrameResizePosition

  /// From the pointer to the top right of the pane, for as long as it is dragged.
  @State private var grip: CGSize?

  var body: some View {
    Color.clear
      .contentShape(.rect)
      .pointerStyle(.frameResize(position: position))
      .gesture(
        DragGesture(minimumDistance: 0)
          .onChanged { _ in drag() }
          .onEnded { _ in grip = nil })
  }

  /// Follows the pointer on the screen: the window it is in moves under it.
  private func drag() {
    guard let frame = pane.frame else { return }
    let pointer = NSEvent.mouseLocation
    let grip = grip ?? CGSize(width: frame.maxX - pointer.x, height: frame.maxY - pointer.y)
    self.grip = grip
    pane.resize(
      toTopRight: CGPoint(
        x: position == .top ? frame.maxX : pointer.x + grip.width,
        y: position == .trailing ? frame.maxY : pointer.y + grip.height))
  }
}

private struct BarContent: View {
  let phase: Recorder.Phase
  let controls: Controls

  var body: some View {
    ZStack(alignment: .leading) {
      switch phase {
      case .idle:
        HStack(spacing: 2) {
          Button(action: controls.record) {
            MainLabel(text: "Record", symbol: "record.circle.fill")
          }
          .disabled(!controls.canRecord)
          HearingMenu(controls: controls)
          TranscriptToggle(pane: controls.pane)
          MoreMenu(controls: controls)
        }
        .transition(.focus)
      case .preparing(let download?):
        ProgressView("Downloading the language from Apple…", value: download)
          .padding(8)
          .transition(.focus)
      case .preparing:
        WaitingLabel(text: controls.hearing == .mistralOnThisMac ? "Loading Mistral…" : "Starting…")
          .transition(.focus)
      case .recording(let recording):
        HStack(spacing: 2) {
          Button(action: controls.recorder.stop) {
            MainLabel(text: "Stop", symbol: "stop.fill")
          }
          Text(Duration.seconds(recording.seconds).formatted(.time(pattern: .minuteSecond)))
            .monospacedDigit()
            .padding(.horizontal, 8)
          if let hearing = controls.hearing {
            HearingLabel(hearing: hearing)
              .foregroundStyle(.secondary)
              .padding(.horizontal, 8)
          }
          CopyPromptButton()
          TranscriptToggle(pane: controls.pane)
          MoreMenu(controls: controls)
        }
        .transition(.focus)
      case .stopping:
        WaitingLabel(text: "Writing your last words…")
          .transition(.focus)
      }
    }
    .buttonStyle(BarButtonStyle())
    .frame(minHeight: 32)
    .fixedSize()
  }
}

private struct MainLabel: View {
  let text: String
  let symbol: String

  var body: some View {
    HStack(spacing: 6) {
      Image(systemName: symbol)
        .foregroundStyle(.red)
      Text(text)
    }
  }
}

private struct WaitingLabel: View {
  let text: String

  var body: some View {
    HStack(spacing: 8) {
      ProgressView()
        .controlSize(.small)
      Text(text)
    }
    .padding(.horizontal, 10)
  }
}

private struct HearingMenu: View {
  let controls: Controls

  var body: some View {
    if let hearing = controls.hearing {
      Menu {
        HearingChoices(controls: controls)
      } label: {
        HStack(spacing: 6) {
          HearingLabel(hearing: hearing)
          Image(systemName: "chevron.down")
            .font(.system(size: 9, weight: .bold))
            .foregroundStyle(.secondary)
        }
      }
      .menuStyle(.button)
      .menuIndicator(.hidden)
      .help("What writes your words")
      .accessibilityLabel("Transcribe with \(hearing.fullName)")
    }
  }
}

private struct HearingLabel: View {
  let hearing: Hearing

  var body: some View {
    HStack(spacing: 6) {
      Image(systemName: "waveform")
      Text(hearing.fullName)
    }
  }
}

private struct MoreMenu: View {
  let controls: Controls

  var body: some View {
    Menu {
      AppChoices(controls: controls)
    } label: {
      Image(systemName: "ellipsis")
    }
    .menuStyle(.button)
    .menuIndicator(.hidden)
    .accessibilityLabel("More")
  }
}

private struct CopyPromptButton: View {
  @State private var copies = 0
  @State private var isCopied = false

  var body: some View {
    Button {
      if copyAgentPrompt() {
        copies += 1
      }
    } label: {
      // Both take their room, so the bar keeps its size.
      ZStack {
        Text("Copy prompt").opacity(isCopied ? 0 : 1)
        Text("Copied").opacity(isCopied ? 1 : 0)
      }
      .animation(.smooth(duration: 0.2), value: isCopied)
    }
    .help("Paste it to your agent, so it follows what you point at and say")
    .accessibilityLabel(isCopied ? "Copied" : "Copy prompt for your agent")
    .task(id: copies) {
      guard copies > 0 else { return }
      isCopied = true
      try? await Task.sleep(for: .seconds(2))
      if !Task.isCancelled {
        isCopied = false
      }
    }
  }
}

private struct TranscriptToggle: View {
  let pane: TranscriptPane

  var body: some View {
    Button(action: pane.toggle) {
      Image(systemName: pane.isOpen ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right")
        .contentTransition(.symbolEffect(.replace))
    }
    .help(pane.isOpen ? "Back to the bar alone" : "What your agent sees, now and in earlier recordings")
    .accessibilityLabel(pane.isOpen ? "Hide transcript" : "Show transcript")
    .keyboardShortcut(pane.isOpen ? KeyboardShortcut("w") : nil)
  }
}

private struct BarButtonStyle: ButtonStyle {
  @Environment(\.isEnabled) private var isEnabled
  @State private var isHovered = false

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .padding(.horizontal, 12)
      .frame(minHeight: 32)
      .background(.primary.opacity(isHovered && isEnabled ? 0.12 : 0), in: .capsule)
      .contentShape(.capsule)
      .opacity(isEnabled ? 1 : 0.4)
      .scaleEffect(configuration.isPressed ? 0.97 : 1)
      .animation(.easeOut(duration: 0.1), value: configuration.isPressed)
      .animation(.easeOut(duration: 0.15), value: isHovered)
      .onHover { isHovered = $0 }
  }
}

extension RecorderProblem {
  fileprivate var message: String {
    switch self {
    case .disk: "The recording can't be saved. Check the free space on your disk, then record again."
    case .language: "This language didn't download. Check your connection, then record again."
    case .localModel: "Mistral stopped on this Mac. What you said before is kept. Record again, or pick another model."
    case .mistral(let reason): "Mistral stopped: \(reason). What you said before is kept. Record again, or pick another model."
    case .mistralKeyRefused: "Mistral refused your key."
    case .mistralKeyUnreadable:
      "macOS kept your Mistral key from Retouche. Record again, and allow it if macOS asks."
    case .mistralUnreachable:
      "Mistral can't be reached. What you said before is kept. Check your connection, then record again."
    case .microphone: "No microphone answers. Plug one in or pick one in System Settings, then record again."
    case .speech: "Your words can't be written in this language. Pick another one, or record again."
    }
  }
}
