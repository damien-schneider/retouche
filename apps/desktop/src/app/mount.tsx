import { type ReactNode, StrictMode } from "react";
import { createRoot } from "react-dom/client";

export function mount(page: ReactNode): void {
  const root = document.querySelector("#root");
  if (root === null) {
    throw new Error("The page has no #root.");
  }
  // The menu of a browser has nothing for an app: Reload would lose its place.
  document.addEventListener("contextmenu", (event) => {
    event.preventDefault();
  });
  createRoot(root).render(<StrictMode>{page}</StrictMode>);
}
