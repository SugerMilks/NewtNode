import { characterOutputReference, characterSheetChoices } from "./characterSheetLibrary.js";
import { sceneInputDisabled } from "./nodeAvailability.js";
import { directorCharacterSignatures, directorWardrobeNotes } from "./filmDirectorWardrobe.js";
import { filmDirectorApproachChanged, filmDirectorDefaultCameraDirection, filmDirectorSupportsMusic, normalizeFilmDirectorApproach } from "./filmDirectorApproaches.js";
import { filmDirectorDefaultStyleDirection } from "./filmDirectorStyle.js";
import { filmDirectorOutputReferencedTags, filmDirectorPreviousEnding, filmDirectorReferencedTags, filmDirectorReferenceVideoMode, filmDirectorUsesReference } from "./filmDirectorScenes.js";
import { cleanReferenceTag } from "./referenceTags.js";
import {
  applyFilmDirectorReferenceChanges, filmDirectorEffectiveSignature, filmDirectorInputSourceSignature, filmDirectorSetupManifestChanges,
  markFilmDirectorStagesStale
} from "./filmDirectorStageLocks.js";

function skillDirectorCharacterDescription(source) {
  const tag = skillDirectorReferenceTag(source?.data?.characterName || source?.data?.title || "Character").slice(1);
  const details = String(source?.data?.characterPhysicalDetails || "").trim().replace(/[.!?]+$/, "");
  const traits = [
    ...(Array.isArray(source?.data?.characterTraits) ? source.data.characterTraits : []),
    ...String(source?.data?.customCharacterTraits || "")
      .split(",")
      .map((trait) => trait.trim())
      .filter(Boolean)
  ];
  return [
    `The ${tag} character identity sheet. Use this character's face, body proportions, selected wardrobe, and recognizable details consistently.`,
    details ? `The character has ${details.charAt(0).toLowerCase()}${details.slice(1)}.` : "",
    traits.length ? `Character traits: ${[...new Set(traits)].join(", ")}.` : ""
  ]
    .filter(Boolean)
    .join(" ");
}

export function skillDirectorReferenceTag(label) {
  const cleaned = String(label || "Reference")
    .replace(/^@+/, "")
    .replace(/\.[a-z0-9]+$/i, "")
    .trim();
  const compact = cleaned
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join("");
  return `@${compact || "Reference"}`;
}

export function directorReferenceItems(incoming, data, sourceLabel) {
  const items = [];
  for (const [port, type, group] of [["characterIn", "character", "Character"], ["locationIn", "location", "Location"], ["imageIn", "element", "Props"]]) {
    for (const entry of incoming[port] || []) {
      const { source } = entry;
      const character = type === "character";
      const url = character
        ? source.data.locked && source.data.activated && characterOutputReference(source.data)?.url
        : entry.url ?? source.data.resultUrl;
      if (!url) continue;
      const label = (character && source.data.characterName) || source.data.title || sourceLabel?.(source) || source.data.fileName || group;
      const tag = skillDirectorReferenceTag(label);
      const key = `${source.id}:${url}`;
      const description = data.skillReferenceNotes?.[key]?.trim() || (character ? skillDirectorCharacterDescription(source) : "");
      items.push({ entry, key, group, url, label, tag, type, description });
    }
  }
  return items;
}

