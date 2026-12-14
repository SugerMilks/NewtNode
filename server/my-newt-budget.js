import { myNewtBudgetLabels, myNewtTaskBudgets } from "../src/myNewt/contract.js";

// Use the actual nested request, not the parent node (e.g. Storyboard plans vs. frames).
function requestCategory(label) {
  if (label === "generate-image") return "image";
  if (label === "generate-video") return "video";
  if (label === "generate-audio") return "audio";
  return "llm";
}

export function reservedTotal(job) {
  return Object.values(job.reservations || {}).reduce((sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0), 0);
}

// The local journals are the single source of truth, including stopped tasks and
// old Newt nodes. Manual canvas runs have no entry in these journals.
export function myNewtProjectUsage(jobs, projectId) {
  const usage = { spent: 0, reserved: 0, unpricedCount: 0 };
  for (const job of jobs) {
    if (job.projectId !== projectId) continue;
    usage.spent += job.spent || 0;
    usage.reserved += reservedTotal(job);
    usage.unpricedCount += Object.values(job.reservations || {}).filter(item => item.unpriced).length;
  }
  return usage;
}

export function myNewtBudgetUsage(job, jobs = [job]) {
  const usage = { overall: { ...myNewtProjectUsage(jobs, job.projectId), limit: job.settings.budget } };
  for (const [category, limit] of Object.entries(myNewtTaskBudgets(job.settings.taskBudgets))) {
    usage[category] = { limit, spent: job.spentByCategory?.[category] || 0, reserved: 0, unpricedCount: 0 };
  }
  for (const item of Object.values(job.reservations || {})) {
    const entry = usage[item.category || requestCategory(item.label)];
    if (Number.isFinite(item.amount)) entry.reserved += item.amount;
    if (item.unpriced) entry.unpricedCount++;
  }
  for (const entry of Object.values(usage)) entry.remaining = Math.max(0, entry.limit - entry.spent - entry.reserved);
  return usage;
}

export function myNewtBudgetBlock(job, jobs, category, amount, label) {
  if (amount === 0) return "";
  const usage = myNewtBudgetUsage(job, jobs);
  for (const key of ["overall", category]) {
    const { remaining, limit, spent, reserved } = usage[key];
    if (remaining > 0 && (amount == null || amount <= remaining + 1e-9)) continue;
    const scope = key === "overall" ? "Overall project" : `${myNewtBudgetLabels[key]} task`;
    const request = amount == null ? "Known task costs have reached the limit. The unpriced request" : `The next ${label} needs an allowance of $${amount.toFixed(2)}; it`;
    return `${scope} budget: $${remaining.toFixed(2)} remaining of $${limit.toFixed(2)} ($${spent.toFixed(2)} spent, $${reserved.toFixed(2)} reserved). ${request} has not been submitted or charged. Adjust Newt's settings or stop here.`;
  }
  return "";
}

export function reserveMyNewtCost(job, id, amount, label, { allowUnpriced = false, jobs } = {}) {
  const unpriced = amount == null && allowUnpriced;
  if (!unpriced && (!Number.isFinite(amount) || amount < 0)) throw new Error("No reliable price estimate is available for this operation.");
  const category = requestCategory(label);
  const blocked = myNewtBudgetBlock(job, jobs, category, amount, label);
  if (blocked) throw new Error(blocked);
  job.reservations ||= {};
  job.reservations[id] = { amount: unpriced ? null : amount, label, category, state: "pending", ...(unpriced ? { unpriced: true } : {}) };
}

export function settleMyNewtCost(job, id, amount, { completed = false } = {}) {
  if (!job.reservations?.[id]) return;
  if (amount != null && Number.isFinite(Number(amount)) && Number(amount) >= 0) {
    const item = job.reservations[id];
    const category = item.category || requestCategory(item.label);
    job.spentByCategory ||= {};
    job.spentByCategory[category] = (job.spentByCategory[category] || 0) + Number(amount);
    job.spent += Number(amount);
    delete job.reservations[id];
  } else job.reservations[id].state = completed && job.reservations[id].unpriced ? "unpriced" : "uncertain";
}
