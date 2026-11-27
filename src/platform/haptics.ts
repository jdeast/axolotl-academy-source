import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import type { SfxId } from './sfx';

// A light buzz with the right-answer and finished sounds, only in the Android app (X-01). The web app has none.
const STYLE: Partial<Record<SfxId, ImpactStyle>> = { correct: ImpactStyle.Light, done: ImpactStyle.Medium };

export function buzz(id: SfxId) {
  const style = STYLE[id];
  if (!style || !Capacitor.isNativePlatform()) return;
  void Haptics.impact({ style }).catch(() => undefined);
}