// Mirror the video package for a finished scene and the planner for a draft.
// Keep the full input list available so editing the scene can recruit any asset.
export function directorUnusedInputs(data, incoming, sourceLabel, references = directorReferenceItems(incoming, data, sourceLabel)) {
  const unused = new Set();
  const finalTags = data.skillDirectorBuilt && !data.skillDirectorOutputStale && data.resultText?.trim()
    ? filmDirectorOutputReferencedTags(data) : null;
  const context = directorReferenceContext(data);
  const hasDirection = finalTags || context.sceneOverview?.trim() || context.text?.trim() || context.shotList?.trim()
    || context.lastRunReferenceTags?.length || filmDirectorReferencedTags(context).size;
  if (hasDirection) {
    const counts = new Map();
    for (const { type } of references) counts.set(type, (counts.get(type) || 0) + 1);
    for (const { entry, tag, label, type } of references) {
      const used = finalTags
        ? finalTags.has(cleanReferenceTag(label).toLowerCase())
        : filmDirectorUsesReference(context, { tag, label, type, categoryCount: counts.get(type) });
      if (!used) unused.add(entry);
    }
  }
  // Mood Boards guide Style even without Visual Style. Video and Music are
  // controlled by their mode and Approach rather than by @mentions.
  for (const [items, enabled] of [
    [incoming.referenceVideoIn, filmDirectorReferenceVideoMode(data.skillDirectorReferenceVideoOptions)],
    [incoming.musicIn, filmDirectorSupportsMusic(data.skillApproach)]
  ]) {
    for (const item of items || []) if (!enabled || item !== items.at(-1)) unused.add(item);
  }
  return unused;
}

export function directorCanvasActivity(graph, incomingFor, sourceLabel) {
  const unusedEdges = new Set(), unusedNodes = new Set();
  for (const node of graph.nodes) {
    if (node.type !== "skillDirector" || node.data.nodeDisabled) continue;
    const incoming = incomingFor(node.id);
    const unused = directorUnusedInputs(node.data, incoming, sourceLabel);
    for (const item of incoming.mutedInputs || []) if (!item.source.data.nodeDisabled) unused.add(item);
    for (const { edge } of unused) {
      unusedEdges.add(edge.id);
      unusedNodes.add(edge.from.nodeId);
    }
  }
  // Only dim a whole card if none of its other connections still need it.
  for (const edge of graph.edges) {
    if (!unusedEdges.has(edge.id)) unusedNodes.delete(edge.from.nodeId);
  }
  return { unusedEdges, unusedNodes };
}

function inputChanged(previous, current, legacy) {
  if (!previous || previous === current) return false;
  return previous.startsWith("v2-") || previous !== legacy();
}

function mediaUrl(entry) {
  return entry?.url ?? entry?.source?.data?.resultUrl ?? "";
}

export const directorStageNames = { setup: "Scene Setup", style: "Style", motion: "Camera", scene: "Scene Overview", shotList: "Shot List" };

export function filmDirectorDirectionDefaults(data, incoming = {}) {
  const mode = mediaUrl(incoming.referenceVideoIn?.at(-1)) ? filmDirectorReferenceVideoMode(data.skillDirectorReferenceVideoOptions) : "";
  return {
    style: incoming.styleIn?.length ? "" : filmDirectorDefaultStyleDirection(data.skillApproach),
    motion: filmDirectorDefaultCameraDirection(data.skillApproach, mode)
  };
}

export function directorBoardsReady(incoming) {
  return Boolean(incoming.styleIn?.length) && incoming.styleIn.every(entry =>
    entry.source.data.activated !== false && mediaUrl(entry));
}

export function directorRevisionSections(locks = {}) {
  return Object.keys(directorStageNames).filter(key => locks?.[key]).map(key => directorStageNames[key]);
}

// Mark dependents at edit time, not on every build. A later manual edit satisfies
// that dependency, and a successful step stays complete if a subsequent step fails.
export function filmDirectorDraftPatch(data, patch, affected = [], source = "manual") {
  const stages = new Set(affected);
  if ("sceneOverview" in patch || "styleDirection" in patch) {
    if (data.motionDirection?.trim() || data.motionBrief?.trim()) stages.add("motion");
    stages.add("shotList");
  }
  if ("motionDirection" in patch) stages.add("shotList");
  const stale = markFilmDirectorStagesStale(data.skillDirectorStaleStages, [...stages]);
  const sources = { ...data.skillDirectorDirectionSources };
  if (stages.has("shotList")) stale.preserveCoverage = false;
  if ("sceneOverview" in patch) stale.overviewEdited = true;
  for (const [field, stage] of [["styleDirection", "style"], ["motionDirection", "motion"], ["shotList", "shotList"]]) {
    if (!(field in patch)) continue;
    stale[stage] = false;
    const filled = Boolean(patch[field].trim());
    stale[stage + "Edited"] = filled && source === "manual";
    if (stage !== "shotList") sources[stage] = filled ? source : "";
    if (stage === "style") delete stale.refreshBoardStyle;
  }
  return { ...patch, ...("shotList" in patch ? { shotListNotes: "" } : {}),
    skillDirectorDirectionSources: sources,
    skillDirectorBuilt: false, skillDirectorOutputStale: true, skillDirectorStaleStages: stale };
}

