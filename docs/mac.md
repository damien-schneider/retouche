# Pointing at anything on your Mac

The other ways to use Retouche need it set up in a React app. Retouche Desktop, the app for Mac, needs nothing in your projects. Click Record, point at anything on screen and talk. Your coding agent reads what you pointed at, and when, with `retouche look`.

It works on any site in your browser, in Electron apps and in native ones.

## What your agent gets

- Your words, each next to the element you pointed at when you said it.
- The text you select, in any app: a page, an editor, a terminal. From Zed it also gets the file and the lines.
- The app in front, its window, and the address of the tab.
- The element under the pointer: its role, text, `id`, classes, size and position, and the elements around it.
- The project folder, when the page comes from a development server on your Mac. That's how the agent follows you from one project to another.
- Two pictures of each thing you talked about, the window and the whole screen, with an orange outline around the element.

Text counts as selected until you select something else or clear it, so you can select an error, switch to the browser and say "fix this". It is cut after 4,000 characters.

Zed and the terminal of VS Code don't tell other apps what is selected in them. Retouche presses Command-C there once you have selected with the mouse, reads the text and puts your clipboard back. If you select there with the keyboard, press Command-C yourself and Retouche reads it.

Safari doesn't name an element without text, like a block of color or an image with no description. Your agent then has the page, the position of the pointer and the picture.

A page without Retouche in it says nothing about its source. There is no component name and no source line, so the agent searches the project for the text, the `id` or the classes. When you need the exact line, use [voice sessions](voice.md) in development or [recording on your deployed site](live.md).

## Build the app

