# Configuration

## `retouche.config.ts`

```ts
import { defineConfig } from "retouche-dev/config";

export default defineConfig({
  components: ["Heading", "Text", "Button"],
  allow: [
    { component: "Text", classes: ["text-muted-foreground"] },
    { component: "Button", properties: ["font-weight"] },
  ],
  props: { fz: "font-size", sx: "style" },
});
```

| Field | Purpose |
| --- | --- |
| `components` | Display names of the design-system components to watch: the ones that style their own text, and the ones that render those with classes of their own, so what they render is trusted as composition |
| `allow` | Overrides that are wanted. Each entry takes `classes` (globs on the class name, variants ignored), `properties`, `corners`, or a mix, and an optional `component`; without one it applies to every watched component. An override is let through when it matches either list, so `properties` covers classes, inline styles and props alike |
| `allow.*.corners` | `true` keeps the nested corners of the entry's `component` as they are; without a `component`, every nested corner on the page |
| `allow.*.properties` | `font-size`, `font-weight`, `font-family`, `line-height`, `letter-spacing`, `font-style`, `text-transform`, `text-decoration`, `font-variant-numeric`, `font-smoothing`, `text-color` |
| `props` | Props besides `className` and `style` that call sites set type through, for libraries such as MUI, Chakra or Mantine. Each maps to the property it sets (`fz: "font-size"`), to several (`textStyle: ["font-size", "line-height"]`), to `"style"` for a style object read like inline `style`, along with its selectors, media queries and arrays (`sx: "style"`), or to `"condition"` for a style object that applies under the condition the prop is named after (`_hover: "condition"`). A `*` in a name matches any run of characters (`"_*": "condition"`); a prop named exactly wins over a pattern, and a longer pattern over a shorter one. Inside a style object, a key that is no CSS property is read like the prop of that name (`sx={{ textStyle: "sm" }}` with `textStyle` mapped). A prop counts as set unless it is `undefined`, `null`, `false` or empty. An `sx` written as a function of the theme cannot be read |

An invalid config pauses scanning and lists every issue in the panel, misspelled or unknown fields included.

### Presets for component libraries

`retouche-dev/config` exports the props three libraries set type through:

| Preset | Reads |
| --- | --- |
| `mantineProps` | Mantine's style props that set type: `c`, `ff`, `fs`, `fw`, `fz`, `lh`, `lts`, `td`, `tt` |
| `chakraProps` | Chakra UI's style props that set type, such as `fontSize`, `fontWeight`, `color` and `textStyle`, every condition prop (`_hover`, `_dark`, the theme's own), and `css` (or v2's `sx`) as a style object |
| `muiProps` | Material UI's `sx`, its `typography` variants included, and the system props Box and Typography take through v7, such as `fontWeight` |

Props that pick a variant, such as `size`, `variant`, Chakra's `colorPalette` or Mantine's and Material UI's `color`, are left out, and so is Material UI's `fontSize`, an icon's size. Spread a preset to add the app's own props:

```ts
import { defineConfig, mantineProps } from "retouche-dev/config";

export default defineConfig({
  components: ["Title", "Text"],
  props: { ...mantineProps, textStyle: ["font-size", "line-height"] },
});
```

A preset applies to every watched component. When one of the app's own components takes one of its props as its API, such as a `color` variant, leave that prop out: `const { color, ...props } = chakraProps`.

## Dev server

The dev route reads its settings from the options of `retouche()`, `createRoute()` from `retouche-dev/next` or `retoucheRoutes()` from `retouche-dev/bun`, or from `RETOUCHE_` variables in the dev server's environment or the app's env files (`.env.local` keeps them out of git).

| Option | Variable | Purpose |
| --- | --- | --- |
| `editor` | `RETOUCHE_EDITOR` | Where code opens: `cursor`, `vscode`, `webstorm`, `windsurf` or `zed`. Unset, the one your system opens `.tsx` files with (macOS), else the first of these installed, else `vscode` |
| `allowedHosts` | `RETOUCHE_HOSTS` | Dev hostnames the route answers on besides `localhost`, `*.localhost`, `127.0.0.1` and `[::1]`; the variable takes a comma-separated list, and both lists apply. An entry may keep its scheme and port (`https://app.test:3000`); `.example.com` takes a domain and its subdomains, `*.example.com` its subdomains only. No other `*` is read |
| `root` |  | The project the route reads source files from; Vite's root, or the working directory under Next.js and Bun |
| `voice` |  | Voice writers and transcription, in [Voice sessions](voice.md#setting-up-writers-and-speech-to-text) |
|  | `RETOUCHE_CLAUDE_PATH`, `RETOUCHE_CODEX_PATH`, `RETOUCHE_MASTRACODE_PATH`, `RETOUCHE_OMP_PATH` | The CLI to run when it is installed somewhere Retouche does not look |

An editor or a host entry the route can't read stops the dev server at startup under Vite, and fails the route's first request under Next.js and Bun; the overlay then shows the reason. So does a page the route turns away: opened on a hostname it doesn't list, or from another machine. A page opened through this machine's own network address is let through under Vite and Bun, once that hostname is listed.

With the dev server in a container or on a remote host, the browser is on another machine even at `localhost`: dots and notes still work, but the code view and voice sessions need the dev server on the machine you browse from. Forwarding the dev server's port is not enough, since the page pairs through a second port on `127.0.0.1` that changes with each start.

The route asks npm which release of `retouche-dev` is the latest at most once an hour, so the panel can offer the update. When npm can't be reached, the panel shows only the version it runs.

After upgrading Retouche, restart the dev server: until it runs the new version, the overlay says so instead of reading code or saving voice sessions.

## Proxies and security headers

The overlay calls the route at `/api/retouche` from the app's root:

- A Next.js `proxy.ts` or `middleware.ts` must let that path through.
- A Next.js `basePath` is not supported.
- Next.js refuses the route under `output: "export"`. Name it `route.dev.ts`, and read that name in development only:

  ```js
  const isDev = process.env.NODE_ENV === "development";

  export default {
    output: isDev ? undefined : "export",
    pageExtensions: isDev ? ["dev.ts", "tsx", "ts"] : ["tsx", "ts"],
  };
  ```

- A `Content-Security-Policy` sent in development must allow inline `<style>` elements (no nonce or hash in `style-src`), `blob:` and `data:` images, a connection to `http://127.0.0.1:*` (`connect-src`), where the page pairs with the dev server, and, to listen through a speech-to-text key, a `blob:` audio worklet in `script-src`.
- A `Permissions-Policy` must allow the microphone for voice sessions.

What the production site needs to record is in [Recording on your deployed site](live.md#security-headers).
