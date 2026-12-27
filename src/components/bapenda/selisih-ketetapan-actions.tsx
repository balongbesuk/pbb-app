"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  abaikanSelisihKetetapan,
  samakanSelisihKetetapan,
} from "@/app/actions/bapenda-selisih-actions";

export function SelisihKetetapanActions({
  id,
  bisaSamakan,
  alasanTidakBisaSamakan,
}: {
  id: string;
  bisaSamakan: boolean;
  alasanTidakBisaSamakan: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmSamakan, setConfirmSamakan] = useState(false);

  const run = (action: (id: string) => Promise<{ success: boolean; message: string }>) => {
    startTransition(async () => {
      const result = await action(id);
      if (result.success) {
        toast.success(result.message);
        router.refresh();
      } else {
        toast.error(result.message);
      }
      setConfirmSamakan(false);
    });
  };

  if (confirmSamakan) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium">Ubah ketetapan lokal ke nominal Bapenda?</span>
        <Button size="sm" disabled={pending} onClick={() => run(samakanSelisihKetetapan)}>
          Ya, samakan
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => setConfirmSamakan(false)}>
          Batal
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        className="gap-1.5"
        disabled={pending || !bisaSamakan}
        title={alasanTidakBisaSamakan ?? undefined}
        onClick={() => setConfirmSamakan(true)}
      >
        <Check className="h-3.5 w-3.5" />
        Samakan ke Bapenda
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="gap-1.5"
        disabled={pending}
        onClick={() => run(abaikanSelisihKetetapan)}
      >
        <X className="h-3.5 w-3.5" />
        Abaikan
      </Button>
    </div>
  );
}
