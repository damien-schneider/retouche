import "../app/app.css";
import "./captions.css";
import { events } from "../app/contract.gen";
import { mount } from "../app/mount";
import { storeOf } from "../app/store";
import { Captions } from "./captions";
import { NOTHING_SHOWN, shownAfter } from "./shown-captions";

const shown = storeOf(NOTHING_SHOWN);
await events.captionsChanged.listen(({ payload }) => {
  shown.set(shownAfter(shown.get(), payload));
});
mount(<Captions shown={shown} />);
