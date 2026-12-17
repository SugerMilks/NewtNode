import { useContext, useEffect } from "react";
import { DirectorConfirmationContext } from "./DirectorConfirmation.jsx";
import { Box, ChevronDown, ChevronRight, History, Lock, MessageSquareText, Plus, Unlock, WandSparkles, X } from "lucide-react";
import { allowFileDrop, firstAcceptedFile, fullResolutionImageProps, mediaAccept, outputItemFromDataTransfer, previewImageUrl } from "../mediaAssets.js";
import { updateFilmDirectorRevisionVersionSnapshot } from "../filmDirectorRevision.js";
import { applyFilmDirectorAudioPolicyToPrompt, filmDirectorAudioModeOptions, normalizeFilmDirectorAudioMode } from "../filmDirectorAudio.js";
import { filmDirectorAspectRatioOptions, normalizeFilmDirectorAspectRatio } from "../filmDirectorAspectRatios.js";
import { filmDirectorDurationOptions } from "../filmDirectorDurations.js";
import { directorReview } from "../filmDirectorDirection.js";
import { filmDirectorPromptWarning } from "../filmDirectorLimits.js";
import { isHappyWanModel, happyWanResolutionOptions, happyWanAspectRatioOptions } from "../happyWan.js";
import { filmDirectorApproachOptions, filmDirectorMusicVideoError, filmDirectorSupportsMusic, filmDirectorUsesMusic, normalizeFilmDirectorApproach } from "../filmDirectorApproaches.js";
import { filmDirectorResolutionOptions, normalizeFilmDirectorResolution } from "../filmDirectorResolutions.js";
import {
  filmDirectorVideoModelOptions,
  normalizeFilmDirectorVideoModel
} from "../filmDirectorVideoModels.js";
import { directorBoardsReady, directorStageNames, directorUnusedInputs, filmDirectorApproachPatch, filmDirectorDirectionDefaults, filmDirectorDraftPatch, filmDirectorPlan } from "../filmDirectorPlan.js";
import { updateFilmDirectorStageLock } from "../filmDirectorStageLocks.js";
import {
  addFilmDirectorScene,
  filmDirectorPreviousEnding,
  filmDirectorReferenceVideoMode,
  filmDirectorSceneLimit,
  filmDirectorSceneTabs,
  normalizeFilmDirectorReferenceVideoBlueprint,
  normalizeFilmDirectorReferenceVideoOptions,
  removeFilmDirectorScene,
  selectFilmDirectorReferenceVideoMode,
  switchFilmDirectorScene
} from "../filmDirectorScenes.js";
import { MediaPreview, UploadIcon } from "./MediaViews.jsx";
import { DirectorTaskStatus } from "./DirectorTaskStatus.jsx";
import { DirectorContinueScene, DirectorFreedom, DirectorVideoOptions, DirectorVisualStyle } from "./DirectorSetupControls.jsx";
import { NodeRow, OutputPortRow, PortHandle } from "./NodePorts.jsx";
import { supportsSeedanceDraft, seedanceDraftHint } from "../seedanceDraft.js";
import { seedance25Krea4kHint } from "../seedance25.js";

export function PlainTextNodeBody({ node, outputPort, onUpdate, onConnectStart, onDisconnectInput, connectedPortKeys }) {
  return (
    <div className="node-body text-node-body plain-text-node-body">
      <OutputPortRow node={node} port={outputPort} label="" onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} />
      <div className="text-single-panel">
        <label className="text-field-group">
          <textarea aria-label="Text prompt" value={node.data.text || ""} onChange={(event) => onUpdate(node.id, { text: event.target.value })} />
        </label>
      </div>
    </div>
  );
}

const skillDirectorShotCounts = Array.from({ length: 25 }, (_value, index) => String(index + 1));

