import type { LiveMoment, LiveSession } from "../../../live/live-protocol";
import { terminalLine } from "../terminal/terminal-text";

function shownFact(fact: string | null): string | null {
  return fact === null ? null : terminalLine(fact);
}

export function shownMoment(moment: LiveMoment): LiveMoment {
  const { ariaLabel, placeholder, role, stamps, tag, textContent } =
    moment.element;
  return {
    ...moment,
    element: {
      ariaLabel: shownFact(ariaLabel),
      placeholder: shownFact(placeholder),
      role: shownFact(role),
      stamps,
      tag: terminalLine(tag),
      textContent: terminalLine(textContent),
    },
    page: terminalLine(moment.page),
  };
}

/** `session` in the words the terminal shows, so an agent gets nothing the person approving could not see. */
export function shownSession(session: LiveSession): LiveSession {
  return {
    ...session,
    language: terminalLine(session.language),
    moments: session.moments.map(shownMoment),
    passages: session.passages.map((passage) => ({
      ...passage,
      page: terminalLine(passage.page),
      text: terminalLine(passage.text),
    })),
    shots: session.shots.map((shot) => ({
      ...shot,
      page: terminalLine(shot.page),
    })),
  };
}
