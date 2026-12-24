import { randomBytes, randomInt } from "node:crypto";

import { isSameSecret } from "../../guard/same-secret";

// Without 0, O, 1, I and L, which read alike.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const CODE_CHARS = 8;

const MAX_WRONG_CODES = 5;

const SEPARATORS = /[\s-]/g;

function newCode(): string {
  return Array.from({ length: CODE_CHARS }, () =>
    ALPHABET.charAt(randomInt(ALPHABET.length))
  ).join("");
}

/** The code a person copies into the page once, and the tokens given for it. Nothing is written down. */
export class PairingCodes {
  #code = newCode();
  readonly #tokens = new Set<string>();
  #wrong = 0;

  /** The code to type, as `ABCD-EFGH`. */
  get shown(): string {
    const half = CODE_CHARS / 2;
    return `${this.#code.slice(0, half)}-${this.#code.slice(half)}`;
  }

  get isExhausted(): boolean {
    return this.#wrong >= MAX_WRONG_CODES;
  }

  /** A token for the right code, which then stops working. */
  redeem(typed: string): string | null {
    const code = typed.replaceAll(SEPARATORS, "").toUpperCase();
    if (this.isExhausted || !isSameSecret(code, this.#code)) {
      this.#wrong += 1;
      return null;
    }
    const token = randomBytes(32).toString("base64url");
    this.#tokens.add(token);
    this.#code = newCode();
    this.#wrong = 0;
    return token;
  }

  isPaired(authorization: string | undefined): boolean {
    return [...this.#tokens].some((token) =>
      isSameSecret(authorization ?? null, `Bearer ${token}`)
    );
  }
}
