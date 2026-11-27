import { useEffect } from 'react';
import { Pip } from './pip/Pip';
import type { AudioApi } from './types';

// Pip's friendly "arcade time is done" screen. No guilt, no countdown to come back: it points at other things to do.

export type LimitReason = 'daily-used' | 'need-tickets';

const SAY: Record<LimitReason, string> = {
  'daily-used': 'That was fun! Arcade time is done for today. Want to draw, read, or visit my pond?',
  'need-tickets': 'Arcade time comes from finishing a Number Reef dive. Want to do one together?',
};

export function ArcadeLimit({
  reason,
  name,
  audio,
  onHome,
  onLearn,
  overlay,
}: {
  reason: LimitReason;
  name: string;
  audio: AudioApi;
  onHome: () => void;
  onLearn?: () => void;
  overlay?: boolean;
}) {
  useEffect(() => {
    void audio.speak(`${name}, ${SAY[reason]}`);
    return () => audio.stopSpeaking();
  }, [audio, name, reason]);

  return (
    <div className={overlay ? 'arcade-limit overlay' : 'arcade-limit'}>
      <div className="pip-stage arcade-pip">
        <Pip target={null} start={{ x: 0.5, y: 0.5 }} width={0.9} label="Pip" />
      </div>
      <p className="arcade-say">{SAY[reason]}</p>
      <div className="arcade-actions">
        {reason === 'need-tickets' && onLearn && (
          <button type="button" className="pill big" onClick={onLearn} aria-label="Do a Number Reef dive">
            🔢 ▶
          </button>
        )}
        <button type="button" className="pill big" onClick={onHome} aria-label="Home">
          🏠
        </button>
      </div>
    </div>
  );
}
