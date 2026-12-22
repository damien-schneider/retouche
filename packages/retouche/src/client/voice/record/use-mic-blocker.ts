import { useEffect, useState } from "react";

import type { CaptureProblem } from "../voice";
import { NO_MEDIA_DEVICES } from "./mic-level";

// Browsers without the Permissions API, or without its "microphone" name, only answer at the prompt.
async function micPermission(): Promise<PermissionStatus | null> {
  try {
    return await navigator.permissions.query({ name: "microphone" });
  } catch {
    return null;
  }
}

// Only a granted page sees every device, so only then does an empty list mean no microphone.
async function micFailureUnder(
  permission: PermissionStatus | null
): Promise<CaptureProblem | null> {
  if (permission?.state === "denied") {
    return "mic-denied";
  }
  if (permission?.state !== "granted") {
    return null;
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.some(({ kind }) => kind === "audioinput")
    ? null
    : "mic-missing";
}

// The microphone failure a recording would meet, when the browser already tells it before any prompt.
export function useMicBlocker(isShown: boolean): CaptureProblem | null {
  const [known, setKnown] = useState<CaptureProblem | null>(null);
  const hasMediaDevices = "mediaDevices" in navigator;

  useEffect(() => {
    if (!(isShown && hasMediaDevices)) {
      return;
    }
    let isCurrent = true;
    let permission: PermissionStatus | null = null;
    const recheck = async () => {
      const failure = await micFailureUnder(permission);
      if (isCurrent) {
        setKnown(failure);
      }
    };
    const onChange = () => {
      void recheck();
    };
    const watch = async () => {
      permission = await micPermission();
      if (isCurrent) {
        permission?.addEventListener("change", onChange);
        await recheck();
      }
    };
    const devices = navigator.mediaDevices;
    devices.addEventListener("devicechange", onChange);
    void watch();
    return () => {
      isCurrent = false;
      devices.removeEventListener("devicechange", onChange);
      permission?.removeEventListener("change", onChange);
    };
  }, [isShown, hasMediaDevices]);

  return hasMediaDevices ? known : NO_MEDIA_DEVICES;
}
