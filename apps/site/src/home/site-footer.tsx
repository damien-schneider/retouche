import { AUTHOR, REPOSITORY } from "../credits";
import { SiteLogo } from "./logo/site-logo";
import { PAGE_SECTIONS } from "./site-nav";

interface FooterLink {
  external?: true;
  href: string;
  label: string;
}

const GITHUB = `https://github.com/${REPOSITORY}`;

const COLUMNS: readonly { links: readonly FooterLink[]; title: string }[] = [
  {
    links: PAGE_SECTIONS.map(({ id, label }) => ({ href: `#${id}`, label })),
    title: "On this page",
  },
  {
    links: [
      { href: "/setup.md", label: "Setup prompt" },
      { href: "/index.md", label: "This page as Markdown" },
      {
        external: true,
        href: "https://www.npmjs.com/package/retouche-dev",
        label: "npm package",
      },
    ],
    title: "Developers",
  },
  {
    links: [
      { external: true, href: GITHUB, label: "GitHub" },
      { external: true, href: `${GITHUB}/issues`, label: "Issues" },
      { external: true, href: AUTHOR.href, label: AUTHOR.name },
    ],
    title: "Project",
  },
];

export function SiteFooter() {
  return (
    <footer className="flex flex-col gap-12 px-6 pt-16 pb-14 @3xl:px-10 @5xl:flex-row @5xl:justify-between @6xl:px-16 @6xl:pt-[72px] @6xl:pb-16">
      <div className="flex flex-col gap-3">
        <SiteLogo />
        <p className="text-muted text-[13px]/5">
          Typography overrides, pinned where they render.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-10 @xl:grid-cols-3 @xl:gap-x-12">
        {COLUMNS.map((column) => (
          <nav
            aria-label={column.title}
            className="flex flex-col gap-3 @xl:w-40"
            key={column.title}
          >
            <p className="text-ink text-[13px]/5 font-medium">{column.title}</p>
            <ul className="flex flex-col gap-3">
              {column.links.map((link) => (
                <li key={link.href}>
                  <a
                    className="text-muted hover:text-ink text-[13px]/5 transition-colors duration-150"
                    href={link.href}
                    {...(link.external === true && {
                      rel: "noopener noreferrer",
                      target: "_blank",
                    })}
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}
