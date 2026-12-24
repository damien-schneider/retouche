import { useState } from "react";

import { AlertIcon, Svg } from "../../../shell/icons";

export const DOWNLOAD_NAME = "Download file";

type DownloadStep = "failed" | "idle" | "preparing";

function DownloadIcon() {
  return (
    <Svg>
      <path d="M12 4v11M7.5 10.75 12 15.25l4.5-4.5M5 19.5h14" />
    </Svg>
  );
}

function DownloadFailed() {
  return (
    <span className="dt-voice-reason" role="alert">
      <AlertIcon />
      <span>Retouche couldn’t make the file. Try again.</span>
    </span>
  );
}

// `look` is "icon" where the row around it already says which recording it is.
export function DownloadButton({
  look = "text",
  onDownload,
}: {
  look?: "icon" | "text";
  onDownload: () => Promise<void>;
}) {
  const [step, setStep] = useState<DownloadStep>("idle");
  const isIcon = look === "icon";
  const download = async () => {
    if (step === "preparing") {
      return;
    }
    setStep("preparing");
    try {
      await onDownload();
      setStep("idle");
    } catch {
      setStep("failed");
    }
  };
  return (
    <>
      <button
        aria-busy={step === "preparing"}
        aria-label={isIcon ? DOWNLOAD_NAME : undefined}
        className={isIcon ? "icon-btn" : "dt-btn"}
        onClick={() => {
          void download();
        }}
        title={isIcon ? DOWNLOAD_NAME : undefined}
        type="button"
      >
        <DownloadIcon />
        {!isIcon && <span>{DOWNLOAD_NAME}</span>}
      </button>
      {step === "failed" && <DownloadFailed />}
    </>
  );
}
