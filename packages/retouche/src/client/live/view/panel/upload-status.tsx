import { AlertIcon, CheckIcon, RetryIcon } from "../../../shell/icons";
import type { LiveUpload } from "../../live";

export const RETRY_NAME = "Retry";

export function UploadStatus({
  onRetry,
  upload,
}: {
  onRetry: () => void;
  upload: LiveUpload;
}) {
  return (
    <div className="dt-live-upload" data-state={upload} role="status">
      {upload === "sending" && (
        <span className="dt-voice-shimmer">Sending to this site’s team…</span>
      )}
      {upload === "sent" && (
        <>
          <CheckIcon />
          <span>Sent to this site’s team</span>
        </>
      )}
      {upload === "failed" && (
        <>
          <AlertIcon />
          <span>Couldn’t send it. It is still saved in this browser.</span>
          <button className="dt-btn" onClick={onRetry} type="button">
            <RetryIcon />
            <span>{RETRY_NAME}</span>
          </button>
        </>
      )}
    </div>
  );
}
