import { PROVIDER_MARKS } from "./provider-marks";

function initialOf(lab: string): string {
  return /[a-z0-9]/iu.exec(lab)?.[0]?.toUpperCase() ?? "";
}

// An unknown maker keeps the slot so names line up.
export function ProviderLogo({ lab }: { lab: string | undefined }) {
  if (lab === undefined) {
    return <span aria-hidden="true" className="dt-model-logo" />;
  }
  const mark = PROVIDER_MARKS.get(lab);
  return (
    <svg
      aria-hidden="true"
      className="dt-model-logo"
      fill="currentColor"
      fillRule="evenodd"
      viewBox="0 0 24 24"
    >
      {mark === undefined ? (
        <>
          <rect
            fill="none"
            height="21"
            rx="6"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="1.5"
            width="21"
            x="1.5"
            y="1.5"
          />
          <text
            dy="0.35em"
            fontSize="12"
            fontWeight="600"
            textAnchor="middle"
            x="12"
            y="12"
          >
            {initialOf(lab)}
          </text>
        </>
      ) : (
        mark.paths.map((path) => <path d={path} key={path} />)
      )}
    </svg>
  );
}
