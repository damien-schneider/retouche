const FEED = [
  "SJC2 latency 71 ms",
  "SeaMeWe-5 restored",
  "Marseille IXP peak",
  "Singapore relay up",
  "Tokyo edge warm",
  "Lisbon landing ok",
];

export function element<Kind extends Element>(
  id: string,
  kind: new () => Kind
): Kind {
  const found = document.querySelector(`#${id}`);
  if (!(found instanceof kind)) {
    throw new TypeError(`#${id} is missing`);
  }
  return found;
}

function drawSine(canvas: HTMLCanvasElement, time: number) {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = getComputedStyle(canvas).getPropertyValue("--accent");
  context.lineWidth = 3;
  context.beginPath();
  for (let x = 0; x <= canvas.width; x += 4) {
    const y = canvas.height / 2 + Math.sin(x / 22 + time / 260) * 26;
    context.lineTo(x, y);
  }
  context.stroke();
}

export function startMovers(isStill: () => boolean): void {
  const counter = element("counter", HTMLDivElement);
  const feed = element("feed", HTMLDivElement);
  const sine = element("sine", HTMLCanvasElement);
  feed.innerHTML = Array.from({ length: 6 }, () => FEED)
    .flat()
    .map((line) => `<div>${line}</div>`)
    .join("");
  element("box", HTMLDivElement).animate(
    [
      { transform: "translate(0, 0)" },
      { transform: "translate(180px, 40px)" },
      { transform: "translate(0, 0)" },
    ],
    { duration: 1600, easing: "ease-in-out", iterations: Infinity }
  );
  let count = 0;
  let scrolled = 0;
  setInterval(() => {
    if (!isStill()) {
      count += 1;
      counter.textContent = String(count);
    }
  }, 120);
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    if (isStill()) {
      return;
    }
    drawSine(sine, now);
    scrolled = (scrolled + 0.6) % (feed.scrollHeight / 2);
    feed.scrollTop = scrolled;
  };
  requestAnimationFrame(tick);
}

export function holdMovers(isStill: boolean): void {
  for (const animation of document.getAnimations()) {
    if (isStill) {
      animation.pause();
    } else {
      animation.play();
    }
  }
}
