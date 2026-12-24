import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDismissButton, pressDialogButton, showDialog, useDialogStore } from './dialogStore';

const queue = () => useDialogStore.getState().queue;

describe('dialogStore', () => {
  beforeEach(() => useDialogStore.setState({ queue: [] }));

  it('düğme verilmezse "Tamam" ve bilgi tonu kullanır', () => {
    showDialog({ title: 'Başlık' });

    expect(queue()[0]!.buttons).toEqual([{ text: 'Tamam' }]);
    expect(queue()[0]!.tone).toBe('info');
  });

  it('yıkıcı düğme varsa tehlike tonu seçer', () => {
    showDialog({ title: 'Sil', buttons: [{ text: 'Sil', style: 'destructive' }] });

    expect(queue()[0]!.tone).toBe('danger');
  });

  it('düğme işini bir kez çalıştırır ve sıradakini korur', () => {
    const onPress = vi.fn(() => showDialog({ title: 'İkinci' }));
    showDialog({ title: 'Birinci', buttons: [{ text: 'Tamam', onPress }] });
    const first = queue()[0]!;

    pressDialogButton(first.id, first.buttons[0]);
    pressDialogButton(first.id, first.buttons[0]);

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(queue().map((d) => d.title)).toEqual(['İkinci']);
  });

  it('geri tuşu vazgeç ya da tek düğmeyi seçer', () => {
    const cancel = { text: 'Vazgeç', style: 'cancel' as const };

    expect(getDismissButton([{ text: 'Sil' }, cancel])).toBe(cancel);
    expect(getDismissButton([{ text: 'Tamam' }])?.text).toBe('Tamam');
    expect(getDismissButton([{ text: 'A' }, { text: 'B' }])).toBeUndefined();
  });
});
