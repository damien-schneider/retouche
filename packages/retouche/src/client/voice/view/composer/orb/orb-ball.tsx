import { startOrb } from "./orb-loop";

// The orb's body: a shaded sphere when WebGL is there, the flat gradient otherwise.
export function OrbBall() {
  const isDrawn = "WebGL2RenderingContext" in window;
  return (
    <span aria-hidden="true" className="dt-voice-orb-blob">
      {isDrawn && (
        <canvas
          className="dt-voice-orb-ball"
          ref={(canvas) => {
            const host = canvas?.closest<HTMLElement>(".dt-voice-orb");
            return canvas && host
              ? (startOrb(canvas, host) ?? undefined)
              : undefined;
          }}
        />
      )}
    </span>
  );
}
