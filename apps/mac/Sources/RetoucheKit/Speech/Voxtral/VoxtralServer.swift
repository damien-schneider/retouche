import Foundation

/// Where a Voxtral model listens. Mistral's own API and llama.cpp name the same messages differently.
struct VoxtralServer: Sendable {
  let request: URLRequest
  /// Sent before any audio.
  let settings: String?
  let audioType: String
  let end: String

  static func mistral(api: URL, key: String) -> VoxtralServer {
    var request = URLRequest(url: api.appending(path: "audio/transcriptions/realtime").appending(queryItems: [
      // Also in packages/retouche/src/server/voice/transcribers/transcriber-presets.ts.
      URLQueryItem(name: "model", value: "voxtral-mini-transcribe-realtime-3-1")
    ]))
    request.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
    return VoxtralServer(
      request: request,
      settings: """
        {"type":"session.update","session":{"audio_format":{"encoding":"pcm_s16le","sample_rate":16000},\
        "target_streaming_delay_ms":480}}
        """,
      audioType: "input_audio.append", end: #"{"type":"input_audio.end"}"#)
  }

  static func llama(at address: URL) -> VoxtralServer {
    VoxtralServer(
      request: URLRequest(
        url: address.appending(path: "v1/realtime").appending(queryItems: [
          URLQueryItem(name: "intent", value: "transcription")
        ])),
      settings: nil, audioType: "input_audio_buffer.append",
      end: #"{"type":"input_audio_buffer.commit","final":true}"#)
  }
}
