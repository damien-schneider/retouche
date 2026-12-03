const WAVE = [5, 9, 13, 8, 11, 6];
const BRACKETS =
  "M16 64v-4a2 2 0 0 1 2-2h4m60 0h4a2 2 0 0 1 2 2v4m0 22v4a2 2 0 0 1-2 2h-4m-60 0h-4a2 2 0 0 1-2-2v-4";
const TARGET = { height: 22, rx: 6, width: 60, x: 22, y: 64 } as const;

function PicturePage() {
  return (
    <g className="dt-voice-picture-page">
      <rect height="104" rx="10" width="150" x="8" y="8" />
      <rect
        className="dt-voice-picture-title"
        height="7"
        rx="3.5"
        width="52"
        x="22"
        y="22"
      />
      <rect
        className="dt-voice-picture-line"
        height="4"
        rx="2"
        width="110"
        x="22"
        y="37"
      />
      <rect
        className="dt-voice-picture-line"
        height="4"
        rx="2"
        width="80"
        x="22"
        y="46"
      />
      <rect className="dt-voice-picture-element" {...TARGET} />
      <rect className="dt-voice-picture-target" {...TARGET} />
      <rect className="dt-voice-picture-flash" {...TARGET} />
      <path className="dt-voice-picture-frame" d={BRACKETS} />
    </g>
  );
}

function SpeechBubble() {
  return (
    <g className="dt-voice-picture-speech">
      <rect height="22" rx="11" width="50" x="96" y="82" />
      {WAVE.map((height, index) => (
        <rect
          height={height}
          key={`${index.toString()}-${height.toString()}`}
          rx="1.25"
          width="2.5"
          x={105 + index * 6}
          y={93 - height / 2}
        />
      ))}
    </g>
  );
}

function FeedbackCard() {
  return (
    <g className="dt-voice-picture-card">
      <rect height="96" rx="9" width="82" x="170" y="14" />
      <rect
        className="dt-voice-picture-thumb"
        height="40"
        rx="5"
        width="66"
        x="178"
        y="22"
      />
      <g className="dt-voice-picture-said">
        <rect height="4" rx="2" width="62" x="178" y="72" />
        <rect height="4" rx="2" width="50" x="178" y="81" />
        <rect height="4" rx="2" width="30" x="178" y="90" />
      </g>
    </g>
  );
}

function PictureCursor() {
  return (
    <g className="dt-voice-picture-cursor-x">
      <g className="dt-voice-picture-cursor-y">
        <path
          className="dt-voice-picture-cursor"
          d="M0 0v16.5l4.3-4.1 2.9 6.5 2.8-1.2-2.8-6.4H13z"
        />
      </g>
    </g>
  );
}

export function StartPicture() {
  return (
    <svg
      aria-hidden="true"
      className="dt-voice-picture"
      fill="none"
      viewBox="0 0 260 124"
    >
      <PicturePage />
      <FeedbackCard />
      <g className="dt-voice-picture-shot">
        <rect className="dt-voice-picture-target" {...TARGET} />
        <path className="dt-voice-picture-frame" d={BRACKETS} />
      </g>
      <SpeechBubble />
      <PictureCursor />
    </svg>
  );
}
