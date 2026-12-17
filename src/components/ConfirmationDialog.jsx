import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleHelp, CircleAlert, Trash2, Undo2, Unlink, FileOutput } from "lucide-react";

const icons = { remove: Unlink, delete: Trash2, restore: Undo2, warning: CircleAlert, export: FileOutput };

export const releasePsd = { kind: "export", title: "Release PSD export?", action: "Release",
  message: "Check your chosen destination first. Releasing this request lets you export again." };
export const releaseSeparation = { kind: "warning", title: "Release separation request?", action: "Release",
  message: "Check provider history first. The provider may still finish and charge this request. Releasing it does not start a new generation." };

// Only an explicit primary click approves. Director also distinguishes a
// secondary choice (false) from Escape, outside click or unmount (null).
export function useConfirmation(scope) {
  const pending = useRef(null);
  const [question, setQuestion] = useState(null);
  const ask = useCallback(options => {
    if (pending.current) return Promise.resolve(null);
    return new Promise(resolve => {
      pending.current = resolve;
      setQuestion(options);
    });
  }, []);
  useLayoutEffect(() => {
    setQuestion(null);
    return () => {
      pending.current?.(null);
      pending.current = null;
    };
  }, [scope]);
  function decide(answer) {
    const resolve = pending.current;
    pending.current = null;
    setQuestion(null);
    resolve?.(answer);
  }
  return [ask, question && <ConfirmationDialog {...question} decide={decide} />];
}

function ConfirmationDialog({ title, message, action, secondary = "Cancel", kind, icon: Icon = icons[kind] || CircleHelp, children, decide: resolve }) {
  const ref = useRef(null);
  const id = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const stop = event => event.stopPropagation();
  const decide = answer => {
    // Canvas switching checks for open dialogs before it runs.
    ref.current.close();
    resolve(answer);
  };
  return createPortal(
    <dialog ref={ref} className="newt-confirmation" role="alertdialog" aria-modal="true"
      aria-labelledby={id} aria-describedby={id + "-details"}
      onCancel={event => { event.preventDefault(); stop(event); decide(null); }}
      onKeyDown={stop} onKeyUp={stop} onPointerDown={stop} onPointerUp={stop} onDoubleClick={stop} onWheel={stop} onContextMenu={stop}
      onClick={event => { stop(event); if (event.target === event.currentTarget) decide(null); }}>
      <div className="newt-confirmation-body">
        <h2 id={id}><Icon size={17} aria-hidden="true" />{title}</h2>
        <div id={id + "-details"}><p>{message}</p>{children}</div>
        <div className="newt-confirmation-actions">
          <button type="button" onClick={() => decide(false)}>{secondary}</button>
          <button type="button" className="primary" onClick={() => decide(true)}>{action}</button>
        </div>
      </div>
    </dialog>, document.body
  );
}
