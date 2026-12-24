/**
 * Uygulama içi onay / bilgi pencerelerinin kuyruğu.
 * Görünümü `components/ui/DialogHost` çizer; ekranlar yalnızca `showDialog` çağırır.
 */

import { create } from 'zustand';

export type DialogTone = 'info' | 'success' | 'danger';

export interface DialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

export interface DialogOptions {
  title: string;
  message?: string;
  /** Verilmezse tek "Tamam" düğmesi gösterilir. */
  buttons?: DialogButton[];
  /** Verilmezse yıkıcı düğme varsa 'danger', yoksa 'info'. */
  tone?: DialogTone;
}

export interface DialogRequest {
  id: number;
  title: string;
  message?: string;
  buttons: DialogButton[];
  tone: DialogTone;
}

export const useDialogStore = create<{ queue: DialogRequest[] }>(() => ({ queue: [] }));

let nextId = 1;

export function showDialog({ title, message, buttons, tone }: DialogOptions): void {
  const resolved = buttons?.length ? buttons : [{ text: 'Tamam' }];
  const request: DialogRequest = {
    id: nextId++,
    title,
    message,
    buttons: resolved,
    tone: tone ?? (resolved.some((b) => b.style === 'destructive') ? 'danger' : 'info'),
  };
  useDialogStore.setState((state) => ({ queue: [...state.queue, request] }));
}

/** Pencereyi kapatıp düğmenin işini çalıştırır. Çift dokunuşta iş bir kez çalışır. */
export function pressDialogButton(id: number, button?: DialogButton): void {
  const { queue } = useDialogStore.getState();
  if (!queue.some((d) => d.id === id)) return;
  useDialogStore.setState({ queue: queue.filter((d) => d.id !== id) });
  button?.onPress?.();
}

/** Geri tuşu: "Vazgeç" düğmesi, yoksa tek düğme; birden çok seçenek varsa hiçbiri. */
export function getDismissButton(buttons: DialogButton[]): DialogButton | undefined {
  return buttons.find((b) => b.style === 'cancel') ?? (buttons.length === 1 ? buttons[0] : undefined);
}
