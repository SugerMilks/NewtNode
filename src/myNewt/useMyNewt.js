import { useEffect, useRef, useState } from "react";
import { enabledEdges } from "../nodeAvailability.js";
import { isCoverageNode } from "../coveragePresets.js";
import { myNewtApi } from "../api/newtApi.js";
import { myNewtInputSignature, myNewtLocalActionSignature, myNewtSettings, myNewtSnapshot, snapshotAssetUrls, validateMyNewtPatch } from "./contract.js";
import { assertMyNewtCanvasAction, myNewtCanvasOperations, myNewtCanvasSignature } from "./canvasActions.js";
import { withMyNewtRequestScope } from "./requestScope.js";
import { notifyGenerationTaskComplete } from "../generationChime.js";
import { createMyNewtCompletionTracker, MY_NEWT_BURST_MS, myNewtTaskKey } from "./completion.js";
import { myNewtCheckpoint, restoreMyNewtCheckpoint } from "./recovery.js";
import { myNewtLocalAction, validateLocalUpdate } from "./localActions.js";
import { assertMyNewtProtection, myNewtProtectedNodes } from "./workProtection.js";
import { myNewtCompletedRunRecord, myNewtReusableRun } from "./runReuse.js";
import { useMyNewtRemote } from "./useMyNewtRemote.js";
import { myNewtRequiresRunApproval } from "./review.js";
import { refreshGenerationEstimate } from "../api/pricingEstimate.js";

// Newt plans against live inputs, but checkpoints and graph edits retain all wires.
function planningGraph(graph) {
  if (!graph.nodes.some(node => node.data?.nodeDisabled || node.data?.skillDirectorDisabledInputs?.length)) return graph;
  const nodes = graph.nodes.filter(node => !node.data?.nodeDisabled);
  const ids = new Set(nodes.map(node => node.id));
  return { ...graph, nodes, edges: enabledEdges(graph.nodes, graph.edges),
    selectedNodeIds: graph.selectedNodeIds?.filter(id => ids.has(id)),
    groups: graph.groups?.map(group => ({ ...group, nodeIds: group.nodeIds.filter(id => ids.has(id)) })) };
}

