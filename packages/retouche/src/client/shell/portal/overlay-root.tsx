import {
  createContext,
  type ReactNode,
  type RefCallback,
  useState,
} from "react";

import type { Theme } from "../../../theme";

export const PopupContainer = createContext<HTMLElement | null | undefined>(
  undefined
);

export function OverlayRoot({
  children,
  keys,
  theme,
}: {
  children: ReactNode;
  keys: RefCallback<HTMLElement>;
  theme: Theme;
}) {
  const [popups, setPopups] = useState<HTMLElement | null>(null);
  return (
    <div className="dt" data-theme={theme} ref={keys}>
      <PopupContainer value={popups}>{children}</PopupContainer>
      <div className="dt-popups" ref={setPopups} />
    </div>
  );
}
