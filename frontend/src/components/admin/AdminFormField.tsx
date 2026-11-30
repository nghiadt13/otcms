import type { ReactNode } from "react";
import { FieldError } from "@/components/admin/FieldError";
import { Label } from "@/components/ui/label";

export function AdminFormField({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  /** Lỗi của ô này, hiện ngay dưới ô nhập. */
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <FieldError message={error} id={error ? `${id}-error` : undefined} />
    </div>
  );
}
