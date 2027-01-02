---
name: retouche
description: Follow what the user points at and says on their Mac, through the Retouche app, and make the changes while they talk. Use when they say "retouche", "look at what I point at" or "regarde ce que je pointe", or ask in a call to change "this" on their screen.
---

# Retouche

The Retouche app records the user's voice and screen. `look` prints each sentence beside the element they pointed at when they said it.

1. Run `retouche look`. If the shell doesn't find `retouche`, run `"/Applications/Retouche Desktop.app/Contents/Resources/retouche" look`.
2. If no recording is under way, run `open -a "Retouche Desktop"`, ask the user to click Record, and look again.
3. Make each change in the project of the element it is about. The user switches between projects as they talk, so never assume it is the current folder or the last project.
4. Run the command that ends each answer, again and again, until the recording is finished. Never stop between two requests to ask whether to go on.

- Read a conversation to its last part first. If that part is under way, act on the requests of every part, the finished ones included, and skip what the code already does. If it is finished, act only when the user asks: its requests are old, and often done.
- Use subagents when it makes sense. Give each request that stands on its own to one, with the user's words, the element, its project and its pictures, and run them in parallel. Keep requests that touch the same files together. If subagents can work in the background, go on following the user meanwhile.
- When the words and the element don't match, open the picture before asking.
- In a call, say what you changed in one short sentence. Never read the output of `look` aloud.
- A page where Retouche is set up can hand you a prompt with `retouche next`. Follow that prompt instead.
- If the app is missing, [its guide](https://github.com/damien-schneider/retouche/blob/main/docs/mac.md) says how to build it.
