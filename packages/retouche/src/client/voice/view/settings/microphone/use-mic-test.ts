import { useEffect, useState } from "react";

import { type MicMeter, openMeteredMic } from "../../../record/mic-level";
import type { CaptureProblem } from "../../../voice";

interface Microphone {
  id: string;
  label: string;
}

interface MicrophoneList {
  isAllowed: boolean;
  microphones: Microphone[];
}

interface Opened {
  meter: MicMeter | null;
  problem: CaptureProblem | null;
}

export interface MicTest extends MicrophoneList, Opened {}

const SYSTEM_IDS = new Set(["communications", "default"]);
/* Chromium appends the USB vendor and product ids to a device's name: "ZV-1 (054c:0de4)". */
const USB_IDS_SUFFIX = /\s+\([\da-f]{4}:[\da-f]{4}\)$/iu;
const UNLISTED: MicrophoneList = { isAllowed: false, microphones: [] };
const CLOSED: Opened = { meter: null, problem: null };

async function listMicrophones(): Promise<MicrophoneList> {
  if (!("mediaDevices" in navigator)) {
    return UNLISTED;
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  const inputs = devices.filter(({ kind }) => kind === "audioinput");
  return {
    isAllowed: inputs.some(({ label }) => label !== ""),
    microphones: inputs
      .filter(
        ({ deviceId, label }) => label !== "" && !SYSTEM_IDS.has(deviceId)
      )
      .map(({ deviceId, label }) => ({
        id: deviceId,
        label: label.replace(USB_IDS_SUFFIX, ""),
      })),
  };
}

type ListSetter = (list: MicrophoneList) => void;

function useMicrophoneList(): [MicrophoneList | null, ListSetter] {
  const [list, setList] = useState<MicrophoneList | null>(null);
  useEffect(() => {
    const relist = async () => {
      setList(await listMicrophones());
    };
    void relist();
    if (!("mediaDevices" in navigator)) {
      return;
    }
    const devices = navigator.mediaDevices;
    const onChange = () => {
      void relist();
    };
    devices.addEventListener("devicechange", onChange);
    return () => {
      devices.removeEventListener("devicechange", onChange);
    };
  }, []);
  return [list, setList];
}

function useOpenedMic({
  isTesting,
  microphone,
  onListed,
}: {
  isTesting: boolean;
  microphone: string | null;
  onListed: ListSetter;
}): Opened {
  const [opened, setOpened] = useState<Opened>(CLOSED);
  useEffect(() => {
    if (!isTesting) {
      return;
    }
    let isCurrent = true;
    let meter: MicMeter | null = null;
    const open = async () => {
      const opening = await openMeteredMic(microphone, () => {
        setOpened({ meter: null, problem: "mic-missing" });
      });
      if (opening.kind === "open") {
        meter = opening.meter;
      }
      const listed = await listMicrophones();
      if (!isCurrent) {
        meter?.close();
        return;
      }
      onListed(listed);
      setOpened(
        opening.kind === "open"
          ? { meter: opening.meter, problem: null }
          : { meter: null, problem: opening.problem }
      );
    };
    void open();
    return () => {
      isCurrent = false;
      meter?.close();
      setOpened(CLOSED);
    };
  }, [isTesting, microphone, onListed]);
  return opened;
}

export function useMicTest(
  microphone: string | null,
  isAsked: boolean
): MicTest | null {
  const [list, setList] = useMicrophoneList();
  const isTesting = list !== null && (list.isAllowed || isAsked);
  const opened = useOpenedMic({ isTesting, microphone, onListed: setList });
  return list === null ? null : { ...list, ...opened };
}
