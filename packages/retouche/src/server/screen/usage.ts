export const LOOK_USAGE = `Usage: retouche look [--after <mark> | --conversation <id>]
                     [--wait <seconds>]

  Print what the developer points at and says anywhere on their Mac,
  recorded by the Retouche app: the app in front, the address of the
  tab, the element under the pointer, the words, and pictures. It needs
  no setup in a project and runs from any folder.

  Alone, it prints the last conversation from its start, with every
  recording that goes on with it. With --after, only what is new since
  the mark an earlier look printed. With --conversation, an earlier
  conversation, by the id in the prompt the app copies. With --wait, it
  waits that long for something to be said.\n`;
