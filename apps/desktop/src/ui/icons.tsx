import {
  SOLID,
  Svg,
} from "../../../../packages/retouche/src/client/shell/icons";

export {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  CopyIcon,
  OrbMicIcon,
  TrashIcon,
} from "../../../../packages/retouche/src/client/shell/icons";

/** What was said, line by line, and the thing pointed at meanwhile. */
export function TranscriptIcon() {
  return (
    <Svg>
      <path d="M3 5.75h9.5M3 12h18M3 18.25h7.5M14.5 18.25H21" />
      <circle className="fill-pointed" cx="18" cy="5.75" r="3" stroke="none" />
    </Svg>
  );
}

export function WindowIcon() {
  return (
    <Svg>
      <rect height="15" rx="3.5" width="18" x="3" y="4.5" />
      <path d="M3 9.5h18" />
      <circle cx="6.5" cy="7" r="1" {...SOLID} />
    </Svg>
  );
}

export function PointerIcon() {
  return (
    <Svg>
      <path d="M5.5 5.5 18.75 10l-5.75 3-3 5.75Z" />
    </Svg>
  );
}

export function ScreenIcon() {
  return (
    <Svg>
      <rect height="12" rx="2.5" width="18" x="3" y="4.5" />
      <path d="M9 20h6" />
    </Svg>
  );
}

export function SunIcon() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.65 5.65 6.7 6.7M17.3 17.3l1.05 1.05M5.65 18.35 6.7 17.3M17.3 6.7l1.05-1.05" />
    </Svg>
  );
}

export function MoonIcon() {
  return (
    <Svg>
      <path d="M20 14.2A8.25 8.25 0 0 1 9.8 4 8.25 8.25 0 1 0 20 14.2Z" />
    </Svg>
  );
}
