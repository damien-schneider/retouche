import { z } from "zod";

// `<blob>.<index>`: the first characters of the Git blob hash of the file the element is written
// in, then the element's place in that file's `writtenElements`, in base 36. Git already keeps
// every committed version under that hash, so a stamp names an exact version of an exact file
// without shipping a path, a commit or any code.
export const STAMP_ATTRIBUTE = "data-rt";

export const STAMP_BLOB_LENGTH = 12;

const STAMP = /^(?<blob>[0-9a-f]{12})\.(?<index>[0-9a-z]{1,4})$/;

export const stampSchema = z.string().regex(STAMP);

export interface Stamp {
  blob: string;
  index: number;
}

export function writeStamp({ blob, index }: Stamp): string {
  return `${blob.slice(0, STAMP_BLOB_LENGTH)}.${index.toString(36)}`;
}

export function readStamp(value: string): Stamp | null {
  const { blob, index } = STAMP.exec(value)?.groups ?? {};
  return blob === undefined || index === undefined
    ? null
    : { blob, index: Number.parseInt(index, 36) };
}
