export interface ElementNaming {
  component: string | null;
  tag: string;
  text: string;
}

export interface SourceLocation {
  line: number | null;
  path: string;
}

export function locationText(site: SourceLocation | null): string | null {
  if (!site) {
    return null;
  }
  return site.line === null ? site.path : `${site.path}:${site.line}`;
}

export function headingOf({ component, tag, text }: ElementNaming): string {
  const element = component === null ? `<${tag}>` : `<${component}> (${tag})`;
  return text ? `${element} "${text}"` : element;
}
