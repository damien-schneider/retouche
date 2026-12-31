import { useActionState, useState } from "react";

import { commands, type MistralKeyProblem } from "../../app/contract.gen";
import { SolidButton } from "../../ui/buttons";

const PROBLEMS: Record<MistralKeyProblem, string> = {
  notSaved:
    "macOS didn't save the key in your Keychain. Unlock it, then save again.",
  refused: "Mistral refused this key. Copy it again, then paste it here.",
  unreachable:
    "Mistral can't be reached to check this key. Check your connection, then save again.",
};

export function MistralKeyCard({ isRefused }: { isRefused: boolean }) {
  const [key, setKey] = useState("");
  const [found, save, isSaving] = useActionState<MistralKeyProblem | null>(
    async () => await problemSaving(key.trim()),
    isRefused ? "refused" : null
  );
  const problem = isSaving ? null : found;
  return (
    <form action={save}>
      <label className="font-semibold" htmlFor="mistral-key">
        Your Mistral key
      </label>
      <div className="mt-2 flex items-center gap-2">
        <input
          aria-describedby="mistral-key-note"
          aria-invalid={problem !== null}
          autoComplete="off"
          autoFocus
          className="bg-fill inset-ring-line placeholder:text-soft aria-invalid:inset-ring-problem h-7 min-w-0 grow rounded-lg px-2.5 inset-ring outline-offset-0 select-text"
          id="mistral-key"
          onChange={(event) => {
            setKey(event.target.value);
          }}
          placeholder="Paste it here"
          readOnly={isSaving}
          spellCheck={false}
          type="password"
          value={key}
        />
        <SolidButton disabled={isSaving || key.trim() === ""} type="submit">
          Save
        </SolidButton>
      </div>
      <p
        className="text-small text-soft data-problem:text-problem mt-2 min-h-[2lh] text-pretty"
        data-problem={problem === null ? undefined : true}
        id="mistral-key-note"
        role="status"
      >
        {note(isSaving, problem)}
      </p>
      <GetKeyLink />
    </form>
  );
}

function GetKeyLink() {
  return (
    <button
      className="text-small hover:text-soft mt-1.5 rounded underline underline-offset-2"
      onClick={() => {
        void commands.openMistralKeys();
      }}
      type="button"
    >
      Get a key
    </button>
  );
}

async function problemSaving(key: string): Promise<MistralKeyProblem | null> {
  const saved = await commands.saveMistralKey(key);
  return saved.status === "error" ? saved.error : null;
}

function note(isSaving: boolean, problem: MistralKeyProblem | null): string {
  if (isSaving) {
    return "Checking the key with Mistral…";
  }
  return problem === null
    ? "Your voice is sent to Mistral, which bills you for it. The key is encrypted in your Mac's Keychain."
    : PROBLEMS[problem];
}
