import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { trialLog } from '../learning/log';
import { ProfileSetup } from './ProfileSetup';
import { AUDIO_KEY, audioApi, setMuted, setVoicePrefs, type AudioSettings } from './audio';
import { ParentArea } from './parent/ParentArea';
import { loadPinRecord, ParentGate, PinSetup } from './parent/ParentGate';
import { ImportBackup } from './parent/BackupCard';
import { Pip } from './pip/Pip';
import journeyData from '../../content/journey/journey.json';
import { JOURNEY_KEY, advance, normalizeJourney, type JourneyData, type JourneyState } from './journey';
import { JourneyView } from './JourneyView';
import { ArcadeLimit, type LimitReason } from './ArcadeLimit';
import { TICK_MS, countedPlayMs, shouldWarn } from './economy';
import { loadProfiles, saveProfiles, spokenName, visibleModules } from './profiles';
import { setSafeToUpdate } from './pwa';
import { modules } from './registry';
import { applySkin, getSkin, skinApi } from './skins';
import { scopedStore, sharedScope } from './storage';
import { useEconomy } from './useEconomy';
import type { ModuleContext, ModuleManifest, Profile } from './types';
import { Avatar } from './Avatar';
import { loadTutorSettings, tutor } from './tutor';

const globalStore = scopedStore('global');