export function useMyNewt(adapter) {
  const live = useRef(adapter); live.current = adapter;
  const [job, setJob] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState([]);
  const [projectUsage, setProjectUsage] = useState(null);
  const controlling = useRef(false);
  const controlError = useRef("");
  const [completionBurst, setCompletionBurst] = useState("");
  const completionTracker = useRef(createMyNewtCompletionTracker());
  const clientId = useRef(crypto.randomUUID());
  const executing = useRef(null);
  const agent = adapter.nodes.find((node) => node.type === "myNewt");
  const jobId = agent?.data.jobId || "";
  const identity = { projectId: adapter.projectId, nodeId: agent?.id };
  const taskKey = myNewtTaskKey({ ...identity, id: jobId });
  useEffect(() => {
    const currentTask = { ...identity, id: jobId };
    if (myNewtTaskKey(job) === taskKey) currentTask.status = job?.status;
    if (completionTracker.current(currentTask)) {
      notifyGenerationTaskComplete();
      setCompletionBurst(taskKey);
    }
  }, [job, taskKey]);
  useEffect(() => {
    if (!completionBurst) return;
    const timer = setTimeout(() => setCompletionBurst(""), MY_NEWT_BURST_MS);
    return () => clearTimeout(timer);
  }, [completionBurst]);
  const snapshot = () => myNewtSnapshot({ ...planningGraph(live.current.getGraph()), projectId: live.current.projectId, projectName: live.current.projectName, catalog: live.current.catalog, presets: live.current.presets });
  const settings = myNewtSettings(agent?.data);
  const settingsKey = JSON.stringify(settings);
  const localPreview = myNewtLocalAction(agent?.data.brief, { ...planningGraph(adapter.getGraph()), catalog: adapter.catalog, presets: adapter.presets }, agent?.data);
  useEffect(() => {
    if (!jobId || !agent) return;
    const timer = setTimeout(() => {
      myNewtApi.control(jobId, { ...identity, action: "settings", settings: JSON.parse(settingsKey) }).then(accept).catch((err) => setError(err.message));
    }, 400);
    return () => clearTimeout(timer);
  }, [jobId, agent?.id, adapter.projectId, settingsKey]);

  function accept(next, starting = false) {
    const current = live.current.nodes.find((node) => node.type === "myNewt");
    if (current?.id !== next.nodeId || live.current.projectId !== next.projectId) return;
    if (!starting && current.data.jobId !== next.id) return;
    setJob((old) => JSON.stringify(old) === JSON.stringify(next) ? old : next);
    const summary = { status: next.status, message: next.message, spent: next.spent, reserved: next.reserved, steps: next.steps };
    if (JSON.stringify(current.data.myNewtSummary) !== JSON.stringify(summary)) live.current.update(current.id, { myNewtSummary: summary });
  }

  useEffect(() => {
    let cancelled = false;
    setProjectUsage(null);
    if (!agent) { setHistory([]); return; }
    myNewtApi.history({ ...identity, includeProjectUsage: true }).then(result => {
      if (cancelled) return;
      setHistory(result.tasks || result);
      setProjectUsage(result.projectUsage || null);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [adapter.projectId, agent?.id, jobId, job?.status]);

  useEffect(() => {
    setJob(null); setError("");
    if (!jobId || !agent) return;
    let cancelled = false, syncing = false, timer, lastSnapshot = "";
    const owner = { projectId: adapter.projectId, nodeId: agent.id };
    const tick = async () => {
      if (syncing || cancelled) return;
      syncing = true;
      try {
        const graph = snapshot(), serialized = JSON.stringify(graph);
        let next = await myNewtApi.sync(jobId, { ...owner, ...(serialized !== lastSnapshot ? { snapshot: graph } : {}), clientId: clientId.current,
          actionId: executing.current?.actionId || "" });
        lastSnapshot = serialized;
        if (cancelled) return;
        accept(next);
        if (next.pending?.operation === "run" && !next.pending.preview && !next.pending.claimed) {
          const target = live.current.getGraph().nodes.find((node) => node.id === next.pending.payload.nodeId);
          if (!target) throw new Error("The planned node no longer exists.");
          const preview = live.current.describeRun(target, next.pending.payload.stage);
          if (["imageModel", "videoModel"].includes(target.type)) {
            const quote = await refreshGenerationEstimate({ ...preview, kind: target.type === "videoModel" ? "video" : "image" });
            preview.estimatedCost = quote.amountUsd;
          }
          if (cancelled) return;
          next = await myNewtApi.prepare(jobId, { ...owner, actionId: next.pending.id, preview });
          if (cancelled) return;
        }
        accept(next); setError("");
        if (["complete", "stopped"].includes(next.status)) { clearInterval(timer); return; }
        if (next.status === "running" && next.pending && !next.pending.claimed && !executing.current) {
          const action = await myNewtApi.claim(jobId, { ...owner, clientId: clientId.current, actionId: next.pending.id });
          if (!action) return;
          if (cancelled) return;
          executing.current = { jobId, actionId: action.id };
          // Do not block heartbeat polling while an existing node waits on its provider.
          execute(action, next, owner, jobId).finally(() => { executing.current = null; });
        }
      } catch (err) { if (!cancelled) setError(err.message); }
      finally { syncing = false; }
    };
    timer = setInterval(tick, 2000); tick();
    return () => {
      cancelled = true; clearInterval(timer);
      myNewtApi.control(jobId, { ...owner, action: "pause" }).catch(() => {});
    };
  }, [jobId, agent?.id, adapter.projectId]);

  async function execute(action, task, owner, id) {
    let result;
    try {
      if (live.current.projectId !== owner.projectId) throw new Error("Project changed before the action started.");
      const a = live.current;
      const permissions = myNewtSettings(a.nodes.find((item) => item.id === owner.nodeId)?.data);
      const graph = a.getGraph();
      const p = action.payload || {};
      assertMyNewtProtection(graph, action, { local: task.execution === "local" });
      let editIds = [];
      if (["protect", "release-protection", "arrange"].includes(action.operation)) editIds = p.nodeIds || [];
      if (["update", "assign"].includes(action.operation)) editIds = [p.nodeId];
      if (action.operation === "connect") editIds = [p.to?.nodeId];
      if (graph.groups?.some(group => group.locked && group.nodeIds.some(id => editIds.includes(id)))) {
        throw new Error("Unlock the group before asking Newt to edit its nodes.");
      }
      if (myNewtCanvasOperations.includes(action.operation)) {
        assertMyNewtCanvasAction(graph, action, task);
        if (myNewtCanvasSignature(action.expected, action) !== myNewtCanvasSignature(snapshot(), action)) throw new Error("Canvas work changed after planning. Read the current project before organizing it.");
      }
      if ((task.execution === "local" || action.operation === "protect") && myNewtLocalActionSignature(action.expected, action) !== myNewtLocalActionSignature(snapshot(), action)) throw new Error("The project or referenced nodes changed after planning. Start a fresh command using the current project.");
      const node = graph.nodes.find((item) => item.id === p.nodeId);
      const guard = (target, allowLockedRun = false) => {
        if (!target) throw new Error("This node no longer exists.");
        if (!task.createdIds.includes(target.id) && !permissions.allowExisting) throw new Error("Enable edits to existing nodes before modifying or running this node.");
        if (!allowLockedRun && target.data?.locked) throw new Error("This node is locked. Ask the user to unlock it.");
        if (["running", "planning", "compiling", "uploading"].includes(target.data?.status)) throw new Error("This node is already busy.");
        const expected = action.expected.nodes.find((item) => item.id === target.id);
        const current = snapshot().nodes.find((item) => item.id === target.id);
        if (expected && JSON.stringify(expected.data) !== JSON.stringify(current?.data)) throw new Error("The user changed this node after planning. Read the current project and reconsider this action.");
      };
      if (["protect", "release-protection"].includes(action.operation)) {
        a.snapshot();
        for (const nodeId of p.nodeIds) a.update(nodeId, { myNewtProtection: action.operation === "protect" ? { approved: true, approvedAt: new Date().toISOString() } : null });
        result = { protectedIds: p.nodeIds, approved: action.operation === "protect" };
      } else if (action.operation === "workflow" && task.execution === "local") {
        result = await a.insertLocalWorkflow(p.workflowId, p);
      } else if (action.operation === "duplicate" && task.execution === "local") {
        result = await a.duplicateLocal(p.nodeIds, p.count);
      } else if (action.operation === "save-project" && task.execution === "local") {
        if (!await a.saveProject()) throw new Error("The project could not be saved. Check the File menu save status before retrying.");
        result = { saved: true };
      } else if (action.operation === "rename-project" && task.execution === "local") {
        a.renameProject(p.name); result = { renamed: true };
      } else if (action.operation === "report" && task.execution === "local") {
        result = { reported: true };
      } else if (action.operation === "arrange") {
        result = a.arrange(p.nodeIds, task.layoutBlocks || []);
      } else if (action.operation === "cleanup") {
        result = a.cleanup(p.nodeIds);
      } else if (action.operation === "create") {
        if (!a.catalog.some((entry) => entry.type === p.type) || p.type === "myNewt") throw new Error("Choose a supported node type from the catalog.");
        const created = await a.create(p.type, p);
        result = { createdId: created.id };
      } else if (action.operation === "preset") {
        result = await a.insertPreset(p.presetId, p.bindings || {}, p.presetRevision, p.presetModelPatches || []);
      } else if (action.operation === "update") {
        guard(node);
        if (task.execution === "local") validateLocalUpdate(node, p.patch, graph, permissions, task.createdIds);
        const patch = validateMyNewtPatch(node, p.patch, permissions, task.createdIds);
        a.validateOptions(node.type, patch, node.data);
        a.snapshot(); a.update(node.id, patch); result = { updatedId: node.id };
      } else if (action.operation === "connect") {
        const target = graph.nodes.find((item) => item.id === p.to?.nodeId);
        guard(target);
        if (target.type === "skillDirector" && target.data?.skillDirectorLocks?.setup) throw new Error("Director Scene Setup is locked. Ask the user to unlock it before connecting assets.");
        const error = a.connectionError(p.from, p.to, graph.nodes);
        if (error) throw new Error(error);
        a.snapshot(); a.connect(p.from, p.to); result = { connected: true };
      } else if (action.operation === "assign") {
        guard(node);
        if (!snapshotAssetUrls(snapshot()).has(p.url)) throw new Error("Choose an existing managed asset from this project.");
        a.snapshot(); a.assign(node, p.url, p.role); result = { assigned: true };
      } else if (action.operation === "run") {
        guard(node, node?.type === "skillDirector");
        if (myNewtInputSignature(action.expected, node.id) !== myNewtInputSignature(snapshot(), node.id)) throw new Error("Connected assets or inputs changed after this run was planned. Read the updated project before generating.");
        if (!isCoverageNode(node) && !["text", "imageModel", "videoModel", "character", "skillDirector", "storyboard"].includes(node.type)) throw new Error("This node needs manual operation in this version.");
        const hasImages = isCoverageNode(node) || ["imageModel", "character"].includes(node.type) || (node.type === "storyboard" && p.stage === "generate");
        if (myNewtRequiresRunApproval(permissions, p) && !action.approved) throw new Error("Approve this run before generation.");
        if (hasImages && !permissions.allowImages) throw new Error("Image generation is disabled in Newt Settings.");
        if (node.type === "videoModel" && !permissions.allowVideos) throw new Error("Video generation is disabled in Newt Settings.");
        if (node.type === "skillDirector" && p.stage !== "revise" && node.data.skillDirectorLocks?.[p.stage]) throw new Error("That Director section is locked.");
        const before = snapshot(), beforePreview = a.describeRun(node, p.stage);
        const reuse = await myNewtReusableRun(before, node.id, p.stage, beforePreview);
        if (reuse.reusable && p.force !== true) throw new Error("This completed run is unchanged. Reuse its existing outputs, or request an explicitly approved repeat.");
        a.snapshot();
        const outcome = await withMyNewtRequestScope(node.id, async (route, body, sequence) => {
          if (live.current.projectId !== owner.projectId) throw new Error("Project changed. No additional generations will be submitted.");
          assertMyNewtProtection(a.getGraph(), action);
          const reply = await myNewtApi.request(id, { ...owner, actionId: action.id, clientId: clientId.current, sequence, route, body });
          return { response: { ok: reply.status >= 200 && reply.status < 300, status: reply.status }, data: reply.data };
        }, () => a.run(node, p.stage));
        if (task.newIds?.includes(node.id) && !task.layoutBlocks?.some(block => block.includes(node.id))) await a.settlePlacement(node.id);
        await new Promise((resolve) => setTimeout(resolve, 100));
        const latest = a.getGraph().nodes.find((item) => item.id === node.id);
        const runError = latest?.data.error || outcome?.error?.message || (typeof outcome?.error === "string" ? outcome.error : "") || (outcome?.status === "error" ? "The node run did not complete." : "");
        if (!runError && live.current.projectId === owner.projectId && latest) {
          const record = await myNewtCompletedRunRecord(before, snapshot(), node.id, p.stage, beforePreview, a.describeRun(latest, p.stage));
          if (record) a.update(node.id, { myNewtRunRecords: [...(Array.isArray(latest.data.myNewtRunRecords) ? latest.data.myNewtRunRecords : []).filter((item) => item && item.stage !== record.stage), record].slice(-6) });
        }
        result = { nodeId: node.id, status: latest?.data.status, error: runError, resultUrl: latest?.data.resultUrl || "", resultText: latest?.data.resultText || "" };
      } else throw new Error("Unsupported editor action.");
      await new Promise((resolve) => setTimeout(resolve, 100));
    } catch (err) { result = { error: err.message || "Could not complete this step." }; }
    try {
      const sameProject = live.current.projectId === owner.projectId;
      const next = await myNewtApi.complete(id, { ...owner, actionId: action.id, clientId: clientId.current, result,
        snapshot: sameProject ? snapshot() : action.expected });
      if (sameProject) accept(next);
    } catch (err) { setError(`${err.message} The action will not be automatically repeated.`); }
  }

  async function control(action, note = "", remoteExpectation = null) {
    if (controlling.current || !agent || agent.data.nodeDisabled) return false;
    controlling.current = true;
    controlError.current = "";
    setBusy(true); setError("");
    try {
      if (remoteExpectation && remoteExpectation.jobId !== (live.current.nodes.find((item) => item.id === agent.id)?.data.jobId || "")) throw new Error("The selected task changed after the remote command was sent.");
      if (action === "start" || action === "continue") {
        const brief = String(action === "continue" ? note : note || agent.data.brief || "").trim();
        if (!brief) throw new Error("Enter a task brief first.");
        const graph = snapshot();
        const route = myNewtLocalAction(brief, graph, agent.data, action === "continue" ? job?.createdIds : []);
        if (route.route === "blocked") throw new Error(route.error);
        const next = await (remoteExpectation ? myNewtApi.startRemote : myNewtApi.start)({ ...identity, brief, executionRoute: route.route, parentId: action === "continue" ? jobId : undefined, settings: agent.data, snapshot: graph, checkpoint: myNewtCheckpoint(live.current.getGraph(), `Before: ${brief.slice(0, 100)}`) });
        if (live.current.projectId !== identity.projectId || !live.current.nodes.some((node) => node.id === identity.nodeId)) {
          await myNewtApi.control(next.id, { ...identity, action: "pause" }); return false;
        }
        live.current.update(agent.id, { jobId: next.id, brief, myNewtNote: "" }); accept(next, true);
      } else if (action === "restore") {
        if (!await adapter.ask({ kind: "restore", title: "Restore task checkpoint?", action: "Restore",
          message: "The canvas will return to the start of this task, replacing later edits. Generated files and provider charges will remain unchanged." })) return false;
        if (live.current.projectId !== identity.projectId) return false;
        const result = await myNewtApi.recover(jobId, identity);
        if (live.current.projectId !== identity.projectId) return false;
        live.current.restore(restoreMyNewtCheckpoint(result.checkpoint, live.current.getGraph()));
        accept(result.job);
      } else {
        accept(await (remoteExpectation ? myNewtApi.controlRemote : myNewtApi.control)(jobId, { ...identity, action, note, settings: myNewtSettings(agent.data), ...(remoteExpectation ? { expectedVersion: remoteExpectation.version } : {}) }));
      }
      return live.current.projectId === identity.projectId && live.current.nodes.some((node) => node.id === identity.nodeId);
    } catch (err) { controlError.current = err.message; setError(err.message); return false; } finally { controlling.current = false; setBusy(false); }
  }
  function selectTask(id) {
    if (busy || executing.current || (job && !["complete", "stopped"].includes(job.status))) return;
    if (!id) { live.current.update(agent.id, { jobId: "", brief: "", myNewtNote: "", myNewtSummary: null }); return; }
    const item = history.find((item) => item.id === id);
    if (item) live.current.update(agent.id, { jobId: id, brief: item.brief, myNewtSummary: { status: item.status, spent: item.spent } });
  }
  const celebrating = !!completionBurst && completionBurst === taskKey && job?.status === "complete";
  const protectedNodes = myNewtProtectedNodes(adapter.getGraph());
  const releaseProtection = (id) => {
    if (live.current.getGraph().groups?.some(group => group.locked && group.nodeIds.includes(id))) {
      setError("Unlock the group before releasing approved work.");
      return;
    }
    if (busy || executing.current || (job && !["paused", "waiting", "complete", "stopped"].includes(job.status))) { setError("Pause Newt before releasing approved work."); return; }
    live.current.snapshot();
    live.current.update(id, { myNewtProtection: null });
  };
  const remote = useMyNewtRemote({ ...identity, projectName: adapter.projectName, jobId, budget: settings.budget, taskBudgets: settings.taskBudgets, busy, control, getControlError: () => controlError.current });
  return { job, error, busy, control, history, projectUsage, selectTask, localPreview, protectedNodes, releaseProtection, remote, focusNode: (id) => live.current.focusNode(id), celebrating, projectId: adapter.projectId, projectName: adapter.projectName };
}
