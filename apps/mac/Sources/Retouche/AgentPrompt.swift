import AppKit

/// The script in this app that runs the `retouche` command.
let agentScript: String = {
  guard let script = Bundle.main.path(forResource: "retouche", ofType: nil) else {
    fatalError("Not a bundle made by scripts/build-app.ts")
  }
  return script
}()

private let agentPrompt = """
  I'm recording my screen and my voice with Retouche. Run `"\(agentScript)" look` to read what I point at and what I say: \
  each element, the page and app it is in, the project folder that serves it, and pictures.

  Follow along while I talk: each answer ends with the command that waits for what comes next. Run it again and \
  again until the recording is finished. I can switch between projects, so make each change in the project of the \
  element I point at.
  """

/// Tells whether it is on the clipboard.
@discardableResult
func copyAgentPrompt() -> Bool {
  NSPasteboard.general.clearContents()
  return NSPasteboard.general.setString(agentPrompt, forType: .string)
}