function formatSkillDirectorShotListDisplay(text = "") {
  return String(text || "")
    .replace(/\[/g, "")
    .replace(/\]/g, "")
    .replace(/\s+(?=\bCUT\s+\d{1,2}\b)/gi, "\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function formatSkillDirectorFinalPromptDisplay(text = "") {
  return String(text || "")
    .replace(/(Shot List:\s*)([\s\S]*)$/i, (_match, label, body) => `${label.trim()}\n${formatSkillDirectorShotListDisplay(body)}`)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function connectedInputCount(incoming = {}, ports = []) {
  return ports.reduce((total, port) => total + (incoming[port]?.length || 0), 0);
}

function connectedInputSummary(incoming, port, fallback, unused) {
  const items = port === "musicIn" ? incoming[port]?.slice(-1) : incoming[port];
  if (!items?.length) {
    const muted = incoming.mutedInputs?.filter(({ edge }) => edge.to.port === port);
    if (!muted?.length) return fallback;
    return muted.every(({ source }) => source.data.nodeDisabled) ? "Disabled on canvas" : "Off in this scene";
  }
  if (items.length > 1) {
    const used = items.filter(item => !unused.has(item)).length;
    return used < items.length ? `${used} of ${items.length} used` : `${items.length} connected`;
  }
  const source = items[0]?.source;
  const label = source?.data?.title || source?.data?.fileName || source?.data?.resultUrl?.split("/").pop() || "Connected";
  return String(label).replace(/\.[a-z0-9]+$/i, "").slice(0, 42);
}

function skillDirectorDefaultLocks(locks) {
  return {
    setup: false,
    style: false,
    motion: false,
    scene: false,
    shotList: false,
    ...(locks && typeof locks === "object" ? locks : {})
  };
}

function skillDirectorDefaultCollapsed(collapsed) {
  return {
    setup: false,
    style: false,
    motion: false,
    scene: false,
    shotList: false,
    ...(collapsed && typeof collapsed === "object" ? collapsed : {})
  };
}

function SkillDirectorLockButton({ locked, disabled, onClick, label, title }) {
  return (
    <button type="button" className={`skill-director-lock ${locked ? "locked" : ""}`} disabled={disabled} onClick={onClick} aria-label={label} title={title}>
      {locked ? <Lock size={13} /> : <Unlock size={13} />}
    </button>
  );
}

function SkillDirectorCollapseButton({ collapsed, onClick, label }) {
  return (
    <button type="button" className="skill-director-collapse" onClick={onClick} aria-label={label}>
      {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
    </button>
  );
}

export function SkillDirectorNodeBody({
  node,
  onUndoSnapshot,
  config,
  outputPort,
  incoming,
  onUpdate,
  onRun,
  running,
  generationProvider = "fal",
  sourceLabel,
  onConnectStart,
  onDisconnectInput,
  connectedPortKeys
}) {
  const inputPorts = ["characterIn", "locationIn", "imageIn", "styleIn", "referenceVideoIn", "musicIn"]
    .map((id) => config.input.find((port) => port.id === id))
    .filter(Boolean);
  const characterInputPort = inputPorts.find((port) => port.id === "characterIn");
  const locationInputPort = inputPorts.find((port) => port.id === "locationIn");
  const elementInputPort = inputPorts.find((port) => port.id === "imageIn");
  const styleInputPort = inputPorts.find((port) => port.id === "styleIn");
  const referenceVideoInputPort = inputPorts.find((port) => port.id === "referenceVideoIn");
  const musicInputPort = inputPorts.find((port) => port.id === "musicIn");
  const connectedCount = connectedInputCount(incoming, inputPorts.filter((port) => port.id !== "musicIn" || filmDirectorSupportsMusic(node.data.skillApproach)).map((port) => port.id));
  const sceneTabs = filmDirectorSceneTabs(node.data);
  const activeSceneId = node.data.skillDirectorActiveSceneId || sceneTabs.find((scene) => scene.active)?.id || sceneTabs[0]?.id || "scene-1";
  const locks = skillDirectorDefaultLocks(node.data.skillDirectorLocks);
  const collapsed = skillDirectorDefaultCollapsed(node.data.skillDirectorCollapsed);
  const setupInputPort = (port) => running
    ? { ...port, disabled: true, disabledReason: "Wait for the Director task to finish" }
    : locks.setup
    ? { ...port, disabled: true, disabledReason: "Unlock Scene Setup before changing this input" }
    : port;
  const plan = filmDirectorPlan(node.data, incoming, sourceLabel);
  const defaults = filmDirectorDirectionDefaults(node.data, incoming);
  const referenceItems = plan.references;
  const unusedInputs = directorUnusedInputs(node.data, incoming, sourceLabel, referenceItems);
  const inputSummary = (port, fallback) => connectedInputSummary(incoming, port, fallback, unusedInputs);
  const styleConnected = Boolean(incoming.styleIn?.length);
  const visualStyle = node.data.skillDirectorVisualStyle === true;
  const continuing = node.data.skillDirectorContinue === true;
  const previousEnding = filmDirectorPreviousEnding(node.data);
  const finalPromptOpen = node.data.skillPreviewOpen !== false;
  const shotValue = node.data.skillShotCount || node.data.shotCount || "3";
  const autoPlannedShotCount = Number.parseInt(node.data.lastRunActualShotCount || node.data.lastRunShotCount || "", 10);
  const durationValue = node.data.skillDurationSeconds || node.data.durationSeconds || "15";
  const videoModelValue = normalizeFilmDirectorVideoModel(node.data.skillVideoModel);
  const draftMode = node.data.skillSeedanceDraft === true && (!videoModelValue || videoModelValue === "Seedance 2.5");
  const resolutionValue = normalizeFilmDirectorResolution(node.data.skillResolution);
  const aspectRatioValue = normalizeFilmDirectorAspectRatio(node.data.skillAspectRatio);
  const audioModeValue = normalizeFilmDirectorAudioMode(node.data.skillDirectorAudioMode);
  const approachValue = normalizeFilmDirectorApproach(node.data.skillApproach);
  const musicVideo = approachValue === "music-video";
  const musicAvailable = filmDirectorSupportsMusic(approachValue);
  const musicInputs = (incoming.musicIn || []).slice(-1).map(({ source }) => ({ url: source?.data?.resultUrl }));
  const usesMusic = filmDirectorUsesMusic(approachValue, musicInputs);
  const musicPort = !musicAvailable
    ? { ...musicInputPort, disabled: true, disabledReason: "Music is available for Music Video and Montage only" }
    : running ? { ...musicInputPort, disabled: true, disabledReason: "Wait for the Director task to finish" } : setupInputPort(musicInputPort);
  const musicError = filmDirectorMusicVideoError({ approach: approachValue, audioInputs: musicInputs, videoModel: videoModelValue });
  const referenceVideoOptions = normalizeFilmDirectorReferenceVideoOptions(node.data.skillDirectorReferenceVideoOptions);
  const referenceVideoMode = incoming.mutedInputs?.some(({ edge }) => edge.to.port === "referenceVideoIn") && !incoming.referenceVideoIn?.length
    ? "" : filmDirectorReferenceVideoMode(referenceVideoOptions);
  const referenceVideoBlueprint = normalizeFilmDirectorReferenceVideoBlueprint(node.data.skillDirectorReferenceVideoBlueprint);
  const hasReferenceVideo = Boolean(incoming.referenceVideoIn?.length);
  const hasVideoClip = (incoming.referenceVideoIn || []).some(entry => entry.url ?? entry.source?.data?.resultUrl);
  const sceneName = node.data.sceneName || "";
  const sceneOverview = node.data.sceneOverview ?? node.data.text ?? "";
  const styleDirection = node.data.styleDirection || "";
  const motionDirection = node.data.motionDirection?.trim() ? node.data.motionDirection : node.data.motionBrief || "";
  const shotList = formatSkillDirectorShotListDisplay(node.data.shotList || "");
  const built = Boolean(node.data.skillDirectorBuilt && node.data.resultText?.trim() && !node.data.skillDirectorOutputStale && !plan.inputsChanged);
  const lengthWarning = built && filmDirectorPromptWarning(videoModelValue, node.data.resultText);
  const review = directorReview({ shotList: built || !plan.steps.includes("shotList") ? shotList : "", sceneOverview,
    motionDirection, styleDirection, shotCount: shotValue,
    durationSeconds: durationValue, referenceMode: referenceVideoMode, connectedMusic: usesMusic,
    tags: referenceItems.map(item => item.tag), approach: approachValue });
  const revisionOpen = Boolean(node.data.skillDirectorRevisionOpen);
  const revisionNotes = node.data.skillDirectorRevisionNotes || "";
  const revisionHistory = Array.isArray(node.data.skillDirectorRevisionHistory) ? node.data.skillDirectorRevisionHistory : [];
  const revisionVersions = revisionHistory.filter((entry) => entry?.snapshot && entry?.id);
  const selectedRevisionId = node.data.skillDirectorRevisionSelectedId || revisionVersions.at(-1)?.id || "";
  const directorOutputPort = config.output.find((port) => port.id === "directorOut") || outputPort;
  const setupReady = Boolean(sceneName.trim()) || connectedCount > 0;
  const styleReady = Boolean(styleDirection.trim());
  const sceneReady = Boolean(sceneOverview.trim());
  const shotListReady = Boolean(shotList.trim());
  const canBuild = sceneReady && !musicError && (!referenceVideoMode || hasVideoClip) &&
    !plan.conflicts.length && !plan.reviewEdits.length;
  const taskAction = node.data.skillDirectorAction || "";
  const canRetryTask = Boolean({
    style: !locks.style || plan.refreshBoardStyle,
    motion: !locks.motion,
    shotList: sceneReady && !locks.shotList,
    build: canBuild,
    revise: built && revisionNotes.trim()
  }[taskAction]);
  const pending = plan.steps.map(step => directorStageNames[step]);
  const invalidate = { skillDirectorBuilt: false, skillDirectorOutputStale: true };

  // Keep the last output and its edges, but never send a stale plan to the video model.
  useEffect(() => {
    if (!running && plan.inputsChanged && node.data.skillDirectorBuilt) onUpdate(node.id, invalidate);
  }, [activeSceneId, running, plan.inputsChanged, node.data.skillDirectorBuilt]);

  const selectScene = (sceneId) => {
    if (running || sceneId === activeSceneId) return;
    onUpdate(node.id, switchFilmDirectorScene(node.data, sceneId));
  };
  const addScene = () => {
    if (running || sceneTabs.length >= filmDirectorSceneLimit) return;
    onUpdate(node.id, addFilmDirectorScene(node.data));
  };
  const removeScene = (event, sceneId) => {
    event.preventDefault();
    event.stopPropagation();
    if (running || sceneTabs.length <= 1) return;
    onUpdate(node.id, removeFilmDirectorScene(node.data, sceneId));
  };

  const updateUnlocked = (patch, affectedStages = []) => {
    onUpdate(node.id, filmDirectorDraftPatch(node.data, patch, affectedStages));
  };
  const resolveEdit = (stage, refresh) => {
    onUpdate(node.id, { ...invalidate, skillDirectorStaleStages: {
      ...node.data.skillDirectorStaleStages, [stage]: refresh, [stage + "Edited"]: !refresh
    } });
  };
  const isStageCollapsed = (key) => Boolean(locks[key] && collapsed[key]);
  const toggleStageCollapsed = (key) => {
    onUpdate(node.id, {
      skillDirectorCollapsed: {
        ...collapsed,
        [key]: !collapsed[key]
      }
    });
  };
  const runAction = (action, dataOverrides = {}) => {
    if (running) return;
    onRun({
      ...node,
      data: { ...node.data, motionDirection, motionBrief: motionDirection, ...dataOverrides, skillDirectorAction: action }
    }, action === "revise" ? undefined : "director-plan");
  };
  const updateAudioMode = (value) => {
    const nextAudioMode = normalizeFilmDirectorAudioMode(value);
    onUpdate(node.id, {
      skillDirectorAudioMode: nextAudioMode,
      ...(built ? { resultText: applyFilmDirectorAudioPolicyToPrompt(node.data.resultText, nextAudioMode, approachValue, usesMusic) } : {})
    });
  };
  const updateReferenceVideoMode = (mode, enabled) => {
    updateUnlocked({
      skillDirectorReferenceVideoOptions: selectFilmDirectorReferenceVideoMode(referenceVideoOptions, mode, enabled),
      skillDirectorReferenceVideoAnalysis: "",
      skillDirectorReferenceVideoAnalysisSource: "",
      skillDirectorReferenceVideoBlueprint: normalizeFilmDirectorReferenceVideoBlueprint()
    }, ["style", "motion", "shotList"]);
  };
  useEffect(() => {
    if (hasReferenceVideo || !referenceVideoMode || locks.setup) return;
    updateUnlocked({
      skillDirectorReferenceVideoOptions: selectFilmDirectorReferenceVideoMode(),
      skillDirectorReferenceVideoAnalysis: "",
      skillDirectorReferenceVideoAnalysisSource: "",
      skillDirectorReferenceVideoBlueprint: normalizeFilmDirectorReferenceVideoBlueprint()
    }, ["style", "motion", "shotList"]);
  }, [hasReferenceVideo, referenceVideoMode, locks.setup]);
  const askDirector = useContext(DirectorConfirmationContext);
  const changeApproach = async value => {
    let patch = filmDirectorApproachPatch(node.data, value, incoming);
    if (patch === null) {
      const refresh = await askDirector(node.id);
      if (refresh === null) return;
      patch = filmDirectorApproachPatch(node.data, value, incoming, refresh);
    }
    if (!patch.skillApproach) return;
    onUpdate(node.id, patch);
    if (!patch.skillDirectorStaleStages.refreshBoardStyle || !directorBoardsReady(incoming)) return;
    if (filmDirectorMusicVideoError({ approach: patch.skillApproach, audioInputs: musicInputs, videoModel: videoModelValue })) return;
    const next = filmDirectorPlan({ ...node.data, ...patch }, incoming, sourceLabel);
    if (!next.conflicts.length && next.steps.includes("style")) runAction("style", patch);
  };
  const generateStyleOnLock = !locks.setup && !running && !musicError && !plan.conflicts.length &&
    plan.steps.includes("style") && directorBoardsReady(incoming);
  const toggleLock = stage => {
    const locked = !locks[stage];
    const fillStyle = locked && stage === "style" && !styleReady && Boolean(defaults.style);
    const fillCamera = locked && stage === "motion" && !motionDirection.trim();
    const fill = fillStyle || fillCamera;
    const draft = fill ? filmDirectorDraftPatch(node.data, fillStyle
      ? { styleDirection: defaults.style }
      : { motionDirection: defaults.motion, motionBrief: defaults.motion }, [], "default") : {};
    const patch = {
      ...draft,
      ...(!locked && plan.held.includes(stage) ? invalidate : {}),
      skillDirectorLocks: updateFilmDirectorStageLock(locks, stage, locked),
      skillDirectorCollapsed: { ...collapsed, [stage]: stage !== "setup" && locked && !fill }
    };
    onUpdate(node.id, patch);
    // Only the lock click starts analysis, never a scene switch or a saved project's first render.
    if (stage === "setup" && generateStyleOnLock) runAction("style", patch);
  };
  const applyRevisionNotes = () => {
    if (!built || running || !revisionNotes.trim()) return;
    runAction("revise", { skillDirectorRevisionNotes: revisionNotes.trim() });
  };
  const restoreRevisionVersion = (event) => {
    const versionId = event.target.value;
    if (!versionId || versionId === selectedRevisionId) return;
    const refreshedHistory = updateFilmDirectorRevisionVersionSnapshot(
      revisionHistory,
      selectedRevisionId,
      node.data
    );
    const version = refreshedHistory.find((entry) => entry?.id === versionId && entry?.snapshot);
    if (!version) return;
    onUpdate(node.id, {
      skillDirectorVisualStyle: false,
      skillDirectorFreedom: "balanced",
      skillDirectorContinue: false,
      skillDirectorLockedEnding: "",
      skillDirectorDirectionSources: {},
      skillDirectorStaleStages: {},
      skillDirectorDisabledInputs: [],
      ...version.snapshot,
      skillVideoModel: normalizeFilmDirectorVideoModel(version.snapshot.skillVideoModel),
      skillApproach: normalizeFilmDirectorApproach(version.snapshot.skillApproach),
      skillDirectorLockedApproach: normalizeFilmDirectorApproach(version.snapshot.skillDirectorLockedApproach),
      status: "complete",
      error: "",
      skillDirectorAction: "",
      skillDirectorQueuedAction: "",
      skillDirectorQueueId: "",
      skillDirectorRevisionHistory: refreshedHistory,
      skillDirectorRevisionSelectedId: versionId,
      skillDirectorRevisionNotes: "",
      skillDirectorLastRevisionSummary: version.summary || version.label || "Revision restored"
    });
  };

  return (
    <div className="node-body text-node-body skill-director-node-body">
      <div className="skill-director-scene-tabs" aria-label="Director scenes">
        <div className="skill-director-scene-tab-list">
          {sceneTabs.map((scene) => (
            <button
              key={scene.id}
              type="button"
              className={`skill-director-scene-tab ${scene.active ? "active" : ""}`}
              disabled={running}
              title={scene.label}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => selectScene(scene.id)}
            >
              <span className={`skill-director-scene-status ${scene.built ? "built" : ""}`} aria-hidden="true" />
              <span>{scene.label}</span>
              {sceneTabs.length > 1 && (
                <span
                  role="button"
                  tabIndex={0}
                  className="skill-director-scene-remove"
                  aria-label={`Remove ${scene.label}`}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => removeScene(event, scene.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") removeScene(event, scene.id);
                  }}
                >
                  <X size={11} />
                </span>
              )}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="skill-director-scene-add"
          disabled={running || sceneTabs.length >= filmDirectorSceneLimit}
          aria-label="Add Director scene"
          title="Add scene"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={addScene}
        >
          <Plus size={14} />
        </button>
      </div>

      <DirectorTaskStatus data={node.data} running={running} canRetry={canRetryTask} onRetry={() => runAction(taskAction)} />

      <OutputPortRow
        node={node}
        port={built ? directorOutputPort : { ...directorOutputPort, disabled: true, disabledReason: "Build this scene before connecting Director output" }}
        onConnectStart={onConnectStart}
        onDisconnectInput={onDisconnectInput}
        connectedPortKeys={connectedPortKeys}
      />

      <div className={`skill-director-stage-card ${locks.setup ? "locked" : ""}`}>
        <div className="skill-director-stage-heading">
          <div>
            <strong>1. Scene Setup</strong>
            <small>{locks.setup ? "Locked" : "Add scene basics and references first"}</small>
          </div>
          <div className="skill-director-stage-actions skill-director-setup-actions">
            {(!videoModelValue || videoModelValue === "Seedance 2.5") && <div className="skill-director-draft-control">
              <span>Draft</span>
              <button type="button" className={`node-toggle ${draftMode ? "enabled" : ""}`} role="switch"
                aria-label="Director Draft mode" aria-checked={draftMode}
                disabled={running || (!draftMode && !supportsSeedanceDraft(generationProvider))}
                title={`Seedance 2.5: ${seedanceDraftHint(generationProvider)} No plan rebuild required.`}
                onPointerDown={event => event.stopPropagation()}
                onClick={() => onUpdate(node.id, { skillSeedanceDraft: !draftMode })}><span aria-hidden="true" /></button>
            </div>}
            <SkillDirectorLockButton locked={locks.setup} disabled={running || ((!setupReady || Boolean(musicError)) && !locks.setup)}
              label={locks.setup ? "Unlock scene setup" : "Lock scene setup"}
              title={generateStyleOnLock ? "Lock Scene Setup and generate Style Direction from the Mood Board" : undefined}
              onClick={() => toggleLock("setup")} />
          </div>
        </div>

        <>
            <div className="skill-director-grid">
              <label className="node-row">
                <span>Scene Name</span>
                <input value={sceneName} disabled={running || locks.setup} onChange={(event) => onUpdate(node.id, { sceneName: event.target.value })} />
              </label>
              <label className="node-row">
                <span>Approach</span>
                <select value={approachValue} disabled={running || locks.setup} onChange={(event) => changeApproach(event.target.value)}>
                  {filmDirectorApproachOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <label className="node-row">
                <span>Duration</span>
                <select value={durationValue} disabled={running || locks.setup} onChange={(event) => updateUnlocked({ skillDurationSeconds: event.target.value, durationSeconds: event.target.value }, ["motion", "shotList"])}>
                  {filmDirectorDurationOptions.filter(duration => isHappyWanModel(videoModelValue) || Number(duration) >= 4 && Number(duration) <= (videoModelValue === "Seedance 2.0" ? 15 : 30)).map((duration) => (
                    <option key={duration} value={duration}>
                      {duration}s
                    </option>
                  ))}
                </select>
              </label>
              <label className="node-row skill-director-model-row">
                <span>Video Model</span>
                <select value={videoModelValue} disabled={running || locks.setup} onChange={(event) => {
                  const model = normalizeFilmDirectorVideoModel(event.target.value);
                  const happyWan = isHappyWanModel(model);
                  const duration = String(Math.max(happyWan ? 2 : 4, Math.min(happyWan ? 45 : model === "Seedance 2.0" ? 15 : 30, Number(durationValue) || 15)));
                  updateUnlocked({ skillVideoModel: model, skillDurationSeconds: duration, durationSeconds: duration,
                    ...(happyWan ? { skillSeedanceDraft: false,
                      skillResolution: happyWanResolutionOptions.includes(resolutionValue) ? resolutionValue : "1080p",
                      skillAspectRatio: happyWanAspectRatioOptions.includes(aspectRatioValue) ? aspectRatioValue : "16:9" } : {}) }, ["motion", "shotList"]);
                }}>
                  <option value="">Connected Model</option>
                  {filmDirectorVideoModelOptions.map((model) => (
                    <option key={model} value={model} disabled={musicVideo && Boolean(filmDirectorMusicVideoError({ approach: approachValue, audioInputs: [{ url: "connected" }], videoModel: model }))}>{model}</option>
                  ))}
                </select>
              </label>
              <label className="node-row">
                <span>Resolution</span>
                <select value={draftMode ? "480p" : resolutionValue} disabled={running || locks.setup || draftMode}
                  title={generationProvider === "krea" && (!videoModelValue || videoModelValue === "Seedance 2.5") ? seedance25Krea4kHint : undefined}
                  onChange={(event) => onUpdate(node.id, { skillResolution: event.target.value })}>
                  {(isHappyWanModel(videoModelValue) ? happyWanResolutionOptions : filmDirectorResolutionOptions).map((resolution) => (
                    <option key={resolution} value={resolution}>
                      {resolution}
                    </option>
                  ))}
                </select>
              </label>
              <label className="node-row">
                <span>Aspect Ratio</span>
                <select value={aspectRatioValue} disabled={running || locks.setup} onChange={(event) => updateUnlocked({ skillAspectRatio: event.target.value }, ["motion", "shotList"])}>
                  {(isHappyWanModel(videoModelValue) ? happyWanAspectRatioOptions.filter(ratio => ratio !== "Adaptive") : filmDirectorAspectRatioOptions).map((aspectRatio) => (
                    <option key={aspectRatio} value={aspectRatio}>
                      {aspectRatio}
                    </option>
                  ))}
                </select>
              </label>
              <label className="node-row">
                <span>Shots</span>
                <select
                  value={shotValue}
                  disabled={running || locks.setup}
                  onChange={(event) => updateUnlocked({ skillShotCount: event.target.value }, ["shotList"])}
                >
                  <option value="Auto">
                    {shotValue === "Auto" && autoPlannedShotCount > 0 ? `Auto (${autoPlannedShotCount} planned)` : "Auto"}
                  </option>
                  {skillDirectorShotCounts.map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </select>
              </label>
              <label className="node-row skill-director-audio-row">
                <span>Audio</span>
                <select value={usesMusic ? "music" : audioModeValue} disabled={running || locks.setup || usesMusic} onChange={(event) => updateAudioMode(event.target.value)}>
                  {usesMusic ? <option value="music">Connected Music</option> : filmDirectorAudioModeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="skill-director-direction">
              <DirectorFreedom approach={approachValue} value={node.data.skillDirectorFreedom} disabled={running || locks.setup}
                onChange={skillDirectorFreedom => updateUnlocked({ skillDirectorFreedom }, ["motion", "shotList"])} />
              {sceneTabs.findIndex(scene => scene.id === activeSceneId) > 0 && referenceVideoMode !== "extend" && (
                <DirectorContinueScene approach={approachValue} enabled={continuing} hasEnding={Boolean(previousEnding)}
                  disabled={running || locks.setup || (!previousEnding && !continuing)}
                  onChange={skillDirectorContinue => updateUnlocked({ skillDirectorContinue }, ["motion", "shotList"])} />
              )}
            </div>

            <div className="skill-director-input-rows" aria-label="Director inputs">
              <NodeRow label="Character" inputPort={setupInputPort(characterInputPort)} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                <button type="button" disabled={running || locks.setup} className={incoming.characterIn?.length ? "connected-field" : ""}>
                  {inputSummary("characterIn", "Add character")}
                </button>
              </NodeRow>
              <NodeRow label="Location" inputPort={setupInputPort(locationInputPort)} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                <button type="button" disabled={running || locks.setup} className={incoming.locationIn?.length ? "connected-field" : ""}>
                  {inputSummary("locationIn", "Add location")}
                </button>
              </NodeRow>
              <NodeRow label="Props" inputPort={setupInputPort(elementInputPort)} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                <button type="button" disabled={running || locks.setup} className={incoming.imageIn?.length ? "connected-field" : ""}>
                  {inputSummary("imageIn", "Add props")}
                </button>
              </NodeRow>
              <NodeRow label="Mood Board" inputPort={setupInputPort(styleInputPort)} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                <button type="button" disabled={running || locks.setup} className={styleConnected ? "connected-field" : ""}>
                  {inputSummary("styleIn", "Add mood board")}
                </button>
                {styleConnected && <DirectorVisualStyle approach={approachValue} enabled={visualStyle} disabled={running || locks.setup}
                  onChange={skillDirectorVisualStyle => onUpdate(node.id, { skillDirectorVisualStyle })} />}
              </NodeRow>
              <NodeRow label="Video" inputPort={setupInputPort(referenceVideoInputPort)} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                <button type="button" disabled={running || locks.setup} className={hasReferenceVideo ? "connected-field" : ""}>
                  {inputSummary("referenceVideoIn", "Optional video context direction")}
                </button>
              </NodeRow>
              <NodeRow label="Music" inputPort={musicPort} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                <button type="button" disabled={musicPort.disabled} title={!musicAvailable ? musicPort.disabledReason : undefined} className={musicInputs.some((item) => item.url) ? "connected-field" : ""}>
                  {inputSummary("musicIn", musicVideo ? "Connect required audio" : "Optional music track")}
                </button>
              </NodeRow>
            </div>
            {musicError && <p role="alert" className="error">{musicError}</p>}
            {node.data.skillDirectorDisabledInputs?.length > 0 && (
              <button type="button" className="skill-director-secondary-run" disabled={running || locks.setup}
                title={locks.setup ? "Unlock Scene Setup to clear saved input exclusions" : "Clear this scene's saved exclusions and follow its references"}
                onClick={() => {
                  onUndoSnapshot?.();
                  onUpdate(node.id, { skillDirectorDisabledInputs: [] });
                }}>Use Automatic Inputs</button>
            )}

            <DirectorVideoOptions approach={approachValue} mode={referenceVideoMode} connected={hasReferenceVideo}
              hasClip={hasVideoClip} disabled={running || locks.setup} onChange={updateReferenceVideoMode} />
            {referenceVideoMode === "camera" && referenceVideoBlueprint.mode === "camera" && referenceVideoBlueprint.shotCount > 0 && (
              <div className="skill-director-video-blueprint-status">
                Camera mapped: {referenceVideoBlueprint.shotCount} {referenceVideoBlueprint.shotCount === 1 ? "shot" : "shots"} / {referenceVideoBlueprint.durationSeconds || durationValue}s
              </div>
            )}
            {referenceVideoMode === "reference" && referenceVideoBlueprint.mode === "reference" && referenceVideoBlueprint.shotCount > 0 && (
              <div className="skill-director-video-blueprint-status">
                Reference mapped: {referenceVideoBlueprint.shotCount} {referenceVideoBlueprint.shotCount === 1 ? "shot" : "shots"} / {referenceVideoBlueprint.durationSeconds || durationValue}s{referenceVideoBlueprint.audioDetected ? " / audio detected" : ""}
              </div>
            )}

            {referenceItems.length > 0 && (
              <div className="skill-director-reference-setup">
                <div className="skill-director-reference-heading">
                  <span>Reference setup</span>
                  <small>These tags lead the final prompt.</small>
                </div>
                {referenceItems.map((reference) => {
                  const referenceNotes = node.data.skillReferenceNotes || {};
                  const hasCustomNote = Object.prototype.hasOwnProperty.call(referenceNotes, reference.key);
                  const noteValue = hasCustomNote ? referenceNotes[reference.key] : "";
                  return (
                    <label
                      key={reference.key}
                      className={`skill-director-reference-row ${unusedInputs.has(reference.entry) ? "unused" : "used"}`}
                    >
                      <span title={`${reference.group}: ${reference.label}`}>{reference.tag}</span>
                      <input
                        value={noteValue}
                        disabled={running || locks.setup}
                        placeholder="Optional note"
                        onChange={(event) =>
                          onUpdate(node.id, {
                            skillReferenceNotes: {
                              ...(node.data.skillReferenceNotes || {}),
                              [reference.key]: event.target.value
                            }
                          })
                        }
                      />
                    </label>
                  );
                })}
              </div>
            )}
        </>
      </div>

      <div className={`skill-director-stage-card ${locks.style ? "locked" : ""} ${running ? "disabled" : ""} ${isStageCollapsed("style") ? "collapsed" : ""}`}>
        <div className="skill-director-stage-heading">
          <div>
            <strong>2. Style Direction</strong>
            <small>
              {running && taskAction === "style" ? "Refreshing Style..." : plan.steps.includes("style") ? "Pending" : "Ready"}
            </small>
          </div>
          <div className="skill-director-stage-actions">
            {locks.style && (
              <SkillDirectorCollapseButton
                collapsed={isStageCollapsed("style")}
                label={isStageCollapsed("style") ? "Expand style direction" : "Collapse style direction"}
                onClick={() => toggleStageCollapsed("style")}
              />
            )}
            <SkillDirectorLockButton locked={locks.style} disabled={running || (!styleReady && !defaults.style && !locks.style)}
              label={locks.style ? "Unlock style direction" : "Lock style direction"}
              title={!locks.style && !styleReady && defaults.style ? "Use and lock the default style for this Approach" : undefined}
              onClick={() => toggleLock("style")} />
          </div>
        </div>
        {!isStageCollapsed("style") && (
          <>
            <label className="text-field-group">
              <textarea
                aria-label="Director style direction"
                value={styleDirection}
                readOnly={running || locks.style}
                placeholder="Generated style, tone, pacing, lighting, and performance texture appears here."
                onChange={(event) => updateUnlocked({ styleDirection: event.target.value })}
              />
            </label>
            <button type="button" className="skill-director-secondary-run" onClick={() => runAction("style")} disabled={running || Boolean(musicError) || locks.style}>
              {running && taskAction === "style" ? "Refreshing Style..." : styleReady ? "Regenerate Style" : "Generate Style"}
            </button>
          </>
        )}
      </div>

      <div className={`skill-director-stage-card ${locks.motion ? "locked" : ""} ${isStageCollapsed("motion") ? "collapsed" : ""}`}>
        <div className="skill-director-stage-heading">
          <div>
            <strong>3. Camera Direction</strong>
            <small>{plan.steps.includes("motion") ? "Pending" : motionDirection.trim() ? "Ready" : "Default camera"}</small>
          </div>
          <div className="skill-director-stage-actions">
            {locks.motion && (
              <SkillDirectorCollapseButton
                collapsed={isStageCollapsed("motion")}
                label={isStageCollapsed("motion") ? "Expand camera direction" : "Collapse camera direction"}
                onClick={() => toggleStageCollapsed("motion")}
              />
            )}
            <SkillDirectorLockButton locked={locks.motion} disabled={running} label={locks.motion ? "Unlock camera direction" : "Lock camera direction"} onClick={() => toggleLock("motion")} />
          </div>
        </div>
        {!isStageCollapsed("motion") && (
          <label className="text-field-group">
            <textarea
              aria-label="Director camera direction"
              value={motionDirection}
              readOnly={running || locks.motion}
              placeholder={defaults.motion}
              onChange={(event) => updateUnlocked({ motionDirection: event.target.value, motionBrief: event.target.value })}
            />
          </label>
        )}
      </div>

      <div className={`skill-director-stage-card ${locks.scene ? "locked" : ""} ${isStageCollapsed("scene") ? "collapsed" : ""}`}>
        <div className="skill-director-stage-heading">
          <div>
            <strong>4. Scene Overview</strong>
            <small>{sceneReady ? "Ready" : "Required"}</small>
          </div>
          <div className="skill-director-stage-actions">
            {locks.scene && (
              <SkillDirectorCollapseButton
                collapsed={isStageCollapsed("scene")}
                label={isStageCollapsed("scene") ? "Expand scene overview" : "Collapse scene overview"}
                onClick={() => toggleStageCollapsed("scene")}
              />
            )}
            <SkillDirectorLockButton locked={locks.scene} disabled={running || (!sceneReady && !locks.scene)} label={locks.scene ? "Unlock scene overview" : "Lock scene overview"} onClick={() => toggleLock("scene")} />
          </div>
        </div>
        {!isStageCollapsed("scene") && (
          <label className="text-field-group">
            <span>Scene Overview</span>
            <textarea
              aria-label="Director scene overview"
              value={sceneOverview}
              readOnly={running || locks.scene}
              placeholder="Summarize the scene, continuity rules, required moments, dialogue beats, or actions."
              onChange={(event) => updateUnlocked({ sceneOverview: event.target.value, text: event.target.value })}
            />
          </label>
        )}
      </div>

      <div className={`skill-director-stage-card ${locks.shotList ? "locked" : ""} ${isStageCollapsed("shotList") ? "collapsed" : ""}`}>
        <div className="skill-director-stage-heading">
          <div>
            <strong>5. Shot List</strong>
            <small>{plan.steps.includes("shotList") ? "Pending" : "Ready"}</small>
          </div>
          <div className="skill-director-stage-actions">
            {locks.shotList && (
              <SkillDirectorCollapseButton
                collapsed={isStageCollapsed("shotList")}
                label={isStageCollapsed("shotList") ? "Expand shot list" : "Collapse shot list"}
                onClick={() => toggleStageCollapsed("shotList")}
              />
            )}
            <SkillDirectorLockButton locked={locks.shotList} disabled={running || (!shotListReady && !locks.shotList)} label={locks.shotList ? "Unlock shot list" : "Lock shot list"} onClick={() => toggleLock("shotList")} />
          </div>
        </div>
        {!isStageCollapsed("shotList") && (
          <>
            <label className="text-field-group">
              <span>Shot List</span>
              <textarea
                aria-label="Director shot list"
                className="skill-director-shot-list-textarea"
                value={shotList}
                readOnly={running || locks.shotList}
                placeholder="Generated CUT list appears here. Editable."
                onChange={(event) => updateUnlocked({ shotList: event.target.value })}
              />
            </label>
            <button
              type="button"
              className="skill-director-secondary-run"
              onClick={() => runAction("shotList", {
                skillDirectorForceFreshShotList: true
              })}
              disabled={running || !canBuild || locks.shotList || plan.steps.includes("style") || plan.steps.includes("motion")}
            >
              {running && taskAction === "shotList" ? "Running..." : shotListReady ? "Regenerate Shot List" : "Generate Shot List"}
            </button>
          </>
        )}
      </div>

      {!running && review.length > 0 && (
        <details className="skill-director-review">
          <summary>Script check ({review.length})</summary>
          {review.map(note => <p key={note}>{note}</p>)}
        </details>
      )}
      {!running && plan.conflicts.map(note => <p key={note} role="alert" className="error">{note}</p>)}
      {!running && plan.reviewEdits.map(stage => (
        <div className="skill-director-stage-heading" key={stage}>
          <small>Inputs changed after your {directorStageNames[stage]} edits.</small>
          <div className="skill-director-stage-actions">
            <button type="button" className="skill-director-secondary-run" onClick={() => resolveEdit(stage, false)}>Keep edits</button>
            <button type="button" className="skill-director-secondary-run" onClick={() => resolveEdit(stage, true)}>Refresh on build</button>
          </div>
        </div>
      ))}
      {!running && plan.held.length > 0 && !plan.conflicts.length && (
        <small className="skill-director-pending">Inputs changed. Keeping locked: {plan.held.map(key => directorStageNames[key]).join(", ")}.</small>
      )}
      {!running && sceneReady && !built && !plan.reviewEdits.length && !plan.conflicts.length && (
        <small className="skill-director-pending">
          {pending.length ? `Pending: ${pending.join(" / ")}` : "Final assembly only"}
        </small>
      )}
      <button className="run-node-button" onClick={() => runAction("build")} disabled={running || !canBuild}>
        {running ? "Running..." : node.data.resultText?.trim() ? "Update Final Prompt" : "Build Final Prompt"}
      </button>

      {lengthWarning && <small role="status" className="skill-director-pending">{lengthWarning}</small>}
      {node.data.resultText && (
        <details
          className="skill-director-output"
          open={finalPromptOpen}
          onToggle={(event) => onUpdate(node.id, { skillPreviewOpen: event.currentTarget.open })}
        >
          <summary>{built ? "Final prompt output" : "Previous final prompt"}</summary>
          <textarea
            readOnly={running || !built}
            value={formatSkillDirectorFinalPromptDisplay(node.data.resultText || "")}
            placeholder={running ? "Running..." : "Output will appear here"}
            onChange={(event) => onUpdate(node.id, { resultText: event.target.value })}
          />
        </details>
      )}

      {built && (
        revisionVersions.length > 1 && (
          <label className="skill-director-version-history">
            <span><History size={14} /> Revision History</span>
            <select value={selectedRevisionId} disabled={running} onChange={restoreRevisionVersion}>
              {revisionVersions.map((version) => (
                <option key={version.id} value={version.id}>
                  {version.label || "Saved Setup"}{version.summary ? ` — ${version.summary}` : ""}
                </option>
              ))}
            </select>
          </label>
        )
      )}

      {built && (
        <section className={`skill-director-revision-drawer ${revisionOpen ? "open" : ""}`}>
          <button
            type="button"
            className="skill-director-revision-tab"
            aria-expanded={revisionOpen}
            onClick={() => onUpdate(node.id, { skillDirectorRevisionOpen: !revisionOpen })}
          >
            <span><MessageSquareText size={14} /> Revision Notes</span>
            {revisionOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          {revisionOpen && (
            <div className="skill-director-revision-panel">
              <textarea
                aria-label="Director revision notes"
                value={revisionNotes}
                disabled={running}
                placeholder="Ask the Director to adjust shots, remove dialogue, change pacing, or address notes from the latest video."
                onChange={(event) => onUpdate(node.id, { skillDirectorRevisionNotes: event.target.value })}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                    event.preventDefault();
                    applyRevisionNotes();
                  }
                }}
              />
              <button type="button" className="skill-director-apply-revision" disabled={running || !revisionNotes.trim()} onClick={applyRevisionNotes}>
                <WandSparkles size={14} />
                {running ? "Applying Notes..." : "Apply Notes"}
              </button>
              {node.data.skillDirectorLastRevisionSummary && (
                <p className="skill-director-revision-summary">{node.data.skillDirectorLastRevisionSummary}</p>
              )}
            </div>
          )}
        </section>
      )}

    </div>
  );
}

export function MediaAssetNodeBody({ node, outputPort, onUpload, onOutputImport, onPreviewOpen, onConnectStart, onDisconnectInput, connectedPortKeys }) {
  return (
    <div
      className="node-body media-node-body"
      onDragOver={allowFileDrop}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const outputItem = outputItemFromDataTransfer(event.dataTransfer);
        if (outputItem) {
          onOutputImport?.(node, outputItem);
          return;
        }
        const file = firstAcceptedFile(event.dataTransfer.files, node.type);
        if (file) onUpload(node, file);
      }}
    >
      <OutputPortRow node={node} port={outputPort} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} />
      <MediaPreview node={node} onPreviewOpen={onPreviewOpen} />
      <label className="media-upload-card">
        <UploadIcon type={node.type} />
        <span>{node.data.resultUrl ? "Replace upload" : "Upload"}</span>
        <input type="file" accept={mediaAccept(node.type)} onChange={(event) => onUpload(node, event.target.files?.[0])} />
      </label>
      {node.data.fileName && <small>{node.data.fileName}</small>}
      {node.data.status === "uploading" && <small className="upload-status">Uploading...</small>}
      {node.data.error && <small className="upload-error">{node.data.error}</small>}
    </div>
  );
}
