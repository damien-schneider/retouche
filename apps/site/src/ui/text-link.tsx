import type { ReactNode } from "react";

export function TextLink({
  children,
  href,
}: {
  children: ReactNode;
  href: string;
}) {
  return (
    <a
      className="text-ink decoration-ink/30 hover:decoration-ink underline underline-offset-2 transition-colors duration-150"
      href={href}
      rel="noopener noreferrer"
      target="_blank"
    >
      {children}
    </a>
  );
}
