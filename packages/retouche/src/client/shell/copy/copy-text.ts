type CopiedText = Promise<string> | string;

async function textBlob(text: CopiedText): Promise<Blob> {
  return new Blob([await text], { type: "text/plain" });
}

// Handing the clipboard a pending text keeps the press's permission to write while the text settles.
async function writeClipboard(text: CopiedText): Promise<void> {
  if (typeof ClipboardItem === "undefined") {
    await navigator.clipboard.writeText(await text);
    return;
  }
  const item = new ClipboardItem({ "text/plain": textBlob(text) });
  await navigator.clipboard.write([item]);
}

// Answering the copy event needs no selected text, so the page keeps its focus and its selection.
// WebKit returns false from the command even when it copied: only the event tells.
function runCopyCommand(text: string): boolean {
  let isCopied = false;
  const answer = (event: ClipboardEvent) => {
    if (event.clipboardData) {
      event.clipboardData.setData("text/plain", text);
      event.preventDefault();
      event.stopImmediatePropagation();
      isCopied = true;
    }
  };
  window.addEventListener("copy", answer, true);
  try {
    document.execCommand("copy");
  } finally {
    window.removeEventListener("copy", answer, true);
  }
  return isCopied;
}

/** Copies text, and throws when the browser refuses every way to do it. */
export async function copyText(text: CopiedText): Promise<void> {
  try {
    await writeClipboard(text);
  } catch (error) {
    // Plain http has no clipboard API, and an iframe can refuse it: the old command still works in both.
    if (!runCopyCommand(await text)) {
      throw error;
    }
  }
}
