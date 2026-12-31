import { type MouseEvent, useState } from "react";

import { commands, type PagePoint } from "../app/contract.gen";
import { IconButton, QuietButton } from "../ui/buttons";
import { ChevronDownIcon, TranscriptIcon } from "../ui/icons";

function below({ currentTarget }: MouseEvent): PagePoint {
  const { bottom, left } = currentTarget.getBoundingClientRect();
  return { x: left, y: bottom + 6 };
}

interface MenuButtonProps {
  /** What the menu is about. */
  label: string;
  /** Drawn by the system, which tells when it is closed. */
  showMenu: typeof commands.showWaysMenu;
  value: string;
}

export function MenuButton({ label, showMenu, value }: MenuButtonProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  async function openMenu(at: PagePoint): Promise<void> {
    setIsMenuOpen(true);
    await showMenu(at);
    setIsMenuOpen(false);
  }

  return (
    <QuietButton
      aria-expanded={isMenuOpen}
      aria-haspopup="menu"
      aria-label={`${label}: ${value}`}
      className="text-soft"
      onClick={(event) => {
        void openMenu(below(event));
      }}
      title={label}
    >
      <span className="max-w-22 truncate">{value}</span>
      <ChevronDownIcon />
    </QuietButton>
  );
}

export function TranscriptButton({ isOpen }: { isOpen: boolean }) {
  return (
    <IconButton
      aria-label="Transcript"
      aria-pressed={isOpen}
      label={
        isOpen
          ? "Back to the bar alone"
          : "What your agent sees, now and in earlier recordings"
      }
      onClick={() => {
        void commands.toggleTranscript();
      }}
    >
      <TranscriptIcon />
    </IconButton>
  );
}
