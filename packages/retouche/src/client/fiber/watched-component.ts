const COUNTER = /^\d+$/;
const BUN_SCRIPT = 'script[src*="/_bun/"]';

// Bun's dev bundler renames `Heading` to `Heading2` to keep names apart in its bundle.
function renamedByBun(
  name: string,
  components: readonly string[]
): string | null {
  const [longest] = components
    .filter(
      (component) =>
        name.startsWith(component) && COUNTER.test(name.slice(component.length))
    )
    .toSorted((first, second) => second.length - first.length);
  return longest !== undefined && document.querySelector(BUN_SCRIPT)
    ? longest
    : null;
}

export function watchedComponent(
  name: string | null,
  components: readonly string[]
): string | null {
  if (name === null || components.includes(name)) {
    return name;
  }
  return renamedByBun(name, components);
}

export function nameInConfig(
  name: string | null,
  components: readonly string[]
): string | null {
  return watchedComponent(name, components) ?? name;
}
