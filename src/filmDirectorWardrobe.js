import { characterOutputReference } from "./characterSheetLibrary.js";
import { filmDirectorEffectiveSignature } from "./filmDirectorStageLocks.js";

// Track the sheets actually delivered, not the preview tab or unused alternatives.
export function directorCharacterSignatures(data, url = characterOutputReference(data)?.url) {
  if (!url) return {};
  const videoUrl = characterOutputReference(data, { video: true })?.url;
  return {
    wardrobe: filmDirectorEffectiveSignature([url, videoUrl]),
    identity: filmDirectorEffectiveSignature([
      data.characterPortrait?.localUrl || data.characterPortrait?.url, data.characterBaseSheet?.url,
      data.characterPhysicalDetails, data.characterTraits, data.customCharacterTraits, data.nonHumanCharacter
    ])
  };
}

const garment = /\b(?:[\w-]*coat|outerwear|jacket|blazer|parka|hoodie|sweatshirt|cardigan|sweater|jumper|turtleneck|pullover|shirt|blouse|top|vest|dress|gown|skirt|trousers|pants|jeans|shorts|suit|uniform|jumpsuit|boot|shoe|heel|sneaker|sandal|belt|scarf|glove|hat|outfit|attire|costume|clothing|wardrobe)s?$/i;
const sheetOutfit = "the outfit from the selected character sheet";

// Only replace static wardrobe attributes in a generated, named inventory.
// Never run this on cuts, user text, quoted speech or the must-have actions.
export function directorWardrobeNotes(notes = "", tags = [], { bind = true } = {}) {
  if (!tags.length) return notes;
  notes = String(notes || "");
  const boundary = notes.search(/\bmust[-\s]*have\b/i);
  const ledger = boundary < 0 ? notes : notes.slice(0, boundary);
  const targets = new Map(tags.map(tag => [tag.toLowerCase(), tag]));
  const remaining = new Map(targets);
  const updated = ledger.replace(/"[^"]*"|“[^”]*”|(@[\w-]+)(\s*:\s*|\s+(?:retains|wears|wearing|keeps|is wearing|is in|in)\s+)([^@;.!?\n"“”]+)/gi,
    (match, name, prefix, attributes) => {
      if (!name || !targets.has(name.toLowerCase())) return match;
      if (attributes.includes(sheetOutfit)) remaining.delete(name.toLowerCase());
      const items = attributes.split(/,\s*/);
      let replaced = false;
      const kept = [];
      for (const item of items) {
        // Leave ambiguous prose (e.g. blocking or handling a garment) alone.
        if (!garment.test(item.trim()) || /\b(?:at|on|by|to|from|as|while|then|left|right|before|after|through|under|behind|over|holds?|hands?|takes?|removes?|puts?|opens?|walks?|moves?|turns?|carries|gives?|passes?|drops?|exits?|enters?)\b/i.test(item)) {
          kept.push(item);
          continue;
        }
        if (!replaced) kept.push(sheetOutfit);
        replaced = true;
      }
      if (!replaced) return match;
      remaining.delete(name.toLowerCase());
      return name + prefix + kept.join(", ").trimEnd() + attributes.match(/\s*$/)[0];
    });
  const extra = bind ? [...remaining.values()].map(tag => tag + ": " + sheetOutfit + ".") : [];
  if (!extra.length) return updated + notes.slice(ledger.length);
  const lead = updated.trimEnd() || "Continuity ledger:";
  const separator = /[.!?:;]$/.test(lead) ? " " : ". ";
  return lead + separator + extra.join(" ") + (boundary < 0 ? "" : "\n" + notes.slice(boundary));
}
