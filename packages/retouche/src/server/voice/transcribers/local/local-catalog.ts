import { join } from "node:path";

import type { LocalModel } from "../../../../protocol";

export interface ModelPart {
  bytes: number;
  isArchive: boolean;
  path: string;
  sha256: string;
  url: string;
}

export type EngineKind = "sherpa" | "voxtral";

export interface LocalTier {
  engine: EngineKind;
  id: LocalModel;
  model: string;
  name: string;
  parts: readonly ModelPart[];
  weights: string;
}

export const SHERPA_RUNTIME = "sherpa-node";
export const NEMOTRON_FOLDER = "nemotron-3.5-160ms";
export const LLAMA_FOLDER = "llama-b13002";
export const VOXTRAL_FOLDER = "voxtral";
export const VOXTRAL_AUDIO = join(VOXTRAL_FOLDER, "mmproj-Q8_0.gguf");
const VOXTRAL_Q2 = join(VOXTRAL_FOLDER, "Q2_K.gguf");
const VOXTRAL_Q4 = join(VOXTRAL_FOLDER, "Q4_K_M.gguf");

const NPM = "https://registry.npmjs.org";
const HUGGING_FACE = "https://huggingface.co";
const GGML_VOXTRAL = `${HUGGING_FACE}/ggml-org/Voxtral-Mini-4B-Realtime-2602-GGUF/resolve/0b0f7ac97a2bc290053ec2339b70227c59ae6386`;
const SMALLER_VOXTRAL = `${HUGGING_FACE}/mradermacher/Voxtral-Mini-4B-Realtime-2602-GGUF/resolve/912d0b24fde90ee3c24d977ab6bb4b461d65b710`;

const SHERPA_PARTS: readonly ModelPart[] = [
  {
    bytes: 15_082,
    isArchive: true,
    path: join(SHERPA_RUNTIME, "node_modules", "sherpa-onnx-node"),
    sha256: "aef90cc7c7923266e58e1f52405ac1967ea3a3a4478602301e3b9e3e683a1380",
    url: `${NPM}/sherpa-onnx-node/-/sherpa-onnx-node-2.0.3.tgz`,
  },
  {
    bytes: 10_321_951,
    isArchive: true,
    path: join(SHERPA_RUNTIME, "node_modules", "sherpa-onnx-darwin-arm64"),
    sha256: "7e48259845d72528d344a0a4ca4c2837af7a6ea111bf5604096707dc3d3e2ff8",
    url: `${NPM}/sherpa-onnx-darwin-arm64/-/sherpa-onnx-darwin-arm64-2.0.3.tgz`,
  },
  {
    bytes: 475_273_363,
    isArchive: true,
    path: NEMOTRON_FOLDER,
    sha256: "a81909a1780d84cff16d73c15e13e67d9d81d8839faf14870d507d8499f7a61a",
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemotron-3.5-asr-streaming-0.6b-160ms-int8-2026-06-11.tar.bz2",
  },
];

const LLAMA_PARTS: readonly ModelPart[] = [
  {
    bytes: 17_079_040,
    isArchive: true,
    path: LLAMA_FOLDER,
    sha256: "b5bed83367d570b3ba97f44b72c0b7a3a91d1d1200ee6d6036282cf1e4fb6d5d",
    url: "https://github.com/ggml-org/llama.cpp/releases/download/b13002/llama-b13002-bin-macos-arm64.tar.gz",
  },
  {
    bytes: 1_063_756_032,
    isArchive: false,
    path: VOXTRAL_AUDIO,
    sha256: "f28ae3e40f2b610c1c39b5c936ae854b73d0fc487518c6f69b76c22dbcea9ee3",
    url: `${GGML_VOXTRAL}/mmproj-Voxtral-Mini-4B-Realtime-2602-Q8_0.gguf`,
  },
];

export const APPLE_SILICON_TIERS: readonly LocalTier[] = [
  {
    engine: "sherpa",
    id: "local-small",
    model: "Nemotron 3.5",
    name: "Local small",
    parts: SHERPA_PARTS,
    weights: NEMOTRON_FOLDER,
  },
  {
    engine: "voxtral",
    id: "local-medium",
    model: "Voxtral Realtime, compressed",
    name: "Local medium",
    parts: [
      ...LLAMA_PARTS,
      {
        bytes: 1_461_756_736,
        isArchive: false,
        path: VOXTRAL_Q2,
        sha256:
          "76ef1d9d7d1a7df55cc41824ed2d81893bd03efe8dfb3b26816d6a7a0a4a5df6",
        url: `${SMALLER_VOXTRAL}/Voxtral-Mini-4B-Realtime-2602.Q2_K.gguf`,
      },
    ],
    weights: VOXTRAL_Q2,
  },
  {
    engine: "voxtral",
    id: "local-large",
    model: "Voxtral Realtime",
    name: "Local large",
    parts: [
      ...LLAMA_PARTS,
      {
        bytes: 2_551_244_000,
        isArchive: false,
        path: VOXTRAL_Q4,
        sha256:
          "aa7a91fd78a896562642c61950887ec18c999425ab064bfc5ca9e64f8f5b29be",
        url: `${GGML_VOXTRAL}/Voxtral-Mini-4B-Realtime-2602-Q4_K_M.gguf`,
      },
    ],
    weights: VOXTRAL_Q4,
  },
];

export function hostTiers(): readonly LocalTier[] {
  return process.platform === "darwin" && process.arch === "arm64"
    ? APPLE_SILICON_TIERS
    : [];
}
