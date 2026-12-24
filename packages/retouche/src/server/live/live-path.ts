export type LivePath =
  | { kind: "code" }
  | { kind: "pair" }
  | { kind: "session"; session: string }
  | { kind: "sessions" }
  | { kind: "shot"; session: string; shot: string }
  | { kind: "transcribers" }
  | { kind: "transcript" };

const ID = String.raw`[\w-]{1,64}`;

// A page names its session by its id, the reader by the `<owner>.<session>` key of the listing.
const SESSION_NAMES = { id: ID, key: String.raw`${ID}\.${ID}` } as const;

type SessionNaming = keyof typeof SESSION_NAMES;

interface PathPatterns {
  session: RegExp;
  shot: RegExp;
}

function patternsOf(session: string): PathPatterns {
  return {
    session: new RegExp(`/sessions/(?<session>${session})$`),
    shot: new RegExp(`/sessions/(?<session>${session})/shots/(?<shot>${ID})$`),
  };
}

const PATTERNS: Record<SessionNaming, PathPatterns> = {
  id: patternsOf(SESSION_NAMES.id),
  key: patternsOf(SESSION_NAMES.key),
};

const FIXED_PATHS = [
  "code",
  "pair",
  "sessions",
  "transcribers",
  "transcript",
] as const;

/** What the wire calls the end of `pathname`, whatever path the app mounts it under. */
export function livePath(
  pathname: string,
  naming: SessionNaming
): LivePath | null {
  const patterns = PATTERNS[naming];
  const { session: owner, shot } = patterns.shot.exec(pathname)?.groups ?? {};
  if (owner !== undefined && shot !== undefined) {
    return { kind: "shot", session: owner, shot };
  }
  const { session } = patterns.session.exec(pathname)?.groups ?? {};
  if (session !== undefined) {
    return { kind: "session", session };
  }
  const kind = FIXED_PATHS.find((each) => pathname.endsWith(`/${each}`));
  return kind === undefined ? null : { kind };
}
