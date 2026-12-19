// The build inlines fonts as data URLs (tsdown `loader`); Vite and Vitest
// resolve them to asset URLs. Either way the import is a string.
declare module "*.woff2" {
  const source: string;
  export default source;
}
