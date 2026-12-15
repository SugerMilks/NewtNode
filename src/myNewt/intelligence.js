import { currentOpenAiRates } from "../pricingCatalog.js";

export const myNewtIntelligenceLevels = Object.freeze([
  { value: "low", label: "Low", maxOutputTokens: 4000 },
  { value: "medium", label: "Medium", maxOutputTokens: 6000 },
  { value: "high", label: "High", maxOutputTokens: 8000 },
  { value: "xhigh", label: "Extra high", maxOutputTokens: 12000 },
  { value: "max", label: "Maximum", maxOutputTokens: 16000 }
]);

export function myNewtIntelligence(value) {
  return myNewtIntelligenceLevels.find((level) => level.value === value) || myNewtIntelligenceLevels[2];
}

export const myNewtReasoningModes = Object.freeze([
  { value: "auto", label: "Auto" }, { value: "economy", label: "Economy" }, { value: "best", label: "Best" }
]);

// Standard API rates per million tokens, verified 2026-09-04.
// https://developers.openai.com/api/docs/pricing
export const myNewtModelRates = Object.freeze({
  "gpt-5.6-luna": { input: 0.2, cached: 0.02, writes: 0.25, output: 1.2 },
  "gpt-5.6-terra": { input: 2, cached: 0.2, writes: 2.5, output: 12 },
  "gpt-5.6-sol": { input: 4, cached: 0.4, writes: 5, output: 20 },
  // GPT-6 Sol Standard rates verified 2026-11-04; used by Smart Text, not agent model selection.
  "gpt-6-sol": { input: 2, cached: 0.2, writes: 2.5, output: 10, long: { input: 4, cached: 0.4, writes: 5, output: 15 } },
  // GPT-6.2 Sol Standard rates verified 2026-11-22, including Fal/OpenRouter.
  "gpt-6.2-sol": { input: 2, cached: 0.1, writes: 2.5, output: 10, long: { input: 4, cached: 0.2, writes: 5, output: 15 } },
  "gpt-6-astra": { input: 10, cached: 1, writes: 12.5, output: 50 },
  // OpenAI Standard rates verified 2026-12-13.
  "gpt-6.3-astra": { input: 8, cached: 0.4, writes: 10, output: 40, long: { input: 16, cached: 0.8, writes: 20, output: 60 } }
});

export const MY_NEWT_MODEL = "gpt-6.3-astra";

export function myNewtBestModel(provider) {
  // Match the other creative nodes and the models in the Atlas rate catalog.
  return provider === "atlas" ? "gpt-6-astra" : MY_NEWT_MODEL;
}

function planningReason(brief, referenceCount) {
  const workflowIssue = /\b(workflow|task|node|generation|render|run)\b/i.test(brief)
    && /\b(failed|failing|broken|stuck|errors?)\b/i.test(brief);
  if (workflowIssue || /\b(troubleshoot|debug|diagnose)\w*\b/i.test(brief)) return "Workflow diagnosis";
  if (/\b(review|critique|evaluate|inspect|check)\b.{0,60}\b(images?|renders?|outputs?|results?|frames?|footage|shots?|videos?|continuity)\b/i.test(brief)) return "Visual review";
  if (/\b(creative|art|visual) direction\b|\b(develop|create|plan|design|build|direct)\b.{0,60}\bcampaign\b/i.test(brief)) return "Creative direction";
  if (/\bcontinuity\b.{0,40}\b(across|between)\b|\b(storyboard|sequence|shots?|scenes?)\b.{0,60}\bcontinuity\b/i.test(brief)) return "Scene continuity";
  if (/\b(build|design|plan|create|make|rebuild|set up|develop)\b/i.test(brief)) {
    const stages = brief.toLowerCase().match(/\b(storyboard|director|image model|video model|mood board|character sheet|video editor)\b/g);
    if (/\b(workflow|pipeline|multi[ -]?(node|step|stage|scene)|end[ -]to[ -]end)\b/i.test(brief)
      || new Set(stages).size > 1) return "Workflow planning";
  }
  if (/\b(compare|combine|integrate|synthesize|reconcile|match|blend|analy[sz]e)\b/i.test(brief)
    && (referenceCount > 1 || /\b(images|assets|references|characters|boards|clips|shots|frames|versions)\b/i.test(brief))) return "Multi-asset reasoning";
  return "";
}

export function myNewtReasoningProfile(settings = {}, {
  brief = "", provider, planning = true, referenceCount = 0, visualReview = false, failedStep = false, escalated = false, budgetLimited = false
} = {}) {
  const effort = myNewtIntelligence(settings.intelligence);
  const mode = myNewtReasoningModes.some((item) => item.value === settings.reasoningMode) ? settings.reasoningMode : "auto";
  const luna = reason => ({ model: "gpt-5.6-luna", effort: "medium", maxOutputTokens: 4000, reason });
  if (mode === "economy") return luna("Economy selected");

  const reason = mode === "best" ? "Best selected" : escalated ? "Advanced reasoning requested"
    : failedStep ? "Failed step diagnosis" : visualReview ? "Visual review" : planning && planningReason(brief, referenceCount);
  const limits = { effort: effort.value, maxOutputTokens: effort.maxOutputTokens };
  if (reason && (!budgetLimited || mode === "best" || escalated)) return { model: myNewtBestModel(provider), ...limits, reason };

  const creative = /\b(director|storyboard|story|script|creative|cinematic|performance|continuity|analy[sz]e|logic|reason|important|critical|campaign|ideat|design|compose|composition|write|rewrite|revise|improve|concept)\w*/i.test(brief);
  const routine = /\b(connect|attach|rename|organize|arrange|move|set|change|switch|select|list|show|find|count|insert|preset)\b/i.test(brief);
  if (!reason && routine && !creative) return luna("Routine project operation");
  return { model: "gpt-6.2-sol", ...limits, reason: reason ? "Sol within remaining budget" : "Balanced creative reasoning" };
}

export function myNewtTokenCost(model, usage, rates = currentOpenAiRates(myNewtModelRates)) {
  let rate = rates[String(model || "").replace(/^openai\//, "")];
  if (!rate || !usage || !Number.isFinite(Number(usage.input_tokens ?? usage.prompt_tokens)) || !Number.isFinite(Number(usage.output_tokens ?? usage.completion_tokens))) return null;
  const input = Math.max(0, Number(usage.input_tokens ?? usage.prompt_tokens));
  if (input > 272000 && rate.long) rate = rate.long;
  const output = Math.max(0, Number(usage.output_tokens ?? usage.completion_tokens));
  const details = usage.input_tokens_details || usage.prompt_tokens_details || {};
  const cached = Math.min(input, Math.max(0, Number(details.cached_tokens) || 0));
  const writes = Math.min(input - cached, Math.max(0, Number(details.cache_write_tokens ?? usage.cache_write_tokens) || 0));
  return ((input - cached - writes) * rate.input + cached * rate.cached + writes * rate.writes + output * rate.output) / 1e6;
}

export function myNewtReasoningAllowance(profile, inputBytes, inspection = false, rates = currentOpenAiRates(myNewtModelRates)) {
  const base = rates[profile.model];
  const rate = inputBytes > 272000 && base?.long ? base.long : base;
  if (!rate) return null;
  // Bytes conservatively bound text tokens. Media inspection has a separate allowance.
  return inputBytes * Math.max(rate.input, rate.writes) / 1e6 + profile.maxOutputTokens * rate.output / 1e6 + (inspection ? 0.5 : 0);
}
