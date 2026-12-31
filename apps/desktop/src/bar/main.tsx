import "../app/app.css";
import { followRetouche } from "../app/follow-retouche";
import { mount } from "../app/mount";
import { Bar } from "./bar";

mount(<Bar retouche={await followRetouche()} />);