// Resolve stock copy locally. Only the Approach control can authorize a new
// board pass through a Style lock; ordinary input changes still respect locks.
export function filmDirectorApproachPatch(data, value, incoming = {}, refreshOlderBoard) {
  const skillApproach = normalizeFilmDirectorApproach(value);
  if (skillApproach === normalizeFilmDirectorApproach(data.skillApproach)) return {};
  const patch = filmDirectorDraftPatch(data, { skillApproach }, ["style", "motion", "shotList"]);
  const stale = patch.skillDirectorStaleStages;
  const sources = patch.skillDirectorDirectionSources;
  const previous = data.skillDirectorStaleStages || {};
  const defaults = filmDirectorDirectionDefaults({ ...data, skillApproach }, incoming);
  const style = data.styleDirection?.trim();
  const camera = data.motionDirection?.trim() || data.motionBrief?.trim();
  const stockStyle = style === filmDirectorDefaultStyleDirection(data.skillApproach);
  const stockCamera = camera === filmDirectorDefaultCameraDirection(data.skillApproach) ||
    camera === filmDirectorDirectionDefaults(data, incoming).motion;

  // Older builds cleared edit flags. A connected board alone is not proof that
  // its analysis, rather than the user's own writing, is still in the field.
  if (!sources.style && style && !stockStyle) {
    const hadBoard = data.skillDirectorLockedStyleInputSignature &&
      data.skillDirectorLockedStyleInputSignature !== filmDirectorEffectiveSignature([]);
    const needsChoice = hadBoard && previous.styleEdited == null && incoming.styleIn?.length;
    if (needsChoice && refreshOlderBoard === undefined) return null;
    const useBoard = hadBoard && (previous.styleEdited === false || (needsChoice && refreshOlderBoard));
    sources.style = useBoard ? "board" : "manual";
  }
  if (!sources.motion && camera && !stockCamera) sources.motion = "manual";
  for (const key of ["style", "motion"]) {
    if (previous[key + "Edited"] || sources[key] === "manual") {
      stale[key + "Edited"] = true;
      stale[key] = Boolean(previous[key]);
    }
  }
  if (style && !stale.styleEdited) {
    if (incoming.styleIn?.length) {
      stale.refreshBoardStyle = true;
    } else if (stockStyle) {
      patch.styleDirection = defaults.style;
      sources.style = "default";
      stale.style = false;
    }
  }
  if (stockCamera && !stale.motionEdited) {
    patch.motionDirection = patch.motionBrief = defaults.motion;
    sources.motion = "default";
    stale.motion = false;
  }
  return patch;
}

