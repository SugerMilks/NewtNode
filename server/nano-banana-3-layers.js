import { setTimeout as sleep } from "node:timers/promises";
import { nanoBanana3ModelName, nanoBanana3LayersEndpoint as endpoint } from "../src/nanoBanana3.js";
import { createSingleSubmissionFalClient } from "./fal-single-submission.js";

export function createNanoBanana3LayersClient({ createClient = createSingleSubmissionFalClient, pause = sleep, now = Date.now } = {}) {
  const clientFor = key => createClient({ credentials: key, endpoint, model: nanoBanana3ModelName });
  return {
    async upload({ buffer, mimeType, fileName }, key) {
      return clientFor(key).storage.upload(new File([buffer], fileName, { type: mimeType }));
    },
    async submit({ key, input }) {
      const result = await clientFor(key).queue.submit(endpoint, { input });
      if (!result.request_id) throw new Error("Fal did not confirm a request ID. Check Fal history before generating again.");
      return { requestId: result.request_id };
    },
    async waitForResult({ key, requestId }) {
      const client = clientFor(key), deadline = now() + 20 * 60 * 1000;
      // Poll only. SDK subscription timeouts cancel jobs; an interrupted local wait must not.
      while (now() < deadline) {
        const status = await client.queue.status(endpoint, { requestId, logs: false, abortSignal: AbortSignal.timeout(60000) });
        if (status.status === "COMPLETED") {
          const result = await client.queue.result(endpoint, { requestId, abortSignal: AbortSignal.timeout(60000) });
          const layers = result.data?.layers;
          return { job: { outputs: Array.isArray(layers) ? layers.map(layer => layer.url) : null,
            layers: Array.isArray(layers) ? layers.map((_, index) => ({ z_index: index })) : null } };
        }
        if (!["IN_QUEUE", "IN_PROGRESS"].includes(status.status)) throw new Error(`Fal returned status ${status.status}. Check the existing request.`);
        await pause(2000);
      }
      throw new Error("Fal is still processing. Check this request again to continue waiting without generating.");
    }
  };
}
