# Voice sessions

Talk while pointing at the page, and an agent turns what you said into feedback cards for your coding agent. A session keeps what you say and when, the element under the pointer and what you click, and a screenshot as each sentence starts or a click changes the screen.

Each card says what to change, quotes you, names the component and its call site, and shows the screenshot with the element outlined and an arrow on it. Copy all hands the session to any coding agent as markdown, with what to do with it and each screenshot saved as a file it can open. Every session is saved on your computer, outside the project.

The writer is your own Claude Code, Codex, Mastra Code or Oh My Pi, any agent from the [ACP Registry](https://agentclientprotocol.com/get-started/registry) installed on your computer, or any ACP agent or OpenAI-compatible model you add. Retouche runs it in the background, so there is nothing to launch or keep open.

Voice sessions are experimental. Nothing listens until you press Start recording, and `<Retouche config={config} voice={false} />` takes them off the bar. They run in development; to record on the production site, with the same bar and panel, see [Recording on your deployed site](live.md).

## Start screen

Session, on the bar or in the panel's head, opens the voice place without recording. Before the first recording the place shows the start screen: what a session keeps (what you say, what you point at and click, and screenshots of what you point at), and Kept on this computer with where behind its `i`.

The recorder sits at the foot of the place:

- **Listening**, on the left. The microphone, with Test microphone, then Speech to text, a select of Browser, On this device where Chrome offers it, each speech-to-text key the dev server holds, and the local models on an Apple Silicon Mac. In its list, a key names the variable it comes from, and a local model the model it runs, plus its size while it isn't downloaded. Picking a local model not downloaded yet downloads it, with its progress and Cancel under the select, and Listening switches to it once it is ready. The `i` beside Speech to text says local models keep the audio on the computer and where they are kept. Under the select sits what only the chosen way takes: the Language for Browser and On this device, and Forget key for a saved key, which asks for a second press. Each downloaded local model has its own delete button in the list, which also asks for a second press. While there is no key, Add a speech-to-text key opens a form for a Groq, Mistral or OpenAI key right there.
- **Start recording**, in the middle, with what keeps it from starting right under it.
- **Written by**, on the right. Agent, a select of every agent found or added; its list flags only the ones not signed in and says which ones send what you say to an API. The `i` beside Agent says agents on this computer run read-only, with your account; when the chosen one is signed out, the command that signs it in sits right under it. Claude Code, Codex, Mastra Code and every ACP agent add their own choices under it, as they list them: the model, with the effort or thinking level that model offers under its list, then the speed. Picking another model lists its own efforts; until they arrive, the effort waits for it. Then Write while I talk, a switch: on, cards appear while you talk; off, once you stop. Then Screenshots per run, a number from 0 to 8 you type, step with − and +, or drag its label to change: up to that many screenshots of the elements you talked about per run, and 0 attaches none; fewer cost fewer tokens. The + beside Agent lists the registry's agents that aren't installed, each with what it is and how to install it; one shows up in the select once installed.

The microphone stays off until Start recording. The one exception is the level meter in Listening, which shows the microphone live once the browser already lets the page use it.

Each `i` opens its tip on hover, focus or tap, and `Esc` closes it; a second `Esc` closes the tray it sits in.

## While recording

An outline names the element you point at. Hold `Space` to hide it while you keep pointing, and let go to bring it back. A space typed in a field still types, and a held `Space` neither scrolls the page nor presses the focused button.

The voice place, ringed in red, shows Recording, Pause, Stop with the time under it, what you are saying, the element you point at and the `Space` hint. Written by stays at hand: the agent, Write while I talk and Screenshots per run change as you talk. Listening offers Language while Browser or On this device hears you, and the rest once you pause; with a key or a local model it has nothing to change, so Pause sits there alone, with its name.

On the bar, Session turns red, its dot pulsing, and becomes the time, your voice level and the last words heard, or, while you say nothing, how to hide the outline, with Stop. In the panel, away from the session, its tab shows the dot, the time and your voice level, and Stop stays under the orb.

## Feedback cards

Each card says what to change, with the time you said it and the annotated screenshot, which a click zooms out to the whole screen. Hovering the outlined element names its component and call site, and a click on the outline opens that call site in your editor. On a touch screen the name always shows. When the element fills the screenshot, or the screenshot doesn't show it, the name and its link sit under the picture instead. A screenshot that doesn't load leaves the name, with Try again. Copy a card or dismiss it. A dismissed card leaves a Dismissed row in its place for 6 s, longer while the pointer or keyboard focus is on it, and Undo there brings the card back where it was.

The panel's title says when the session was recorded, and Sessions beside it lists the others. After the cards, one line names the agent that wrote the cards, when, and the tokens its last run used; hovering or pressing it shows the model and the full count.

What the next run sends, the eye in the head, shows the instructions, the sentences, the elements and the screenshots the writer gets on its next run.

Copy all hands the session over; once your agent has handled some cards, it becomes Copy what's left. Record more is the recorder's button, and Back to start, the arrow in the head, opens the start screen and keeps this session in Sessions.

What you said and the cards read as one conversation, each card under the sentence it came from. What you say and the screenshots are saved as they come, whatever the agent does. After a failed run, Write while I talk asks the agent again only when you re-run it or stop.

## Sessions

Sessions, in the head of the voice place once a session is saved and while nothing records, lists this project's sessions newest first, one line each: what was said first, its date, its item count once it has items, and its page when the sessions span more than one. Open one to get its cards, Copy all and Record more; when the dev server can't be reached, the session on screen and the list stay as they were. Delete asks before it deletes one.

Coming back to a tab left alone for more than 15 minutes opens a new session, and the last one stays in Sessions.

## Apply as you talk

While you record, a coding agent can make each change as you say it. Your own agent can follow the session from its chat, or, with `voice.apply` on, Retouche runs one for you.

### Your own agent

1. Copy prompt, under Apply as you talk in the voice place's settings, copies the prompt for Claude Code, Codex, Cursor or any agent that runs commands. Agents that prefer MCP get the same feed from `retouche mcp`. Preview, beside Copy prompt, shows exactly what it copies and takes what else your agent should do with each card.
2. The agent loops on `retouche next`, which hands it each card once you have moved on from it or gone quiet, and takes back its report. Once it calls in, Apply as you talk shows Agent following in place of the prompt.
3. Each card then shows what the agent did with it (working, applied, skipped or reverted) with its note. Ask the agent to undo sends an applied card back, and Copy what's left hands over only what is left.

Fast, beside Apply as you talk, hands the agent what you say as soon as you say it, without waiting for the written card. `retouche next` reads it on each call, so it applies from the agent's next call, without pasting the prompt again.

Retouche edits nothing here: your agent does, on its own permissions, and the feed goes through files in your data folder, never the dev route.

### Edit mode

With `voice.apply` on in the dev server's options, Apply as you talk also offers Start editing, beside Copy prompt.

1. Edited by picks the agent that edits, apart from the one under Written by, so each keeps its own model and effort. An agent edits through the Agent Client Protocol: Mastra Code, Oh My Pi and ACP agents as they are, Claude Code and Codex through their ACP adapter. Without it, the command that installs it sits under Edited by; a signed-out agent shows the command that signs it in.
2. Start editing starts the agent in the project. Apply as you talk then says it is ready, which card it is applying, or that it waits for your OK, with Stop editing beside it. Started on your last recording after it ended, the agent applies that recording's cards.
3. The card being worked on shows the tools the agent runs, then its report, as with your own agent. When the agent asks before a step, the card shows its question with the options the agent gives, under the agent's own names, and the agent waits until you answer. Retouche never answers for you. A question with no options to pick, such as one you would type an answer into, is dismissed, and the agent goes on without it. Oh My Pi asks before every edit and command.
4. Stop editing, on the card or under Apply as you talk, ends the run. It also ends after 30 minutes without a voice session, or when the agent exits, and Apply as you talk then says why.

A model or effort changed under Edited by reaches the running agent on its next card. Fast works as it does for your own agent. A reloaded page picks the run up where it is.

Turn `voice.apply` on only for an app you trust: while it is on, any script in the page can start the agent and answer what it asks.

## Setting up writers and speech-to-text

Voice sessions find Claude Code, Codex and Mastra Code on their own, and a Groq, Mistral or OpenAI key in the dev server's environment or the app's `.env.local`. Any other writer, and any other transcriber, go in the dev server's options, never in `retouche.config.ts`: they name commands to run and keys to read, which the browser never sees.

| To | Set up |
| --- | --- |
| Record, then copy what you said and the screenshots for any agent | Nothing beyond the dev route |
| Have Claude Code, Codex, Mastra Code or Oh My Pi write the feedback | Install it and sign in once from a terminal; Retouche finds it, and checks the sign-in of Claude Code and Codex each time you come back to the page |
| Have another agent write it | Install one from the + beside Agent; Retouche finds it. Or an `acp` entry in `voice.agents` for one the registry doesn't list |
| Have Retouche run the agent that applies each card | `voice.apply: true`, then an agent that speaks ACP under Edited by: Mastra Code, Oh My Pi or any ACP agent as it is, Claude Code with `claude-agent-acp` installed, Codex with `codex-acp` |
| Have a model write it through its API, or a local one | An `endpoint` entry in `voice.agents` |
| Listen on this device | Nothing: Chrome offers it per language and downloads it once |
| Listen through a speech-to-text API, in any browser | Add a Groq, Mistral or OpenAI key from the start screen, or set `GROQ_API_KEY`, `MISTRAL_API_KEY` or `OPENAI_API_KEY` in the dev server's environment or the app's `.env.local`; `voice.transcriber` for any other OpenAI-compatible API |

### Speech-to-text keys

A key found in the environment is offered but only used once you pick it. A saved key wins over the same provider's environment variable.

A key added from the start screen goes once to the dev route, which checks it with the provider before keeping it and never sends it back. It is kept for every project in `~/.config/retouche/keys.json` (under `$XDG_CONFIG_HOME` or `%APPDATA%` when set), readable only by you, never in the repo. Forget key, next to it in Listening, deletes it on a second press.

While you type it, the key is in the page, where any script running there, the app's or an extension's, could read it. A key in the environment or `.env.local` never enters the browser:

- Next.js loads `.env.local` into the environment; the route drops every variable Next loaded from the app's env files except `RETOUCHE_` variables and the keys Retouche reads.
- The Vite plugin reads the app's env files, `.env`, `.env.local` and their mode variants, and takes from them only `RETOUCHE_` variables and the keys Retouche reads.
- The keys Retouche reads stay in the dev server: no agent it runs gets any variable from the app's env files but `RETOUCHE_` ones, so Codex never bills an `OPENAI_API_KEY` the app keeps there.
- Either way, the app's other secrets stay out of the route and its agents.
- Keep `.env.local` out of git, and never prefix a key with `VITE_` or `NEXT_PUBLIC_`, which bundles it into the page.

| Provider | Model | How |
| --- | --- | --- |
| Groq | `whisper-large-v3-turbo` | One clip per sentence |
| OpenAI | `gpt-transcribe` | One clip per sentence |
| Mistral | `voxtral-mini-transcribe-realtime-3-1` | As you speak: the dev route streams each sentence over a WebSocket, which needs Node 22 or later, and the words show about half a second behind. Mistral bills the audio streamed, each sentence and its 1.5 s tail |

### Other writers and transcribers

```ts
// vite.config.ts
retouche({
  voice: {
    agents: [
      { kind: "acp", name: "Copilot", command: "copilot", args: ["--acp"] },
      {
        kind: "endpoint",
        name: "Mastra Gateway",
        baseUrl: "https://gateway-api.mastra.ai/v1",
        model: "anthropic/claude-sonnet-4-5",
        apiKeyEnv: "MASTRA_GATEWAY_API_KEY",
      },
      {
        kind: "endpoint",
        name: "Ollama",
        baseUrl: "http://localhost:11434/v1",
        model: "qwen2.5vl",
      },
    ],
    transcriber: {
      name: "Mastra Gateway",
      baseUrl: "https://gateway-api.mastra.ai/v1",
      model: "deepgram/nova-3",
      apiKeyEnv: "MASTRA_GATEWAY_API_KEY",
    },
  },
});
```

On Next.js, pass the same options to the route: `export const { GET, POST } = createRoute({ voice: { … } })`, with `createRoute` from `retouche-dev/next`. On Bun, pass them to `retoucheRoutes({ voice: { … } })` from `retouche-dev/bun`.

| Field | Purpose |
| --- | --- |
| `voice.agents` | Writers offered next to the built-in ones, in this order. Each `name` is shown in the panel and must differ from the others and from the built-in agents |
| `kind: "acp"` | Any agent that speaks the [Agent Client Protocol](https://agentclientprotocol.com) on stdio, started with `command` and `args`: `copilot --acp`, `gemini --acp`, `opencode acp` and others. It is listed when `command` is found. It runs in a temporary folder, gets no file system or terminal from Retouche, and of the permissions it asks for, only reading and searching files inside that folder are granted; what it does without asking is up to the agent |
| `mode` | Optional, ACP only: the id of one of the agent's session modes to switch to before the run. A mode the agent does not offer fails the run with the ones it does. Without it, the agent is switched to its mode named read-only, plan or ask when it has one |
| `kind: "endpoint"` | Any OpenAI-compatible Chat Completions API: Mastra Gateway, OpenRouter, OpenAI, Ollama or LM Studio. `baseUrl` is the part before `/chat/completions`; the model needs image input and structured output |
| `apiKeyEnv` | The environment variable holding the key, sent as a Bearer token. An agent or transcriber whose variable is empty is not offered. Leave it out for a local server |
| `voice.transcriber` | An OpenAI-compatible `/audio/transcriptions` API. Each sentence is sent as one short clip; the audio is never written to disk |
| `voice.apply` | Off by default. On, the page can start edit mode: `retouche apply` runs the ACP agent you pick in the repo, hands it each card as a prompt, and passes each permission it asks for to the page to answer. Only the dev server's options turn it on, never the page. Once it is on, any script running in the page, the app's or an extension's, can start that agent and answer its permissions, so it can drive edits to the repo |

Invalid voice options stop the dev server at startup with every issue listed under Vite. Under Next.js and Bun, the route builds on its first request, which answers with them, and the overlay shows them.

## How a session works

### Listening

Voice sessions listen in one of four ways:

- **Browser** uses the browser's speech recognition, in Chrome, Edge or Safari. Chrome sends the audio to Google's speech service. Chromium forks without that service, such as Brave or Dia, aren't offered it.
- **On this device** uses Chrome's on-device recognition, offered when Chrome can run it for the language, after downloading the language once. The audio stays on the computer.
- **A local model**, on an Apple Silicon Mac: Local small, medium or large, downloaded once from Listening into your data folder, where its delete button in the Speech to text list deletes it. The dev route runs it and gets the audio as you speak, so the words show while you talk, and the audio stays on the computer. Medium and large need Node 22 or later.
- **A speech-to-text key**, from the start screen, the environment or the `voice` options, gets one clip per sentence, cut after 1.5 s of silence or at 60 s, through the dev route, which never stores it. A Mistral key gets the same sentences as they are said, streamed through the dev route, so the words show while you talk.

Recognition is primed with the page's own words, up to 60 short headings, buttons, links and labels plus the components you point at, where the browser supports it; they go nowhere else. With Browser or On this device, the microphone itself only drives the level meter.

### Pointing and screenshots

While you talk, Retouche notes each element the pointer rests on for 350 ms and each click, with its component, call site, text and box. It captures the viewport with snapdom, without the overlay, when you start a sentence or click on a screen that changed since the last capture.

Each sentence is linked to what you pointed at from 2 s before it to 1 s after it, and each of its words to what you pointed at or clicked while you said it, so "this should be removed" in the middle of a long sentence goes to the element under the pointer then. Browser and on-device recognition time each word as it is heard, a Mistral stream as it arrives and a Groq key from its word timestamps. An OpenAI or configured key, and sessions recorded before word timing, spread the words over the sentence. The agent reads each sentence with the elements marked at the words said while pointing at them.

### Where sessions are kept

The dev route keeps the session, its transcript and screenshots in your user data folder, never in the project:

| System  | Folder                                                   |
| ------- | -------------------------------------------------------- |
| macOS   | `~/Library/Application Support/retouche/`                |
| Linux   | `$XDG_DATA_HOME/retouche/` or `~/.local/share/retouche/` |
| Windows | `%LOCALAPPDATA%\retouche\`                               |

There is one folder per project (its folder name and a short hash of its path) and one per session inside it, readable by you only. `XDG_DATA_HOME`, when set to an absolute path, wins on every system. Sessions are kept until you delete them from Sessions; sessions saved by earlier versions in `node_modules/.cache/retouche/voice/` are not moved.

### The agent run

The dev route runs the agent itself, in the background, on your existing login and subscription. To write cards, none is asked to edit a file:

- Claude Code and Codex through their ACP adapter when it is installed, switched to their read-only or plan mode; otherwise `claude -p` with no tools, and `codex exec` in a read-only sandbox;
- Mastra Code through `mastracode --acp` in fast mode when that answers; otherwise `mastracode` headless in fast mode, with every tool that writes denied. Either way it starts the MCP servers of its global config: Mastra Code has no switch that turns them off;
- Oh My Pi through `omp acp --approval-mode always-ask`, in plan mode;
- any other ACP agent in its read-only, plan or ask mode when it has one.

Of the permissions an ACP agent asks for, only reading and searching files inside its temporary folder are granted; what it does without asking is up to the agent. Each run uses the model and effort shown under Written by: the model first, then an effort that model offers. Left alone, Claude Code runs Sonnet at low effort, and Codex and Mastra Code their default model at low effort, whether through their CLI or their ACP adapter; an agent that can't list its models runs on these too.

It looks for each CLI on `PATH`, in `~/.local/bin` and the usual install folders; `RETOUCHE_CLAUDE_PATH`, `RETOUCHE_CODEX_PATH`, `RETOUCHE_MASTRACODE_PATH` and `RETOUCHE_OMP_PATH` point it at one elsewhere, and keep Claude Code and Codex on their CLI. An ACP agent is started for each run in a temporary folder and stopped after it; an endpoint gets the session and its screenshots in one Chat Completions request. Page text and speech reach the agent marked as untrusted.

Retouche finds registry agents by their command on `PATH`; an npm one counts only when that command belongs to its package. It never downloads, installs or runs an agent you haven't installed. The registry itself is read from `cdn.agentclientprotocol.com` in the background, at most once a day, and kept in your data folder; nothing is sent with it. `RETOUCHE_ACP_REGISTRY` points it at another URL, read on the next start without waiting for the day to pass, or `off` turns it off.

Each run rewrites the whole list, keeps the ids of the cards it keeps, and leaves out the ones you dismissed. Write while I talk runs the agent 1.5 s after each new sentence, one run at a time.

Edit mode is the one run that edits. The dev route starts `retouche apply` in the background, which runs the agent picked under Edited by in the project's root, in the agent's own mode, with its own tools. Each card reaches it as one turn: the card and what you said, with the screenshots it names attached when the agent takes images. The agent reports each card through `report_feedback`, the one MCP server Retouche gives it; a turn that ends without a report leaves its card skipped, noted "ended without a report". Every permission it asks for goes to the page. One edit mode runs per project, and what it does is kept in the project's data folder, which is how a reloaded page picks it up.

Copying a card saves the annotated screenshot it shows in the session's folder, one file per card and moment, so a path you copied keeps showing that moment after a run points the card elsewhere. When the figure can't be drawn or saved, the copy names the plain screenshot, and a card that points at nothing names none.

A reload in the same tab picks the recording up where it was, with the words the dev server had not saved yet, so a dev server restart loses none of them; screenshots it had not saved are lost. After more than 20 s away, or in a duplicated tab, the panel offers to continue it instead.
