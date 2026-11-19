import { useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// ─────────────────────────────────────────────────────────────────────────────
// Pengganti window.confirm / window.alert / window.prompt dengan dialog custom.
// Pakai: mount <ConfirmDialogHost /> SEKALI di App.tsx, lalu panggil dari mana
// saja (seperti toast dari sonner):
//
//   const ok = await confirmDialog({ title: "Hapus?", description: "..." });
//   await alertDialog({ title: "Info", description: "..." });
//   const val = await promptDialog({ title: "Input", placeholder: "..." });
//   // val === null artinya user membatalkan.
// ─────────────────────────────────────────────────────────────────────────────

export type ConfirmOptions = {
    title?: string;
    description?: string;
    confirmText?: string;
    cancelText?: string;
    destructive?: boolean;
};
export type AlertOptions = {
    title?: string;
    description?: string;
    okText?: string;
};
export type PromptOptions = ConfirmOptions & {
    placeholder?: string;
    defaultValue?: string;
    inputType?: string;
};

type DialogState =
    | { mode: "confirm"; opts: ConfirmOptions; resolve: (v: boolean) => void }
    | { mode: "alert"; opts: AlertOptions; resolve: () => void }
    | { mode: "prompt"; opts: PromptOptions; resolve: (v: string | null) => void };

let host: ((s: DialogState) => void) | null = null;

// Fallback ke dialog native bila host belum ter-mount (mestinya tidak terjadi).
export const confirmDialog = (opts: ConfirmOptions): Promise<boolean> =>
    host
        ? new Promise<boolean>((resolve) => host!({ mode: "confirm", opts, resolve }))
        : Promise.resolve(window.confirm(opts.description || opts.title || "Yakin?"));

export const alertDialog = (opts: AlertOptions): Promise<void> =>
    host
        ? new Promise<void>((resolve) => host!({ mode: "alert", opts, resolve }))
        : (window.alert(`${opts.title || ""}\n\n${opts.description || ""}`.trim()), Promise.resolve());

export const promptDialog = (opts: PromptOptions): Promise<string | null> =>
    host
        ? new Promise<string | null>((resolve) => host!({ mode: "prompt", opts, resolve }))
        : Promise.resolve(window.prompt(opts.description || opts.title || "", opts.defaultValue || ""));

export function ConfirmDialogHost() {
    const [state, setState] = useState<DialogState | null>(null);
    const [value, setValue] = useState("");

    host = (s) => {
        setValue(s.mode === "prompt" ? (s.opts as PromptOptions).defaultValue || "" : "");
        setState(s);
    };

    const close = () => setState(null);
    const cancel = () => {
        if (!state) return;
        if (state.mode === "confirm") state.resolve(false);
        else if (state.mode === "prompt") state.resolve(null);
        else state.resolve();
        close();
    };
    const ok = () => {
        if (!state) return;
        if (state.mode === "confirm") state.resolve(true);
        else if (state.mode === "prompt") state.resolve(value);
        else state.resolve();
        close();
    };

    const opts: any = state?.opts || {};

    return (
        <Dialog open={state !== null} onOpenChange={(o) => { if (!o) cancel(); }}>
            <DialogContent className="max-w-md rounded-2xl">
                <DialogHeader>
                    <DialogTitle className="text-lg font-black">
                        {opts.title || (state?.mode === "confirm" ? "Konfirmasi" : state?.mode === "prompt" ? "Masukkan Data" : "Pemberitahuan")}
                    </DialogTitle>
                    {opts.description && (
                        <DialogDescription className="whitespace-pre-line text-sm text-slate-600 select-text">
                            {opts.description}
                        </DialogDescription>
                    )}
                </DialogHeader>
                {state?.mode === "prompt" && (
                    <Input
                        autoFocus
                        type={(opts as PromptOptions).inputType || "text"}
                        placeholder={(opts as PromptOptions).placeholder || ""}
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") ok(); }}
                    />
                )}
                <DialogFooter className="flex gap-2 sm:gap-2">
                    {state?.mode !== "alert" && (
                        <Button variant="outline" onClick={cancel}>
                            {opts.cancelText || "Batal"}
                        </Button>
                    )}
                    <Button
                        variant={opts.destructive ? "destructive" : "default"}
                        onClick={ok}
                        autoFocus={state?.mode !== "prompt"}
                    >
                        {state?.mode === "alert" ? (opts as AlertOptions).okText || "OK" : opts.confirmText || (state?.mode === "prompt" ? "Simpan" : "Ya, Lanjutkan")}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
