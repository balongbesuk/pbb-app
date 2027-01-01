"use client";

import { useCallback, useRef, useState } from "react";
import { CheckCircle2, AlertTriangle, Info } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

type Kind = "confirm" | "success" | "error" | "info";
type State = {
  kind: Kind;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  danger?: boolean;
} | null;

/** Dialog aplikasi pengganti confirm()/alert() bawaan browser. */
export function useAppDialog(container?: HTMLElement | null) {
  const [state, setState] = useState<State>(null);
  const resolveRef = useRef<((v: boolean) => void) | null>(null);

  const close = useCallback((value: boolean) => {
    setState(null);
    resolveRef.current?.(value);
    resolveRef.current = null;
  }, []);

  const confirm = useCallback(
    (opts: { title: string; description?: React.ReactNode; confirmLabel?: string; danger?: boolean }) =>
      new Promise<boolean>((resolve) => {
        resolveRef.current = resolve;
        setState({ kind: "confirm", ...opts });
      }),
    []
  );

  const notify = useCallback(
    (kind: Exclude<Kind, "confirm">, title: string, description?: React.ReactNode) =>
      new Promise<boolean>((resolve) => {
        resolveRef.current = resolve;
        setState({ kind, title, description });
      }),
    []
  );

  const Icon = state?.kind === "success" ? CheckCircle2 : state?.kind === "info" ? Info : AlertTriangle;
  const tone =
    state?.kind === "success"
      ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30"
      : state?.danger || state?.kind === "error"
        ? "bg-rose-50 text-rose-600 dark:bg-rose-950/30"
        : "bg-amber-50 text-amber-600 dark:bg-amber-950/30";

  const dialog = (
    <Dialog open={!!state} onOpenChange={(open) => !open && close(false)}>
      <DialogContent container={container} className="overflow-hidden rounded-3xl border-none p-0 shadow-2xl sm:max-w-[400px]" showCloseButton={false}>
        <div className="flex flex-col items-center gap-4 px-6 pt-8 pb-2 text-center">
          <div className={`flex h-14 w-14 items-center justify-center rounded-2xl ${tone}`}>
            <Icon className="h-7 w-7" />
          </div>
          <DialogHeader className="space-y-2 text-center">
            <DialogTitle className="text-lg font-bold">{state?.title}</DialogTitle>
            {state?.description ? (
              <DialogDescription className="text-sm leading-relaxed whitespace-pre-line">{state.description}</DialogDescription>
            ) : null}
          </DialogHeader>
        </div>
        <div className="flex flex-col-reverse gap-3 px-6 py-6 sm:flex-row sm:justify-center">
          {state?.kind === "confirm" && (
            <Button variant="outline" onClick={() => close(false)} className="h-11 flex-1 rounded-xl font-bold">
              Batal
            </Button>
          )}
          <Button
            variant={state?.danger ? "destructive" : "default"}
            onClick={() => close(true)}
            className="h-11 flex-1 rounded-xl font-bold"
            autoFocus
          >
            {state?.kind === "confirm" ? state.confirmLabel || "Ya, Lanjutkan" : "OK"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  return { dialog, confirm, notify };
}
