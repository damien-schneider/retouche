import { commands, events, type RetoucheView } from "./contract.gen";
import { type Store, storeOf } from "./store";

/** What the app shows, kept as it is in Rust. */
export async function followRetouche(): Promise<Store<RetoucheView>> {
  const told: RetoucheView[] = [];
  let tell = (view: RetoucheView): void => {
    told.push(view);
  };
  await events.retoucheView.listen(({ payload }) => {
    tell(payload);
  });
  const read = await commands.readView();
  // One told while reading is the later of the two.
  const store = storeOf(told.at(-1) ?? read);
  tell = store.set;
  return store;
}
