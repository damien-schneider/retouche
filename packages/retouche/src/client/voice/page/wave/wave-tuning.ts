export interface WaveTuning {
  aberration: number;
  amplitude: number;
  blur: number;
  blurAhead: number;
  blurBehind: number;
  cornerRadius: number;
  hairlineFade: number;
  hairlineLinger: number;
  hairlineOpacity: number;
  hairlineWhite: number;
  hairlineWidth: number;
  lead: number;
  lensWidth: number;
  linger: number;
  nearBlur: number;
  rimFade: number;
  rimPulse: number;
  rimSoftness: number;
  rimStrength: number;
  rimUnevenness: number;
  rimWidth: number;
  strength: number;
  swell: number;
  tail: number;
  travel: number;
}

export const WAVE_TUNING: WaveTuning = {
  aberration: 0.32,
  amplitude: 26,
  blur: 14,
  blurAhead: 75,
  blurBehind: 180,
  cornerRadius: 28,
  hairlineFade: 1.4,
  hairlineLinger: 0.1,
  hairlineOpacity: 0.8,
  hairlineWhite: 0.9,
  hairlineWidth: 1.5,
  lead: 100,
  lensWidth: 120,
  linger: -0.25,
  nearBlur: 7,
  rimFade: 2,
  rimPulse: 0.6,
  rimSoftness: 180,
  rimStrength: 0.72,
  rimUnevenness: 1,
  rimWidth: 14,
  strength: 0.56,
  swell: 16,
  tail: 220,
  travel: 1.05,
};
