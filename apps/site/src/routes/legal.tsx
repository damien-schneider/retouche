import { createFileRoute } from "@tanstack/react-router";
import { domMin, LazyMotion } from "motion/react";
import type { ReactNode } from "react";

import { PUBLISHER, REPOSITORY } from "../credits";
import { SiteCredits, SiteHeader } from "../home/site-header";
import { Heading } from "../ui/heading";
import { Text } from "../ui/text";
import { TextLink } from "../ui/text-link";

const TITLE = "Legal | Retouche";
const DESCRIPTION =
  "Who publishes and hosts retouche.dev, what a visit sends and to whom, and your rights.";

export const Route = createFileRoute("/legal")({
  component: Legal,
  head: () => ({
    meta: [
      { title: TITLE },
      { content: DESCRIPTION, name: "description" },
      { content: TITLE, property: "og:title" },
      { content: DESCRIPTION, property: "og:description" },
    ],
  }),
});

function Legal() {
  return (
    <LazyMotion features={domMin} strict>
      <div className="@container relative">
        <SiteHeader />
        <main className="mx-auto flex max-w-[640px] flex-col gap-10 px-6 pt-16 pb-20 @2xl:px-8">
          <div className="flex flex-col gap-1">
            <Heading level={1} size="page">
              Legal
            </Heading>
            <Text>Last updated December 27, 2026</Text>
          </div>
          <Publisher />
          <Host />
          <Visit />
          <BrowserStorage />
          <Rights />
        </main>
        <SiteCredits />
      </div>
    </LazyMotion>
  );
}

function Section({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="flex flex-col gap-3">
      <Heading>{title}</Heading>
      {children}
    </section>
  );
}

function Issues() {
  return (
    <TextLink href={`https://github.com/${REPOSITORY}/issues`}>
      GitHub issues
    </TextLink>
  );
}

function UnbrokenNumber({ children }: { children: string }) {
  return <span className="whitespace-nowrap">{children}</span>;
}

function Publisher() {
  return (
    <Section title="Publisher">
      <Text>
        {PUBLISHER.name}, {PUBLISHER.status}, SIRET{" "}
        <UnbrokenNumber>{PUBLISHER.siret}</UnbrokenNumber>, {PUBLISHER.address},
        also the publication director.
      </Text>
      <Text>
        Questions go to the <Issues />. Anyone can read them, so leave private
        details out. For a private request, write to the postal address above.
      </Text>
    </Section>
  );
}

function Host() {
  return (
    <Section title="Host">
      <Text>
        Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, United States,
        phone <UnbrokenNumber>+1 559 288 7060</UnbrokenNumber>.
      </Text>
    </Section>
  );
}

function Visit() {
  return (
    <Section title="What a visit sends">
      <Text>
        This site has no accounts, no ads and no analytics, and it sets no
        cookies. Loading a page still shows your IP address and your browser’s
        name and version to three companies:
      </Text>
      <ul className="text-muted flex list-disc flex-col gap-1 pl-4 text-sm/5">
        <li>Vercel, which serves the site</li>
        <li>Google, which serves its fonts</li>
        <li>GitHub, which gives its star count</li>
      </ul>
      <Text>
        {PUBLISHER.name} is responsible for this. The legal basis is a
        legitimate interest: Vercel is needed to show you the site, and Google
        and GitHub serve its look and its star count. If you block those two,
        the site still works.
      </Text>
      <Text>
        All three are American companies, so your data can be handled in the
        United States. They follow the EU-U.S. Data Privacy Framework, which the
        European Commission has approved. The privacy statements of{" "}
        <TextLink href="https://vercel.com/legal/privacy-policy">
          Vercel
        </TextLink>
        , <TextLink href="https://policies.google.com/privacy">Google</TextLink>{" "}
        and{" "}
        <TextLink href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">
          GitHub
        </TextLink>{" "}
        say how they decide how long to keep it.
      </Text>
    </Section>
  );
}

function BrowserStorage() {
  return (
    <Section title="What stays in your browser">
      <Text>
        Your browser keeps how far you scrolled and the settings of the Retouche
        panel, such as its position and its theme. None of it is sent anywhere.
        Some of it goes when you close the tab, and the rest stays until you
        clear this site’s data.
      </Text>
    </Section>
  );
}

function Rights() {
  return (
    <Section title="Your rights">
      <Text>
        You can ask to see, correct, limit or erase data about you, and object
        to its use. You can also say what should happen to it after your death.
        Ask by post at the address above, or in the <Issues /> if it can be
        public.
      </Text>
      <Text>
        If the answer does not settle it, you can complain to the{" "}
        <TextLink href="https://www.cnil.fr/fr/adresser-une-plainte">
          CNIL
        </TextLink>
        , the French data protection authority. Its complaint page is in French.
      </Text>
    </Section>
  );
}