export function App() {
  /** null while loading from storage. */
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [muted, setMutedState] = useState(false);
  const [pipHop, setPipHop] = useState(0);
  /** Arcade closed before starting (home) or time ran out during play (overlay). */
  const [arcadeBlock, setArcadeBlock] = useState<LimitReason | null>(null);
  const [arcadeWarn, setArcadeWarn] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [active, setActive] = useState<ModuleManifest | null>(null);
  const economy = useEconomy(profile);
  const [journey, setJourney] = useState<JourneyState>({ steps: 0 });
  const [showJourney, setShowJourney] = useState(false);
  const profileStore = useMemo(() => (profile ? scopedStore(`profile:${profile.id}`) : null), [profile]);

  useEffect(() => {
    setJourney({ steps: 0 });
    setShowJourney(false);
    let live = true;
    void profileStore?.get<unknown>(JOURNEY_KEY, null).then((j) => live && setJourney(normalizeJourney(j)));
    return () => {
      live = false;
    };
  }, [profileStore]);
  const skin = getSkin(profile?.skinId);
  const skinCtx = useMemo(() => skinApi(skin), [skin]);

  useEffect(() => applySkin(skin), [skin]);

  // One store and one trial log per open module, so appends share a single queue across re-renders.
  const profileId = profile?.id;
  const moduleId = active?.id;
  const moduleData = useMemo(() => {
    if (!profileId || !moduleId) return null;
    const store = scopedStore(`profile:${profileId}:${moduleId}`);
    return { store, shared: scopedStore(sharedScope(moduleId)), log: trialLog(store) };
  }, [profileId, moduleId]);

  // Created once per launch so the module is not remounted when the shell re-renders.
  const Module = useMemo(() => (active?.load ? lazy(active.load) : null), [active]);

  useEffect(() => setSafeToUpdate(!active), [active]);

  // While an arcade game is open, book play time every TICK_MS and end it kindly when time is up. Only time she is
  // playing counts: not while the app is hidden or the screen is off, and not more than ARCADE_IDLE_MS after her last
  // touch (a game left open does not drain her minutes).
  useEffect(() => {
    if (!active?.arcade) return;
    let last = Date.now();
    let lastTouch = last;
    let warned = false;
    const count = () => {
      const now = Date.now();
      if (!document.hidden) economy.recordArcadePlay(countedPlayMs(last, now, lastTouch));
      last = now;
    };
    const touch = () => {
      count();
      lastTouch = Date.now();
    };
    const visibility = () => {
      if (document.hidden) count();
      else last = lastTouch = Date.now(); // back on screen: count from now
    };
    window.addEventListener('pointerdown', touch, true);
    window.addEventListener('keydown', touch, true);
    document.addEventListener('visibilitychange', visibility);
    const book = () => {
      count();
      const g = economy.arcadeGate();
      if (!g.open) setArcadeBlock(g.reason);
      else if (shouldWarn(g.remainingMs, warned)) {
        warned = true;
        setArcadeWarn(true);
        setTimeout(() => setArcadeWarn(false), 6000);
      }
    };
    const t = setInterval(book, TICK_MS);
    return () => {
      clearInterval(t);
      window.removeEventListener('pointerdown', touch, true);
      window.removeEventListener('keydown', touch, true);
      document.removeEventListener('visibilitychange', visibility);
      count();
    };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void loadProfiles(globalStore).then(setProfiles);
    void loadPinRecord().then((rec) => setHasPin(rec !== null));
    void globalStore.get<AudioSettings>(AUDIO_KEY, { muted: false }).then((a) => {
      setMuted(a.muted === true);
      setMutedState(a.muted === true);
      setVoicePrefs(a);
      void loadTutorSettings();
    });
  }, []);

  const updateMuted = (m: boolean) => {
    setMuted(m);
    setMutedState(m);
    void globalStore.get<AudioSettings>(AUDIO_KEY, { muted: false }).then((a) => globalStore.set<AudioSettings>(AUDIO_KEY, { ...a, muted: m }));
  };

  const updateProfiles = (ps: Profile[]) => {
    setProfiles(ps);
    void saveProfiles(globalStore, ps);
  };

  if (!profiles || hasPin === null) return <main className="screen" />;

  // First run: the parent sets a PIN, then adds kids.
  // First run: set a PIN, or (moving to a new device) restore a backup, which brings its PIN along.
  if (!hasPin)
    return (
      <PinSetup
        onDone={() => setHasPin(true)}
        extra={
          <div className="first-run-restore">
            <p className="pin-lead">Moving from another device?</p>
            <ImportBackup firstRun />
          </div>
        }
      />
    );

  if (profiles.length === 0) {
    return <ProfileSetup onDone={updateProfiles} />;
  }

  if (!profile) {
    return (
      <main className="screen center">
        <div className="corner">
          <ParentGate>
            {(close) => (
              <ParentArea
                profiles={profiles}
                modules={modules}
                muted={muted}
                onMutedChange={updateMuted}
                onProfilesChange={updateProfiles}
                onClose={close}
              />
            )}
          </ParentGate>
        </div>
        <h1>Who's playing?</h1>
        <div className="tiles picker">
          {profiles.map((p) => (
            <button key={p.id} className="tile" style={{ background: p.color }} onClick={() => setProfile(p)}>
              <Avatar className="tile-icon" value={p.avatar} />
              {p.name}
            </button>
          ))}
        </div>
      </main>
    );
  }

  if (active && Module && moduleData) {
    const ctx: ModuleContext = {
      profile,
      store: moduleData.store,
      shared: moduleData.shared,
      log: (t) => moduleData.log.append(t),
      settings: profile.moduleSettings[active.id] ?? {},
      skin: skinCtx,
      audio: audioApi,
      pearls: economy.balance,
      spend: (n, reason) => economy.spend(n, `${active.id}: ${reason}`),
      powerUps: economy.powerUps,
      spendPowerUp: () => economy.spendPowerUp(),
      award: (n, reason) => {
        // Pearls are for effort outside the arcade; a finished learning session also earns ticket minutes.
        if (active.category !== 'play') economy.award(n, `${active.id}: ${reason}`);
        if (active.category === 'learn') economy.sessionFinished();
        // Math practice that earned something also earns arcade power-ups.
        if (active.category === 'learn' && n > 0) economy.grantPowerUps(active.id);
        // A finished learn, read, or calm session moves Pip one step along the stream.
        setJourney((cur) => {
          const next = advance(cur, journeyData as JourneyData, active.category);
          if (next !== cur) void profileStore?.set(JOURNEY_KEY, next);
          return next;
        });
      },
      exit: () => setActive(null),
      tutor,
    };
    return (
      <>
        <Suspense fallback={<main className="screen center">Loading…</main>}>
          <Module ctx={ctx} />
        </Suspense>
        {arcadeWarn && (
          <div className="arcade-warn" role="status" aria-label="About a minute of arcade time left">
            🦎 ⏳
          </div>
        )}
        {arcadeBlock && (
          <ArcadeLimit
            overlay
            reason={arcadeBlock}
            name={spokenName(profile)}
            audio={audioApi}
            onHome={() => {
              setArcadeBlock(null);
              setActive(null);
            }}
          />
        )}
      </>
    );
  }

  if (arcadeBlock) {
    const reef = modules.find((m) => m.id === 'number-reef');
    return (
      <main className="screen center">
        <ArcadeLimit
          reason={arcadeBlock}
          name={spokenName(profile)}
          audio={audioApi}
          onHome={() => setArcadeBlock(null)}
          onLearn={
            reef?.load
              ? () => {
                  setArcadeBlock(null);
                  setActive(reef);
                }
              : undefined
          }
        />
      </main>
    );
  }

  const openModule = (m: ModuleManifest) => {
    if (m.arcade) {
      const g = economy.arcadeGate();
      if (!g.open) return setArcadeBlock(g.reason);
    }
    setActive(m);
  };

  if (showJourney) return <JourneyView state={journey} audio={audioApi} onBack={() => setShowJourney(false)} />;

  const visible = visibleModules(modules, profile, new Date().getFullYear());
  const greet = () => {
    setPipHop((h) => h + 1);
    void audioApi.speak(`Hi ${spokenName(profile)}!`);
  };

  return (
    <main className="screen">
      <header className="bar">
        <button className="pill" onClick={() => setProfile(null)}>
          ← <Avatar value={profile.avatar} /> {profile.name}
        </button>
        <span className="home-right">
          <button className="pill" onClick={() => setShowJourney(true)} aria-label="Pip's journey map">
            🗺️
          </button>
          <span className="pill" aria-label={`${economy.balance} pearls`}>
            🫧 {economy.balance}
          </span>
        </span>
      </header>
      <div className="tiles">
        {visible.map((m) => (
          <button key={m.id} className="tile" disabled={!m.load} onClick={() => openModule(m)}>
            <span className="tile-icon">{m.icon}</span>
            {m.title}
          </button>
        ))}
      </div>
      <div className="pip-stage home-pip">
        <Pip target={null} start={{ x: 0.5, y: 0.5 }} hop={pipHop} width={0.95} onTap={greet} label={`Pip says hi to ${profile.name}`} />
      </div>
    </main>
  );
}
