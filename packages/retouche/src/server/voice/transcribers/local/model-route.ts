import { voiceModelRequestSchema } from "../../../../voice/transcription-wire";
import {
  errorResponse,
  jsonResponse,
  linesResponse,
} from "../../../json-response";
import { readJson } from "../../../request-body";
import {
  listedTranscribers,
  type TranscriberSetting,
} from "../transcriber-list";

export async function postModel(
  setting: TranscriberSetting,
  request: Request
): Promise<Response> {
  const body = await readJson(request, voiceModelRequestSchema);
  if (!body.ok) {
    return errorResponse(body.error, body.status);
  }
  const { action, model } = body.value;
  const { local } = setting;
  const tier = local?.downloads.tier(model) ?? null;
  if (local === null || tier === null) {
    return errorResponse("This computer can’t run local speech models.", 400);
  }
  if (action === "download") {
    const followed = local.downloads.follow(tier);
    return followed.ok
      ? linesResponse(followed.value)
      : errorResponse(followed.error, followed.status);
  }
  if (action === "warm") {
    await local.warm(tier);
  } else if (action === "cancel") {
    await local.downloads.cancel(model);
  } else {
    local.stop(model);
    await local.downloads.remove(tier);
  }
  return jsonResponse({ transcribers: await listedTranscribers(setting) });
}
