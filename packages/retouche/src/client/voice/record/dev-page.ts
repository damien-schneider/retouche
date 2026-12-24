import { locate } from "../../picker/notes/element-context";
import type { PageReader } from "./page-reader";
import { elementFacts, elementReading } from "./pointing/element-facts";

/** A page in development: all of it may be read, and React still knows where its code is. */
export const DEV_PAGE: PageReader = {
  address: () => `${location.pathname}${location.search}`,
  cover: null,
  facts: elementFacts,
  locate,
  reading: elementReading,
};