// Update inactive scene tabs as well. Keep the last submitted signatures and
// saved versions intact until the user explicitly updates each final prompt.
export function syncDirectorWardrobes(nodes, edges, previous) {
  const source = nodes.find(node => node.id === previous.id);
  if (!source || source.data.nodeDisabled) return nodes;
  const next = directorCharacterSignatures(source.data);
  const prior = directorCharacterSignatures(previous.data);
  const ready = source.data.locked && source.data.activated;
  const published = ready && !(previous.data.locked && previous.data.activated);
  if (!next.wardrobe || (prior.wardrobe === next.wardrobe && !published)) return nodes;
  const disabled = new Set(nodes.filter(node => node.data.nodeDisabled).map(node => node.id));
  const wires = edges.filter(edge => edge.to.port === "characterIn" && edge.from.port === "characterOut" && !disabled.has(edge.from.nodeId));
  const targets = new Set(wires.filter(edge => edge.from.nodeId === source.id).map(edge => edge.to.nodeId));
  const label = source.data.characterName || source.data.title || "Character";
  const tag = skillDirectorReferenceTag(label);
  return nodes.map(node => {
    if (!targets.has(node.id) || node.type !== "skillDirector") return node;
    const connected = wires.filter(edge => edge.to.nodeId === node.id);
    function refresh(state) {
      const activeWires = connected.filter(edge => !sceneInputDisabled(state, edge));
      if (!activeWires.some(edge => edge.from.nodeId === source.id)) return null;
      const categoryCount = activeWires.length;
      if (!state || !filmDirectorUsesReference({ ...directorReferenceContext(state),
        resultText: state.skillDirectorStaleStages?.overviewEdited ? "" : state.resultText
      }, { tag, label, type: "character", categoryCount })) return null;
      const manifest = state.skillDirectorLockedInputManifest || [];
      const old = manifest.find(item => item.sourceId === source.id && item.category === "character");
      if (old?.tag && old.tag !== tag) return null;
      if (prior.wardrobe === next.wardrobe && (!old?.wardrobe || old.wardrobe === next.wardrobe)) return null;
      const patch = { skillDirectorBuilt: false, skillDirectorOutputStale: true };
      if (state.shotList || state.shotListNotes || state.resultText) {
        patch.shotListNotes = directorWardrobeNotes(state.shotListNotes, [tag]);
      }
      // Upgrade a pre-wardrobe manifest against the actual outgoing sheet.
      if (old && !old.wardrobe && prior.wardrobe) {
        patch.skillDirectorLockedInputManifest = manifest.map(item => item === old ? { ...item, ...prior } : item);
      }
      return patch;
    }
    const active = refresh(node.data);
    const scenes = node.data.skillDirectorScenes;
    let changed = Boolean(active);
    const updated = scenes?.map(scene => {
      const patch = scene.id === node.data.skillDirectorActiveSceneId ? active : refresh(scene.state);
      if (!patch) return scene;
      changed = true;
      return { ...scene, state: { ...scene.state, ...patch } };
    });
    return changed ? { ...node, data: { ...node.data, ...active, ...(updated && { skillDirectorScenes: updated }) } } : node;
  });
}

