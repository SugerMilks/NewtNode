import React from "react";

// The active tool owns its request. Only the Image Editor node hosts background sessions.
export const EditorGeneration = React.createContext(null);

export function useEditorGeneration(running, status) {
  const session = React.useContext(EditorGeneration);
  const report = session?.report;
  React.useLayoutEffect(() => {
    if (!report) return;
    report({ running, status });
    return () => report(null);
  }, [report, running, status]);
  return Boolean(session?.background);
}