It needs macOS 26, Xcode 26, [Rust](https://rustup.rs/) and a clone of this repository:

```bash
bun install
bun run install:desktop
open -a "Retouche Desktop"
```

To update it later, pull and run the first two again. The app quits and reopens by itself. While you record, the command stops and changes nothing.

A bar appears at the bottom of the screen. Drag it wherever it's out of your way. The first time, it asks for three permissions:

| Permission       | What it's for                          |
| ---------------- | -------------------------------------- |
| Accessibility    | Names the element under the pointer    |
| Screen Recording | Takes a picture of what you talk about |
| Microphone       | Times your words                       |

## Use it in a call with your agent

1. Start your agent in the folder that holds your projects. It has to run on this Mac: an agent in the cloud can't read the recording.
2. Give it the prompt: click the copy icon in the bar, and paste. If your agent has the [skill](#say-retouche-to-your-agent), say "retouche" instead. You can also do this while you record.
3. Pick [what writes your words](#pick-what-writes-your-words) in the bar, and click **Record**. An orange outline follows what you point at, and your words show at the bottom of the screen as they are heard. Clicks go through both.

The agent runs `retouche look` in a loop. Each answer ends with the command that waits for what you say next, so it gets every sentence once. In a call the agent also hears you, but it can't tell when each word was said. The recording can, which is how "make this one bigger" finds the right button.

Recording stops when you click **Stop**, after 30 minutes without a word, or when the Mac sleeps. A recording in which you said nothing is deleted when it stops. The Retouche icon in the menu bar does the same as the bar, from the keyboard.

## See what your agent sees

Click the lines at the left end of the bar, or **Show Transcript** in the menu bar. A window opens around the bar and lists the conversations of the last week, each one the way your agent gets it:

- **Timeline** puts your words and the elements you pointed at along the recording, each at its time. The lines on the left get wider where you spoke. Rest the pointer on a word, an element or a line to see what goes with it, or press Tab then the arrow keys to go word by word. Click an element to open its pictures.
- **Exact Text** is what your agent reads, word for word.

To have your agent work from a conversation you already recorded, pick it in the list and click the copy icon in the bar. Your agent makes the changes you asked for in it, then waits for you to record more. With the transcript closed, or on a new conversation, it only waits for your next recording. Retouche always opens on a new conversation.

The transcript follows along while you record, and stays open until you click the lines again or press Esc.

Click **Record** while a conversation is open to go on with it. What you say comes under what is there, after the time you started again. To start another one, click **New conversation** at the top of the window, or press Command-N, then **Record**. With the window closed, **Record** always starts a new one.

An agent that already follows you goes on with the next part by itself. One you start later reads the conversation from the start, every part in order, then follows you too.

To delete a conversation, rest the pointer on it and click the trash can. All its parts go, with their pictures.

## Pick what writes your words

The menu on the left of **Record** picks Apple or Mistral. The one on the right picks the language you speak, or where Mistral runs:

| Choice | Languages | Where your voice goes | What it needs |
| --- | --- | --- | --- |
| A language, from Apple | That one only | Stays on your Mac | Nothing. The first recording in a language downloads it from Apple |
| Mistral, online | Any, or the ones you pick | Sent to Mistral | A [Mistral key](https://console.mistral.ai/api-keys), pasted once. Mistral bills the audio it gets |
| Mistral, on this Mac | Any, found sentence by sentence | Stays on your Mac | Local medium or Local large, downloaded from a [voice session](voice.md#listening), and 4 GB of memory |

Apple drops what you say in another language than the one you picked. If you mix two, pick Mistral. Change language at the end of a sentence: inside one, a word from another language can come out wrong.

Mistral, online can take a sentence for a language you don't speak, and write French as Russian. To stop that, open the menu on the right of **Record**, then **Languages You Speak**, and pick yours, up to five. Your next recording uses them.

Mistral gives no time for each word, so Retouche works it out from when the word arrives. It is right to about half a second.

The Mistral key is encrypted in your Mac's Keychain, as "Retouche Mistral key", and macOS asks you before another app reads it. Voice sessions keep their own copy elsewhere, so paste it there too if you use both. **Forget Mistral Key**, in the menu on the left of **Record**, deletes it.

## Say "retouche" to your agent

The skill tells your agent which command to run and how to follow you, so you don't paste a prompt each time:

```bash
npx skills add damien-schneider/retouche -g
```

It runs `retouche look`, and looks for the app in `/Applications` if your shell doesn't know that command.

## `retouche look`

```bash
retouche look                             # the last conversation, from its start
retouche look --conversation <id>         # an earlier one, by the id in the prompt you copy
retouche look --after <mark>              # only what is new since an earlier look, which prints its mark
retouche look --after <mark> --wait 50    # the same, and waits up to 50 seconds for you to say something
```

Each answer starts with the day and time of the recording, and the time it is now. That tells your agent an old request from one you just made.

The app adds the `retouche` command each time it opens, as a link in `~/.local/bin`. If that folder doesn't exist, isn't in your `PATH`, or already has another `retouche`, the prompt you copy has the whole path of the command instead. If you delete the app, delete the link too.

It runs from any folder. It shares nothing with `retouche next`, `retouche listen` and `retouche apply`, which read recordings made in an app where Retouche is set up.

## What stays private

- Your voice is turned into text on your Mac, unless you pick **Mistral, online**, which gets the audio while you talk and nothing while you are silent. Retouche never saves the audio.
- What is typed in a field is read only if you select it, and never in a field of one line, where passwords, searches and addresses go. It can still show in a picture.
- Your clipboard is read only in the apps that hide their selection, when you copy there while recording. What a password manager marks as secret is skipped.
- The text you select while recording is saved, even if you say nothing about it, unless you say nothing in the whole recording.
- Your words on screen, the bar and the transcript are left out of the pictures.
- A picture is saved only if you said something around the time you pointed.
- The address of a site loses its query and hash, which can carry a token. Pages served from your Mac keep theirs.
- Recordings are in `~/Library/Application Support/retouche/screen`, readable by your account only. Each one is deleted after a week, even when a later one goes on with its conversation, or when you move the conversation to the Trash.

Pictures are outside your projects, so your agent may ask you before it opens the first one.

Your agent sends what it reads to its own model, pictures included. The whole screen is in them, so close what you wouldn't show.