// Compare against this scene's last submitted inputs, never an intermediate wiring state.
export function filmDirectorPlan(data, incoming = {}, sourceLabel) {
  const previous = (data.skillDirectorLockedInputManifest || []).filter(item => item?.tag);
  const references = directorReferenceItems(incoming, data, sourceLabel);
  const manifest = references.map(({ entry, tag, type, label, url, description }) => ({
    sourceId: entry.source.id, category: type, tag, label,
    ...(type === "character" && directorCharacterSignatures(entry.source.data, url)),
    signature: filmDirectorEffectiveSignature({ tag, url, description })
  }));
  const before = previous.map(item => {
    if (item.signature?.startsWith("v2-")) return item;
    const index = manifest.findIndex(next => next.sourceId === item.sourceId && next.category === item.category);
    if (index < 0 || item.signature !== filmDirectorInputSourceSignature([references[index].entry], item.category)) return item;
    return { ...item, signature: manifest[index].signature };
  });
  const scene = directorReferenceContext(data);
  const used = filmDirectorReferencedTags(data.skillDirectorStaleStages?.overviewEdited ? scene : { ...scene, resultText: data.resultText });
  for (const list of [before, manifest]) {
    for (const item of list) {
      if (filmDirectorUsesReference(scene, {
        tag: item.tag, label: item.label, type: item.category,
        categoryCount: list.filter(other => other.category === item.category).length
      })) used.add(item.tag.slice(1).toLowerCase());
    }
  }
  const changes = filmDirectorSetupManifestChanges(before, manifest, used, incoming.mutedInputs);
  const approach = normalizeFilmDirectorApproach(data.skillApproach);
  const boards = incoming.styleIn || [];
  const style = filmDirectorEffectiveSignature(boards.filter(mediaUrl).map(entry => ({
    url: mediaUrl(entry),
    images: (entry.source.data.transferImages || []).filter(Boolean).map(item => item.fullResolutionUrl || item.localUrl || item.url)
  })).sort((a, b) => a.url.localeCompare(b.url)));
  const mode = incoming.referenceVideoIn?.length ? filmDirectorReferenceVideoMode(data.skillDirectorReferenceVideoOptions) : "";
  const video = mode ? filmDirectorEffectiveSignature([mode, mediaUrl(incoming.referenceVideoIn?.at(-1))]) : "";
  const music = filmDirectorSupportsMusic(approach) && mediaUrl(incoming.musicIn?.at(-1))
    ? filmDirectorEffectiveSignature(mediaUrl(incoming.musicIn.at(-1))) : "";
  const initialized = data.skillDirectorLockedInputManifestInitialized;
  const oldVideo = data.skillDirectorLockedReferenceVideoSignature || "";
  const oldMusic = data.skillDirectorLockedMusicSignature || "";
  const videoChanged = initialized && (oldVideo && !oldVideo.startsWith("|")
    ? inputChanged(oldVideo, video, () => mode + "|" + filmDirectorInputSourceSignature(incoming.referenceVideoIn, "reference-video"))
    : Boolean(video));
  const musicChanged = initialized && (oldMusic
    ? inputChanged(oldMusic, music, () => filmDirectorInputSourceSignature(incoming.musicIn?.slice(-1), "music"))
    : Boolean(music));
  const approachChanged = initialized && filmDirectorApproachChanged(data);
  const styleChanged = initialized && inputChanged(data.skillDirectorLockedStyleInputSignature, style,
    () => filmDirectorInputSourceSignature(boards, "style-inputs"));
  const styleDirty = styleChanged || approachChanged || videoChanged;
  const ending = data.skillDirectorContinue && mode !== "extend" ? filmDirectorPreviousEnding(data) : "";
  const lockedEnding = ending ? filmDirectorEffectiveSignature(ending) : "";
  const endingChanged = lockedEnding !== (data.skillDirectorLockedEnding || "");
  const stale = data.skillDirectorStaleStages || {};
  const locks = data.skillDirectorLocks || {};
  const motionDirty = endingChanged || changes.characterChanged || changes.locationChanged || musicChanged || approachChanged || videoChanged;
  const shotsDirty = motionDirty || changes.propsChanged;
  const sources = data.skillDirectorDirectionSources || {};
  const isEdited = key => stale[key + "Edited"] ?? (sources[key] === "manual");
  const refreshBoardStyle = Boolean(stale.refreshBoardStyle && boards.length && !isEdited("style"));
  const canRefresh = key => (!locks[key] || (key === "style" && refreshBoardStyle)) && !isEdited(key);
  // Older drafts only marked the field that changed. An explicit false, in
  // contrast to an absent flag, means the user or an earlier step resolved it.
  const upstreamEdit = stale.overviewEdited || stale.styleEdited;
  const hasCamera = Boolean(data.motionDirection?.trim() || data.motionBrief?.trim());
  const localStyle = approachChanged && sources.style === "default" && !boards.length && stale.style === false && !videoChanged;
  const localCamera = (approachChanged || refreshBoardStyle) && sources.motion === "default" && stale.motion === false && !videoChanged;
  const refreshStyle = canRefresh("style") && !localStyle && (styleDirty || stale.style);
  const motion = !localCamera && Boolean(stale.motion || motionDirty || refreshStyle ||
    (stale.motion === undefined && upstreamEdit && hasCamera));
  const stages = {
    style: !localStyle && Boolean((!locks.style && !data.styleDirection?.trim()) || stale.style || styleDirty),
    motion,
    shotList: Boolean(!data.shotList?.trim() || stale.shotList || shotsDirty || refreshStyle ||
      (motion && canRefresh("motion")) || (stale.shotList === undefined && (upstreamEdit || stale.motionEdited)))
  };
  const pending = Object.keys(stages).filter(key => stages[key]);
  const held = pending.filter(key => locks[key] && !canRefresh(key));
  const steps = pending.filter(canRefresh);
  const edited = pending.filter(key => !locks[key] && isEdited(key));
  const reviewEdits = edited.filter(key => stale[key]);
  const conflicts = [];
  if (refreshBoardStyle && !directorBoardsReady(incoming)) conflicts.push("Finish the Mood Board to refresh Style Direction.");
  if (locks.style && !data.styleDirection?.trim() && boards.length) conflicts.push("Unlock Style to generate a direction from the Mood Board.");
  if (locks.shotList && !data.shotList?.trim()) conflicts.push("Unlock Shot List to generate the cuts.");
  const patch = {
    skillDirectorLockedEnding: lockedEnding,
    skillDirectorLockedStyleInputSignature: style,
    skillDirectorLockedAssetInputSignature: filmDirectorEffectiveSignature(manifest),
    skillDirectorLockedMusicSignature: music,
    skillDirectorLockedReferenceVideoSignature: video,
    skillDirectorLockedApproach: approach,
    skillDirectorLockedInputManifest: manifest,
    skillDirectorLockedInputManifestInitialized: true,
    skillDirectorStaleStages: {
      ...stale, ...stages,
      preserveCoverage: Boolean(!styleDirty && !endingChanged && !musicChanged && !stale.overviewEdited &&
        !changes.disconnectedTags.length && (stale.preserveCoverage || (shotsDirty && !stale.shotList)))
    }
  };
  if (changes.replacements.length || changes.disconnectedTags.length) {
    const fields = { scene: ["sceneOverview", "text"], motion: ["motionDirection", "motionBrief"], shotList: ["shotList", "shotListNotes"] };
    for (const [stage, keys] of Object.entries(fields)) {
      for (const key of keys) {
        if (!data[key]) continue;
        const updated = applyFilmDirectorReferenceChanges(data[key], changes);
        if (updated === data[key]) continue;
        if (locks[stage]) {
          conflicts.push("Unlock " + directorStageNames[stage] + " to update its changed reference tags.");
          break;
        }
        patch[key] = updated;
      }
    }
    patch.lastRunReferenceTags = (data.lastRunReferenceTags || [])
      .map(tag => applyFilmDirectorReferenceChanges(tag, changes)).filter(tag => tag.startsWith("@"));
  }
  // Do not turn a newer manual edit into an older one when committing an
  // external change or checkpointing the first step of a multi-step build.
  for (const key of edited) patch.skillDirectorStaleStages[key] = Boolean(stale[key]);
  if (changes.wardrobeTags.length && (data.shotList || data.shotListNotes)) {
    patch.shotListNotes = directorWardrobeNotes(patch.shotListNotes ?? data.shotListNotes, changes.wardrobeTags);
  } else if (data.shotListNotes && !before.some(item => item.wardrobe)) {
    // Old plans may already contain an obsolete outfit. Migrate only named
    // inventories on rebuild; don't add notes or invalidate an unchanged scene.
    const cast = references.filter(({ type, tag, entry }) => type === "character" && used.has(tag.slice(1).toLowerCase()) &&
      characterSheetChoices(entry.source.data).filter(choice => !choice.isBase).length > 1);
    const notes = patch.shotListNotes ?? data.shotListNotes;
    const migrated = directorWardrobeNotes(notes, cast.map(item => item.tag), { bind: false });
    if (migrated !== notes) patch.shotListNotes = migrated;
  }
  return { patch, references, used, steps, held, reviewEdits, conflicts, refreshBoardStyle,
    inputsChanged: styleDirty || shotsDirty || changes.wardrobeTags.length > 0 };
}

// A previous final prompt and unsubmitted revision notes must not recruit unrelated assets.
export function directorReferenceContext(data) {
  return {
    ...data, resultText: "", skillDirectorRevisionNotes: "",
    ...(data.skillDirectorStaleStages?.overviewEdited ? {
      ...(!data.skillDirectorLocks?.motion && !data.skillDirectorStaleStages.motionEdited &&
        data.skillDirectorStaleStages.motion !== false ? { motionDirection: "", motionBrief: "" } : {}),
      ...(!data.skillDirectorLocks?.shotList && !data.skillDirectorStaleStages.shotListEdited
        ? { shotList: "", shotListNotes: "" } : {}),
      lastRunReferenceTags: []
    } : {})
  };
}
