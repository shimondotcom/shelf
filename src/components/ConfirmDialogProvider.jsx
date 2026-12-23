import { createContext, useContext, useState, useCallback, useRef } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { t } from "@/i18n";

const ConfirmContext = createContext(null);

/**
 * App-wide confirmation dialog. Wrap the app once, then call the returned
 * `confirm(options)` from anywhere — it resolves to true/false.
 *
 *   const confirm = useConfirm();
 *   if (await confirm({ title: "Delete book?", confirmText: "Delete" })) { ... }
 */
export function ConfirmDialogProvider({ children }) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState({});
  const resolverRef = useRef(null);

  const confirm = useCallback((opts = {}) => {
    setOptions(opts);
    setOpen(true);
    return new Promise((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const handleResolve = (value) => {
    setOpen(false);
    resolverRef.current?.(value);
    resolverRef.current = null;
  };

  const {
    title = t("Are you sure?"),
    description,
    confirmText = t("Confirm"),
    cancelText = t("Cancel"),
    destructive = true,
  } = options;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AlertDialog open={open} onOpenChange={(v) => !v && handleResolve(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => handleResolve(false)}>{cancelText}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => handleResolve(true)}
              className={destructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
            >
              {confirmText}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used within ConfirmDialogProvider");
  return ctx;
}