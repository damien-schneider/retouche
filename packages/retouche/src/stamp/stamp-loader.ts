import { type StampedSource, stampSource } from "./stamp-source";

interface LoaderContext {
  callback: (
    error: null,
    code: string,
    map: StampedSource["map"] | undefined
  ) => void;
  resourcePath: string;
}

type Loader = (this: LoaderContext, code: string) => void;

// Webpack and Turbopack hand a loader its file through `this`.
function createStampLoader(): Loader {
  return function stampLoader(code) {
    const stamped = stampSource(code, this.resourcePath);
    this.callback(null, stamped?.code ?? code, stamped?.map);
  };
}

export default createStampLoader();
