import type { ReactNode } from "react";

import { commands, type Theme } from "../../app/contract.gen";
import { MoonIcon, ScreenIcon, SunIcon } from "../../ui/icons";

interface ThemeChoice {
  icon: ReactNode;
  name: string;
  theme: Theme;
}

const CHOICES: ThemeChoice[] = [
  { icon: <ScreenIcon />, name: "Same as System", theme: "system" },
  { icon: <SunIcon />, name: "Light", theme: "light" },
  { icon: <MoonIcon />, name: "Dark", theme: "dark" },
];

export function ThemePicker({ current }: { current: Theme }) {
  return (
    <div
      aria-label="Appearance"
      className="flex shrink-0 gap-0.5 px-2.5 pt-1 pb-2.5"
      role="radiogroup"
    >
      {CHOICES.map(({ icon, name, theme }) => (
        <label
          className="text-soft hover:bg-fill has-checked:bg-fill-strong has-checked:text-ink relative grid h-7 w-8 place-items-center rounded-full outline-offset-1 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-[AccentColor] [&>svg]:size-4"
          key={theme}
          title={name}
        >
          <input
            aria-label={name}
            checked={theme === current}
            className="sr-only"
            name="theme"
            onChange={() => {
              void commands.pickTheme(theme);
            }}
            type="radio"
          />
          {icon}
        </label>
      ))}
    </div>
  );
}
