import { describe, expect, it } from 'vitest';
import { SYSTEM_VOICE, chooseVoice, clampRate, nativeVoiceName, rankVoices, type VoiceInfo } from './voices';

describe('Android app voice names', () => {
  const n = (voiceURI: string) => nativeVoiceName({ name: 'English United States', lang: 'en-US', voiceURI, localService: true, default: false });
  it('shows the short voice code so each engine voice can be told apart', () => {
    expect(n('en-us-x-tpf-local')).toBe('English United States · tpf');
    expect(n('en-us-x-sfg-network')).toBe('English United States · sfg');
    expect(n('en-US-language')).toBe('English United States · standard');
  });
});

const v = (name: string, lang = 'en-US', localService = true, def = false): VoiceInfo => ({ name, lang, voiceURI: name, localService, default: def });

describe('voice choice', () => {
  const voices = [
    v('Fred', 'en-US', true, true),
    v('Microsoft Aria Online (Natural) - English (United States)', 'en-US', false),
    v('Google US English', 'en-US', false),
    v('English United States', 'en_US', true),
    v('Samantha (Enhanced)', 'en-US', true),
    v('Thomas', 'fr-FR', true, true),
    v('Zarvox', 'en-US', true),
  ];

  it('puts natural on-device voices first and novelty voices last, English only', () => {
    const r = rankVoices(voices).map((x) => x.name);
    expect(r[0]).toBe('Samantha (Enhanced)');
    expect(r).not.toContain('Thomas');
    expect(r[r.length - 1]).toBe('Zarvox');
  });

  it("uses the grown-up's pick when the device still has it", () => {
    expect(chooseVoice(voices, 'Google US English')?.name).toBe('Google US English');
    expect(chooseVoice(voices, 'gone')?.name).toBe('Samantha (Enhanced)');
    expect(chooseVoice([], null)).toBeNull();
    expect(chooseVoice(voices, SYSTEM_VOICE)).toBeNull();
  });

  it('prefers the US entry when Android lists one voice per locale', () => {
    const android = [v('English United Kingdom', 'en-GB'), v('English United States', 'en-US'), v('English India', 'en-IN')];
    expect(rankVoices(android)[0].name).toBe('English United States');
  });

  it('keeps the speed in a sensible range', () => {
    expect(clampRate(2)).toBe(1.15);
    expect(clampRate(0.1)).toBe(0.6);
    expect(clampRate('x')).toBe(0.9);
  });
});
