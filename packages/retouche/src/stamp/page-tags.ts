// What a person can point at, and nothing else. A lowercase tag is not always a page element:
// react-three-fiber reads `data-rt` on a <mesh> as the path `data.rt` and throws. Inside an <svg>
// the pointer always lands on the <svg>, so its shapes would carry stamps nobody reads.
const PAGE_TAGS = new Set(
  `a abbr address area article aside audio b bdi bdo big blockquote body br button canvas
  caption center cite code col colgroup data datalist dd del details dfn dialog div dl dt em
  embed fieldset figcaption figure font footer form h1 h2 h3 h4 h5 h6 header hgroup hr html i
  iframe img input ins kbd label legend li main map mark marquee menu meter nav object ol
  optgroup option output p picture pre progress q rp rt ruby s samp search section select small
  span strong sub summary sup svg table tbody td textarea tfoot th thead time tr tt u ul var
  video wbr`.split(/\s+/u)
);

export function isPageTag(tag: string): boolean {
  const isCustomElement = tag.includes("-");
  return isCustomElement || PAGE_TAGS.has(tag);
}
