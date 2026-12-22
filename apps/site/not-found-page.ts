import { FAVICON } from "./src/logo.ts";

// A static page, not a route: the prerender only accepts responses that
// succeed, and Vercel serves this file for every address with nothing behind it.
export const NOT_FOUND_PAGE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <meta name="color-scheme" content="light dark" />
    <title>Page not found | Retouche</title>
    <link rel="icon" href="${FAVICON}" />
    <style>
      body {
        display: grid;
        place-content: center;
        justify-items: start;
        box-sizing: border-box;
        min-height: 100vh;
        min-height: 100dvh;
        margin: 0;
        padding: 24px;
        font: 16px/1.5 ui-sans-serif, system-ui, sans-serif;
      }
      h1 {
        margin: 16px 0 4px;
        font-size: 24px;
        line-height: 1.3;
      }
      p {
        margin: 0 0 16px;
      }
      a {
        color: inherit;
        text-underline-offset: 3px;
      }
    </style>
  </head>
  <body>
    <img alt="" height="32" src="${FAVICON}" width="32" />
    <h1>Page not found</h1>
    <p>There is nothing at this address.</p>
    <a href="/">Go to the Retouche home page</a>
  </body>
</html>
`;
