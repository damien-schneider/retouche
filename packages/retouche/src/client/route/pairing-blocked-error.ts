export class PairingBlockedError extends Error {
  constructor(port: number, cause: unknown) {
    super(`The page could not reach 127.0.0.1:${port} to pair.`, { cause });
    this.name = "PairingBlockedError";
  }
}
