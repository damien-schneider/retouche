const COUNT = new Intl.NumberFormat();

export function counted(count: number, noun: string): string {
  return `${COUNT.format(count)} ${count === 1 ? noun : `${noun}s`}`;
}
