import { createContext, useCallback } from "react";
import { Lock, Palette, WandSparkles } from "lucide-react";
import { useConfirmation } from "./ConfirmationDialog.jsx";

export const DirectorConfirmationContext = createContext(null);

export function useDirectorConfirmation(nodesRef) {
  const [ask, confirmation] = useConfirmation();
  const askDirector = useCallback(async (nodeId, sections) => {
    const data = nodesRef.current.find(node => node.id === nodeId)?.data;
    if (!data) return null;
    const answer = await ask(sections ? {
      icon: WandSparkles, title: "Revise locked sections?", action: "Allow Once",
      message: "Allow Revision Notes to change these sections for this revision only. They’ll stay locked afterward.",
      children: <ul>{sections.map(name => <li key={name}><Lock size={14} aria-hidden="true" />{name}</li>)}</ul>
    } : {
      icon: Palette, title: "Refresh Style Direction?", secondary: "Keep Style", action: "Refresh Style",
      message: "This older scene has no style edit history. Keep the current text or refresh it from the Mood Board for the new Approach."
    });
    // A background update or project switch must not inherit an earlier approval.
    return nodesRef.current.find(node => node.id === nodeId)?.data === data ? answer : null;
  }, [ask, nodesRef]);
  return [askDirector, confirmation];
}
