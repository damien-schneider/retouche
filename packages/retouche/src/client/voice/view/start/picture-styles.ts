export const PICTURE_STYLES = `
.dt-voice-picture {
  --dt-loop: 6s 300ms infinite both;
  width: 260px; height: 124px; overflow: visible; animation: dt-keep-in 260ms var(--rt-ease) both;
}
.dt-voice-picture-page > rect:first-child { fill: var(--rt-bg); stroke: var(--rt-border); }
.dt-voice-picture-title { fill: var(--rt-text-faint); opacity: .45; }
.dt-voice-picture-line { fill: var(--rt-text-faint); opacity: .22; }
.dt-voice-picture-element { fill: var(--rt-text-faint); opacity: .18; }
.dt-voice-picture-target {
  fill: color-mix(in srgb, var(--rt-accent) 14%, transparent); stroke: var(--rt-accent); stroke-dasharray: 3 2.5;
}
.dt-voice-picture-page > .dt-voice-picture-target { animation: dt-pic-hover var(--dt-loop); }
.dt-voice-picture-flash { fill: var(--rt-text); opacity: 0; animation: dt-pic-flash var(--dt-loop); }
.dt-voice-picture-frame { stroke: var(--rt-text); stroke-width: 1.75; stroke-linecap: round; }
.dt-voice-picture-page > .dt-voice-picture-frame {
  transform-box: fill-box; transform-origin: center; animation: dt-pic-frame var(--dt-loop);
}
.dt-voice-picture-card > rect:first-child { fill: var(--rt-bg); stroke: var(--rt-border); }
.dt-voice-picture-card { animation: dt-pic-card var(--dt-loop); }
.dt-voice-picture-thumb { fill: var(--rt-bg-subtle); }
.dt-voice-picture-said > rect { fill: var(--rt-text-faint); opacity: .4; }
.dt-voice-picture-said > rect:first-child { opacity: .6; }
.dt-voice-picture-said { animation: dt-pic-said var(--dt-loop); }
.dt-voice-picture-shot {
  transform-box: fill-box; transform-origin: 0 0; translate: 166px -30px; scale: .8;
  animation: dt-pic-shot var(--dt-loop);
}
.dt-voice-picture-speech { transform-box: fill-box; transform-origin: 0 0; animation: dt-pic-speech var(--dt-loop); }
.dt-voice-picture-speech > rect:first-child { fill: var(--rt-accent); }
.dt-voice-picture-speech > rect + rect {
  fill: var(--rt-accent-text); transform-box: fill-box; transform-origin: center;
  animation: dt-talk 1.1s ease-in-out infinite alternate;
}
.dt-voice-picture-speech > rect:nth-child(3) { animation-duration: .9s; animation-delay: -.3s; }
.dt-voice-picture-speech > rect:nth-child(4) { animation-duration: 1.3s; animation-delay: -.7s; }
.dt-voice-picture-speech > rect:nth-child(5) { animation-duration: 1s; animation-delay: -.2s; }
.dt-voice-picture-speech > rect:nth-child(6) { animation-duration: 1.2s; animation-delay: -.5s; }
.dt-voice-picture-speech > rect:nth-child(7) { animation-duration: .95s; animation-delay: -.8s; }
.dt-voice-picture-cursor-x { translate: 70px 0; animation: dt-pic-x var(--dt-loop); animation-timing-function: cubic-bezier(.6, 0, .3, 1); }
.dt-voice-picture-cursor-y { translate: 0 78px; animation: dt-pic-y var(--dt-loop); animation-timing-function: cubic-bezier(.2, .7, .3, 1); }
.dt-voice-picture-cursor {
  fill: #111111; stroke: #ffffff; stroke-width: 1.2; stroke-linejoin: round;
  filter: drop-shadow(0 1px 1.5px rgb(0 0 0 / 35%));
  transform-box: fill-box; transform-origin: 0 0; animation: dt-pic-press var(--dt-loop);
}
@keyframes dt-pic-x { 0%, 4% { translate: 128px 0; } 18%, 70% { translate: 70px 0; } 86%, 100% { translate: 128px 0; } }
@keyframes dt-pic-y { 0%, 4% { translate: 0 44px; } 18%, 70% { translate: 0 78px; } 86%, 100% { translate: 0 44px; } }
@keyframes dt-pic-press { 0%, 46% { scale: 1; } 48% { scale: .82; } 51%, 100% { scale: 1; } }
@keyframes dt-pic-hover { 0%, 15% { opacity: 0; } 19%, 72% { opacity: 1; } 77%, 100% { opacity: 0; } }
@keyframes dt-pic-flash { 0%, 47% { opacity: 0; } 48% { opacity: .35; } 55%, 100% { opacity: 0; } }
@keyframes dt-pic-frame {
  0%, 46% { opacity: 0; scale: 1.2; }
  50%, 72% { opacity: 1; scale: 1; }
  77% { opacity: 0; scale: 1; }
  100% { opacity: 0; scale: 1.2; }
}
@keyframes dt-pic-speech {
  0%, 21% { opacity: 0; scale: .6; translate: 0 0; }
  25%, 52% { opacity: 1; scale: 1; translate: 0 0; }
  62%, 100% { opacity: 0; scale: .55; translate: 82px -12px; }
}
@keyframes dt-pic-shot {
  0%, 51% { opacity: 0; scale: 1; translate: 0 0; }
  52% { opacity: 1; scale: 1; translate: 0 0; }
  64%, 88% { opacity: 1; scale: .8; translate: 166px -30px; }
  94%, 100% { opacity: 0; scale: .8; translate: 166px -30px; }
}
@keyframes dt-pic-card {
  0%, 52% { opacity: 0; translate: 10px 0; }
  60%, 88% { opacity: 1; translate: 0 0; }
  94% { opacity: 0; translate: 0 0; }
  100% { opacity: 0; translate: 10px 0; }
}
@keyframes dt-pic-said { 0%, 57% { opacity: 0; } 63%, 100% { opacity: 1; } }
@keyframes dt-talk { 0% { scale: 1 1; } 40% { scale: 1 .45; } 70% { scale: 1 .8; } 100% { scale: 1 .3; } }
`;
