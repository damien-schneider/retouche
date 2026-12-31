/** Runs `work` once at a time. What is asked meanwhile runs once after it, with the last value asked. */
export function oneAtATime<Value>(
  work: (value: Value) => Promise<void>
): (value: Value) => void {
  let isWorking = false;
  let next: { value: Value } | null = null;

  async function run(value: Value): Promise<void> {
    isWorking = true;
    try {
      await work(value);
    } finally {
      isWorking = false;
      if (next) {
        const again = next.value;
        next = null;
        void run(again);
      }
    }
  }

  return (value) => {
    if (isWorking) {
      next = { value };
    } else {
      void run(value);
    }
  };
}
