"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { notifyError, notifySuccess } from "@/lib/messages/notify";

/**
 * Hộp thoại một ô ghi chú dùng cho hai bước của luồng hoàn tiền: lễ tân gửi yêu cầu (ghi chú tùy chọn)
 * và admin từ chối (lý do bắt buộc). Thành công → toast `successText` rồi đóng.
 */
export function RefundNoteDialog({
  title,
  description,
  label,
  required,
  submitLabel,
  successText,
  submit,
  onClose,
  onDone,
}: {
  title: string;
  description: string;
  label: string;
  required: boolean;
  submitLabel: string;
  successText: string;
  submit: (note: string) => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
}) {
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const missing = required && note.trim() === "";

  async function send() {
    setPending(true);
    try {
      await submit(note);
      notifySuccess(successText);
      onDone();
    } catch (error) {
      notifyError(error);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="refund-note-field">{label}</Label>
          <Textarea
            id="refund-note-field"
            maxLength={500}
            value={note}
            disabled={pending}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Hủy
          </Button>
          <Button disabled={pending || missing} onClick={() => void send()}>
            {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
