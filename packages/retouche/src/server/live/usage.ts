export const OPEN_USAGE = `Usage: retouche open <file>

  Show a recording downloaded from the deployed app, with the source
  line of each element, and offer to hand it to your coding agent.
  Run it in your app's folder.\n`;

export const LISTEN_USAGE = `Usage: retouche listen <origin> [--route <path>]

  Receive what you record on the deployed app at <origin>, like
  https://app.example.com. Run it in your app's folder.

  Alone, it takes what this computer's browser sends, from a page you
  give the code it prints.

  With --route, it reads what anyone allowed recorded from the app's
  own route, and asks you about each request. It needs the route's read
  token in RETOUCHE_LIVE_TOKEN.\n`;
