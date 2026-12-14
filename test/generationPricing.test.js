import assert from "node:assert/strict";
import test from "node:test";

import {
  estimateImageRunCost,
  estimateVideoRunCost,
  formatPricedRunLabel,
  generationProviderFromSettings
} from "../src/generationPricing.js";

test("image run estimates include quality, edit route, provider, and batch count", () => {
  assert.equal(estimateImageRunCost({
    model: "OpenAI Image 2",
    resolution: "4K",
    aspectRatio: "16:9",
    quality: "high",
    batchCount: 4
  }), 1.604);
  assert.equal(estimateImageRunCost({
    model: "OpenAI Image 2",
    resolution: "4K",
    aspectRatio: "16:9",
    quality: "high",
    referenceCount: 1,
    batchCount: 4
  }), 1.652);
  assert.equal(estimateImageRunCost({
    model: "Nano Banana 3",
    resolution: "2K",
    provider: "fal",
    batchCount: 4
  }), null);
  assert.equal(estimateImageRunCost({
    model: "Nano Banana 3",
    resolution: "2K",
    provider: "krea",
    batchCount: 4
  }), null);
});

test("video run estimates include duration and batch count and ignore unavailable models", () => {
  const options = { model: "Seedance 2.5", duration: "5 seconds", resolution: "720p", provider: "fal" };
  const single = estimateVideoRunCost(options);
  assert.ok(single > 0);
  assert.equal(estimateVideoRunCost({ ...options, batchCount: 2 }), single * 2);
  assert.equal(estimateVideoRunCost({ ...options, model: "Unavailable model" }), null);
});

test("provider selection follows the enabled configured key priority", () => {
  assert.equal(generationProviderFromSettings({
    falKeyConfigured: true,
    kreaApiKeyConfigured: true,
    providerPreferences: { fal: true, krea: true }
  }), "fal");
  assert.equal(generationProviderFromSettings({
    falKeyConfigured: true,
    kreaApiKeyConfigured: true,
    providerPreferences: { fal: false, krea: true }
  }), "krea");
  assert.equal(formatPricedRunLabel("Run Video", 4.22), "Run Video (Est. $4.22)");
});

test("Krea token-priced images do not inherit a different provider's image tariff", () => {
  assert.equal(estimateImageRunCost({ model: "OpenAI Image 2", provider: "krea", quality: "high", batchCount: 4 }), null);
});
