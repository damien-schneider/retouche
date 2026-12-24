# Recording on your deployed site

You spot something on the production site and want it changed. Press the record button, point at it and say what you want. Your coding agent gets your words, a screenshot and the source line of what you pointed at.

The change itself is made in your repository, so the production page stays as it is until you deploy.

## Set it up

### 1. Mark the production build

A production build says nothing about source files. This step adds a short stamp to each element, which the CLI turns back into a file and a line in your clone.

```ts
// vite.config.ts
import { retoucheStamps } from "retouche-dev/vite";

export default defineConfig({ plugins: [retoucheStamps(), react()] });
```

```ts
// next.config.ts
import { withRetoucheStamps } from "retouche-dev/next-config";

export default withRetoucheStamps(nextConfig);
```

On Next.js 15, `next build --turbopack` writes no stamps; its webpack build does.

### 2. Show the button to your team

```tsx
import { RetoucheLive } from "retouche-dev/live";

<RetoucheLive when={user.isStaff} />;
```

Nothing loads for anyone else. Install `retouche-dev` as a regular dependency, since production now imports it. In an app that also renders `<Retouche>`, keep `when` false in development: both put their button in the same corner.

That is enough to record, download the file and send to your own computer. Step 3 is for a team.

Add `notes` to let people type as well: `<RetoucheLive notes when={user.isStaff} />`. See [Written notes](#written-notes).

### 3. Collect what others record

Add a route in your app, then give its path to the button: `<RetoucheLive sendTo="/api/retouche-live" when={user.isStaff} />`.

```ts
// app/api/retouche-live/[...path]/route.ts
import { createLiveRoute, folderStore } from "retouche-dev/live-route";

export const { GET, POST } = createLiveRoute({
  access: async (request) => {
    const user = await signedInUser(request);
    return user?.isStaff ? { id: user.id } : null;
  },
  readToken: process.env.RETOUCHE_LIVE_TOKEN,
  store: folderStore("/var/data/retouche"),
  transcriber: { apiKey: process.env.MISTRAL_API_KEY, provider: "mistral" },
});
```

| Option | Purpose |
| --- | --- |
| `access` | Who may record. Return a stable id, or `null` to refuse. This check protects the route: `when` only hides the button |
| `readToken` | What `retouche listen --route` reads with, 32 characters or more. Make one with `openssl rand -hex 32`. Without it, nobody can read |
| `store` | Where recordings go. `folderStore(path)` needs a disk that stays between requests, which serverless hosts such as Vercel don't have. There, pass `put`, `get`, `list` and `delete` over your own storage, and give it a secret of its own: everyone who reads recordings has the read token |
| `transcriber` | Optional. Lets people record in browsers without speech recognition, such as Dia, Brave or Firefox. See below |

Recordings are hidden after 7 days and deleted as new ones arrive. If your storage can expire files, set that too: with no new recording, nothing triggers the deletion.

#### Browsers without speech recognition

Chrome, Edge and Safari turn speech into text on their own. In any other browser, the button records only if your route does it, with a speech-to-text key of yours.

Set `provider` to `"groq"`, `"mistral"` or `"openai"`, and `apiKey` to your key. The key stays on your server: the page sends each sentence to your route, and your route sends it to the provider. Everyone `access` lets in spends this key, so set a spend limit with the provider.

Without `transcriber`, or while `apiKey` is empty, those browsers are told to open the page in Chrome, Edge or Safari. The same goes for a page without `sendTo`.

## Written notes

With `notes`, the panel gets a second button, Write a note. Press it, click an element, type what should change and press Enter. It is off by default.

- A note goes at once, to the same places as a recording: your route, the browser, the file, and `retouche listen`. To correct one, write another on the same element.
- It needs no microphone, so it works in every browser.
- Styles, under the note, shows the element's typography and whether its corner fits the corner around it, measured on the page.
- Escape discards the note, and a second one leaves. Done leaves too, and keeps what you typed.

What needs your code or a development build stays in the [development overlay](overlay.md):

| Not on a deployed site | Why |
| --- | --- |
| Source code, file names and Open in editor | The page only has [stamps](#stamps). Your clone turns them into a file and a line |
| Override dots, component names and render counts | They read data that React only keeps in development |
| Hold to compare | It re-renders a component, which nobody wants on a live page |
| Agents changing the code from the page | There is no code there. An agent gets the note in your clone, once you approved it, and the page changes when you deploy |

## Get a recording to your agent

Run these in your app's folder, in a clone that has the deployed commit.

| You | Do |
| --- | --- |
| Recorded in any browser | Press Download file, then run `retouche open <file>` |
| Record in Chrome on the computer you code on | Run `retouche listen https://app.example.com`, then type the code it prints under Send to my coding agent |
| Want what your team recorded | Run `retouche listen https://app.example.com --route /api/retouche-live`, with the read token in `RETOUCHE_LIVE_TOKEN` |

Each command prints the prompt to paste to your agent, which then takes requests as it does in a [voice session](voice.md#your-own-agent).

With `--route`, the words come from someone else, so you answer for each request before your agent sees it. `retouche open` asks once for the whole file.

`listen` without `--route` needs the browser to reach your own computer. Chrome asks for permission the first time and Safari refuses, so download the file there.

## What is recorded

- Your words, through the browser's speech recognition. Chrome sends the audio to Google's speech service. In a browser without recognition, your route sends it to the provider you set in `transcriber`, and Retouche keeps no audio.
- What you type in a note.
- The elements you point at: tag, role, visible text and stamp.
- The page's path, without its query string.
- Screenshots of the page. What is typed or chosen in fields is left out.

Other text on the page is kept, customer data included. Put `data-retouche-mask` on whatever must never leave the page:

```tsx
<td data-retouche-mask>{customer.email}</td>
```

Recordings stay in the browser for 7 days. Clearing the site's data deletes them sooner, so download what you want to keep.

## Security headers

- `Permissions-Policy` must allow the microphone.
- `style-src` must allow inline styles, and `img-src` must allow `blob:` and `data:`.
- `retouche listen` without `--route` needs `http://127.0.0.1:4747` in `connect-src`. Leave it out if you only use files or the route.

## Stamps

A stamp looks like `data-rt="f1505d618e88.e"`: the start of the file's Git hash, then which element of the file it is. It holds no path, no commit and no code. Someone who already has your source could tell which version of a file you deployed.

The CLI looks the hash up in your clone. It shows the line as deployed and says so when the file has changed since. When it can't find the file, run `git fetch`: the deployed commit isn't in your clone.

An element drawn by a library from npm has no stamp of its own. The recording then names the components of yours around it, nearest first.

Files stored in Git with Windows line endings or a byte order mark, and files in submodules, aren't found.
