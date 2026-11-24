import { useRef, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Button } from "@/components/ui/button";

export function FormDialog({
  open,
  onOpenChange,
  titulo,
  descricao,
  onSubmit,
  children,
  submitLabel = "Salvar",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  titulo: string;
  descricao?: string;
  onSubmit: (form: FormData) => void | Promise<unknown>;
  children: ReactNode;
  submitLabel?: string;
}) {
  // Trava contra toque duplo: o ref bloqueia na hora, o state mostra o carregando.
  const enviandoRef = useRef(false);
  const [enviando, setEnviando] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display">{titulo}</DialogTitle>
          {descricao && <DialogDescription>{descricao}</DialogDescription>}
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (enviandoRef.current) return;
            enviandoRef.current = true;
            setEnviando(true);
            try {
              await onSubmit(new FormData(e.currentTarget));
            } finally {
              enviandoRef.current = false;
              setEnviando(false);
            }
          }}
        >
          {children}
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" className="rounded-full" disabled={enviando} aria-busy={enviando}>
              {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  titulo,
  descricao,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  titulo: string;
  descricao: string;
  onConfirm: () => void | Promise<unknown>;
}) {
  const enviandoRef = useRef(false);
  const [enviando, setEnviando] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display">{titulo}</AlertDialogTitle>
          <AlertDialogDescription>{descricao}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-full">Cancelar</AlertDialogCancel>
          <AlertDialogAction
            className="rounded-full"
            disabled={enviando}
            aria-busy={enviando}
            onClick={async (e) => {
              e.preventDefault();
              if (enviandoRef.current) return;
              enviandoRef.current = true;
              setEnviando(true);
              try {
                await onConfirm();
              } finally {
                enviandoRef.current = false;
                setEnviando(false);
                onOpenChange(false);
              }
            }}
          >
            {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Excluir
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function Campo({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{label}</label>
      {children}
    </div>
  );
}
