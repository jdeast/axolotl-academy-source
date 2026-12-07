import { useState } from 'react';
import { ProfileForm } from '../ProfileForm';
import {
  ARCADE_MINUTES,
  ageOf,
  inputOf,
  isModuleEnabled,
  makeProfile,
  newProfileId,
  removeProfile,
  replaceProfile,
  setModuleEnabled,
  suggestInput,
  validateProfile,
  withInput,
  type ProfileError,
  type ProfileInput,
} from '../profiles';
import type { ArcadeMode, ModuleManifest, Profile } from '../types';
import { skinList } from '../skins';
import { BackupCard } from './BackupCard';
import { CalmGuide } from './CalmGuide';
import { ReadingCard } from './ReadingCard';
import { SoundRecorder } from './SoundRecorder';
import { TutorSettingsCard } from './TutorSettings';
import { VoiceSettings } from './VoiceSettings';
import { SharedCheckIn } from './SharedCheckIn';
import { SharedWorries } from './SharedWorries';
import { Dashboard } from './Dashboard';
import { EasyThings, easyThings } from './EasyThings';
import { PinSetup } from './ParentGate';
import './parent-area.css';
import { Avatar } from '../Avatar';

// Grown-up area, reached only through <ParentGate>. Edits are saved as they are made.

type View =
  | { kind: 'menu' }
  | { kind: 'pin' }
  | { kind: 'edit'; id: string }
  | { kind: 'add' }
  | { kind: 'learning'; id: string }
  | { kind: 'calm-guide' }
  | { kind: 'sounds' }
  | { kind: 'reading-card' };

interface Props {
  profiles: Profile[];
  modules: ModuleManifest[];
  muted: boolean;
  onMutedChange: (muted: boolean) => void;
  onProfilesChange: (profiles: Profile[]) => void;
  onClose: () => void;
}

export function ParentArea({ profiles, modules, muted, onMutedChange, onProfilesChange, onClose }: Props) {
  const [view, setView] = useState<View>({ kind: 'menu' });
  const [note, setNote] = useState<string>();
  const back = () => setView({ kind: 'menu' });

  if (view.kind === 'pin') {
    return (
      <div className="gate-overlay">
        <PinSetup
          onCancel={back}
          onDone={() => {
            back();
            setNote('PIN changed.');
          }}
        />
      </div>
    );
  }

  if (view.kind === 'add') {
    return (
      <div className="gate-overlay">
        <DetailsEditor
          title="Add a kid"
          initial={suggestInput(profiles, new Date().getFullYear())}
          others={profiles}
          onCancel={back}
          onSave={(input) => {
            onProfilesChange([...profiles, makeProfile(input, newProfileId())]);
            back();
          }}
        />
      </div>
    );
  }

  if (view.kind === 'sounds') {
    return (
      <div className="gate-overlay">
        <SoundRecorder onBack={back} />
      </div>
    );
  }

  if (view.kind === 'reading-card') {
    return (
      <div className="gate-overlay">
        <ReadingCard onBack={back} />
      </div>
    );
  }

  if (view.kind === 'calm-guide') {
    return (
      <div className="gate-overlay">
        <CalmGuide onBack={back} />
      </div>
    );
  }

  if (view.kind === 'learning') {
    const p = profiles.find((q) => q.id === view.id);
    if (p) {
      return (
        <div className="gate-overlay">
          <Dashboard profile={p} onBack={() => setView({ kind: 'edit', id: p.id })} />
        </div>
      );
    }
  }

  if (view.kind === 'edit') {
    const p = profiles.find((q) => q.id === view.id);
    if (p) {
      return (
        <div className="gate-overlay">
          <ProfileEditor
            profile={p}
            others={profiles.filter((q) => q.id !== p.id)}
            modules={modules}
            canRemove={profiles.length > 1}
            onChange={(next) => onProfilesChange(replaceProfile(profiles, next))}
            onLearning={() => setView({ kind: 'learning', id: p.id })}
            onRemove={() => {
              onProfilesChange(removeProfile(profiles, p.id));
              back();
            }}
            onBack={back}
          />
        </div>
      );
    }
  }

  return (
    <div className="gate-overlay">
      <main className="screen parent">
        <header className="bar">
          <h1>Grown-up area</h1>
          <button type="button" className="pill big" onClick={onClose}>
            Done
          </button>
        </header>
        {note && <p className="parent-note">{note}</p>}

        <section className="parent-card">
          <h2>Kids</h2>
          <div className="parent-kids">
            {profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                className="parent-kid"
                style={{ background: p.color }}
                onClick={() => setView({ kind: 'edit', id: p.id })}
              >
                <Avatar value={p.avatar} />
                {p.name}
              </button>
            ))}
            <button type="button" className="parent-kid add" onClick={() => setView({ kind: 'add' })}>
              ＋ Add
            </button>
          </div>
        </section>

        <section className="parent-card">
          <h2>Sound</h2>
          <label className="parent-toggle">
            <span className="parent-toggle-icon" aria-hidden>
              {muted ? '🔇' : '🔊'}
            </span>
            <span className="parent-toggle-text">
              Sounds and read-aloud
              <small>Off silences every sound effect and spoken prompt on this device.</small>
            </span>
            <input type="checkbox" className="switch" checked={!muted} onChange={(e) => onMutedChange(!e.target.checked)} />
          </label>
          <VoiceSettings />
        </section>

        <TutorSettingsCard />

        <section className="parent-card">
          <h2>Sound Shore</h2>
          <p className="parent-help">Letter sounds come built in. Listen to them, and record any in your own voice if you like.</p>
          <button type="button" className="pill dark" onClick={() => setView({ kind: 'sounds' })}>
            🎙️ Letter sounds
          </button>{' '}
          <button type="button" className="pill dark" onClick={() => setView({ kind: 'reading-card' })}>
            📖 Reading with her
          </button>
        </section>

        <section className="parent-card">
          <h2>Calm Cove</h2>
          <p className="parent-help">How the brave reef works, how to help at home, and when to talk to a pediatrician.</p>
          <button type="button" className="pill dark" onClick={() => setView({ kind: 'calm-guide' })}>
            📖 Parent guide
          </button>
        </section>

        <BackupCard />

        <section className="parent-card">
          <h2>Security</h2>
          <button type="button" className="pill dark" onClick={() => setView({ kind: 'pin' })}>
            Change PIN
          </button>
        </section>

        <p className="parent-help">
          This copy was built {new Date(__BUILD_TIME__).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. It
          updates itself when it is opened with internet.
        </p>
      </main>
    </div>
  );
}

function DetailsEditor({
  title,
  initial,
  others,
  saveLabel = 'Save',
  onSave,
  onCancel,
}: {
  title: string;
  initial: ProfileInput;
  others: Profile[];
  saveLabel?: string;
  onSave: (input: ProfileInput) => void;
  onCancel: () => void;
}) {
  const year = new Date().getFullYear();
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<ProfileError[]>([]);
  const save = () => {
    const errs = validateProfile(form, others, year);
    if (errs.length) return setErrors(errs);
    onSave(form);
  };
  return (
    <main className="screen parent">
      <header className="bar">
        <button type="button" className="pill" onClick={onCancel}>
          ← Back
        </button>
        <h1>{title}</h1>
        <span />
      </header>
      <section className="parent-card">
        <ProfileForm
          form={form}
          errors={errors}
          year={year}
          onChange={(p) => {
            setForm((f) => ({ ...f, ...p }));
            setErrors([]);
          }}
          onSubmit={save}
        />
        <button type="button" className="pill big" onClick={save}>
          {saveLabel}
        </button>
      </section>
    </main>
  );
}

const ARCADE_MODES: { mode: ArcadeMode; label: string; help: string }[] = [
  { mode: 'daily-minutes', label: 'Daily minutes', help: 'A fixed number of arcade minutes each day.' },
  { mode: 'tickets', label: 'Tickets', help: 'Each finished learning session adds arcade minutes, whatever the score. Unplayed minutes are saved for later days, up to the saving cap.' },
  { mode: 'free', label: 'Free', help: 'No arcade limit.' },
];

function ProfileEditor({
  profile,
  others,
  modules,
  canRemove,
  onChange,
  onRemove,
  onLearning,
  onBack,
}: {
  profile: Profile;
  others: Profile[];
  modules: ModuleManifest[];
  canRemove: boolean;
  onChange: (p: Profile) => void;
  onRemove: () => void;
  onLearning: () => void;
  onBack: () => void;
}) {
  const [editingDetails, setEditingDetails] = useState(false);
  const [showEasyThings, setShowEasyThings] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const age = ageOf(profile, new Date().getFullYear());
  const ids = modules.map((m) => m.id);
  const arcade = profile.arcade;
  const setArcade = (patch: Partial<typeof arcade>) => onChange({ ...profile, arcade: { ...arcade, ...patch } });

  if (showEasyThings) return <EasyThings profile={profile} modules={modules} onChange={onChange} onBack={() => setShowEasyThings(false)} />;
  const hidden = easyThings(modules, age);
  const hiddenCount = hidden.outgrown.length + hidden.levels.length;

  if (editingDetails) {
    return (
      <DetailsEditor
        title={`Edit ${profile.name}`}
        initial={inputOf(profile)}
        others={others}
        onCancel={() => setEditingDetails(false)}
        onSave={(input) => {
          onChange(withInput(profile, input));
          setEditingDetails(false);
        }}
      />
    );
  }

  return (
    <main className="screen parent">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack}>
          ← Back
        </button>
        <h1>
          <Avatar value={profile.avatar} /> {profile.name}
        </h1>
        <span />
      </header>

      <section className="parent-card">
        <div className="parent-row">
          <span>
            Age {age} (born {profile.birthYear})
          </span>
          <button type="button" className="pill dark" onClick={() => setEditingDetails(true)}>
            Edit details
          </button>
        </div>
        <div className="parent-row">
          <span>Number Reef progress, speed, and most-missed facts.</span>
          <button type="button" className="pill dark" onClick={onLearning}>
            📈 Learning report
          </button>
        </div>
        <div className="parent-row">
          <span>
            Levels open by age or by mastery. {hiddenCount ? `${hiddenCount} activities hide things too easy for ${profile.name}.` : 'Nothing is hidden as too easy yet.'}
          </span>
          <button type="button" className="pill dark" onClick={() => setShowEasyThings(true)}>
            🙈 Too-easy things
          </button>
        </div>
        <SharedCheckIn profileId={profile.id} name={profile.name} />
        <SharedWorries profileId={profile.id} name={profile.name} age={age} />
      </section>

      <section className="parent-card">
        <h2>Look</h2>
        <div className="parent-skins" role="radiogroup" aria-label="Skin">
          {skinList().map((sk) => (
            <button
              key={sk.id}
              type="button"
              role="radio"
              aria-checked={profile.skinId === sk.id}
              className="parent-skin"
              style={{ background: `linear-gradient(160deg, ${sk.palette.bg}, ${sk.palette['bg-2']})`, color: sk.palette['ink-on-bg'] }}
              onClick={() => onChange({ ...profile, skinId: sk.id })}
            >
              <span aria-hidden>{sk.mascot}</span>
              {sk.name}
              <i style={{ background: sk.palette.accent }} />
            </button>
          ))}
        </div>
      </section>

      <section className="parent-card">
        <h2>Activities</h2>
        <p className="parent-help">Turned-off activities disappear from {profile.name}'s home screen only.</p>
        {modules.map((m) => {
          const on = isModuleEnabled(profile, m.id);
          const tooYoung = m.minAge > age;
          const outgrown = m.outgrownAt !== undefined && age >= m.outgrownAt && !profile.moduleSettings[m.id]?.showEasy;
          return (
            <label key={m.id} className="parent-toggle">
              <span className="parent-toggle-icon" aria-hidden>
                {m.icon}
              </span>
              <span className="parent-toggle-text">
                {m.title}
                <small>
                  {tooYoung
                    ? `Hidden until age ${m.minAge}`
                    : outgrown
                      ? `Outgrown: hidden from age ${m.outgrownAt} (see Too-easy things)`
                      : m.load
                        ? `Age ${m.minAge}+`
                        : 'Coming later'}
                </small>
              </span>
              <input
                type="checkbox"
                className="switch"
                checked={on}
                onChange={(e) => onChange(setModuleEnabled(profile, m.id, e.target.checked, ids))}
              />
            </label>
          );
        })}
      </section>

      <section className="parent-card">
        <h2>Book library</h2>
        <label className="parent-toggle">
          <span className="parent-toggle-icon" aria-hidden>
            📚
          </span>
          <span className="parent-toggle-text">
            More books
            <small>
              Adds a More books shelf to the Reading Nook: free picture books and classics to download. Getting a book needs
              internet; reading it does not. Nothing about {profile.name} is sent.
            </small>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={profile.moduleSettings['reading-nook']?.downloads === true}
            onChange={(e) =>
              onChange({
                ...profile,
                moduleSettings: { ...profile.moduleSettings, 'reading-nook': { ...profile.moduleSettings['reading-nook'], downloads: e.target.checked } },
              })
            }
          />
        </label>
      </section>

      {age >= 8 && (
        <section className="parent-card">
          <h2>Worry time</h2>
          <p className="parent-help">
            A daily 10-minute slot to open the worry jar together. Nothing reminds {profile.name}; you start it. Avoid
            bedtime.
          </p>
          <div className="parent-row">
            <input
              type="time"
              className="parent-time"
              value={worryTimeValue(profile)}
              onChange={(e) => onChange(setWorryTime(profile, e.target.value))}
              aria-label="Worry time"
            />
            {worryTimeValue(profile) && (
              <button type="button" className="pill dark" onClick={() => onChange(setWorryTime(profile, ''))}>
                Clear
              </button>
            )}
          </div>
          {isLateWorry(profile) && <p className="setup-errors">That is late in the evening; worries can keep a child awake. An afternoon slot works better.</p>}
        </section>
      )}

      <section className="parent-card">
        <h2>Arcade</h2>
        <div className="parent-segments" role="radiogroup" aria-label="Arcade mode">
          {ARCADE_MODES.map(({ mode, label }) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={arcade.mode === mode}
              onClick={() => setArcade({ mode })}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="parent-help">{ARCADE_MODES.find((x) => x.mode === arcade.mode)!.help}</p>
        {arcade.mode === 'daily-minutes' && (
          <MinutesStepper label="Minutes per day" value={arcade.dailyMinutes} onChange={(n) => setArcade({ dailyMinutes: n })} />
        )}
        {arcade.mode === 'tickets' && (
          <>
            <MinutesStepper
              label="Minutes per finished session"
              value={arcade.ticketMinutes}
              onChange={(n) => setArcade({ ticketMinutes: n })}
            />
            <MinutesStepper label="Most played per day" value={arcade.dailyMinutes} onChange={(n) => setArcade({ dailyMinutes: n })} />
            <MinutesStepper label="Most saved up" value={arcade.bankMinutes} onChange={(n) => setArcade({ bankMinutes: n })} />
          </>
        )}
      </section>

      {canRemove && (
        <section className="parent-card">
          <h2>Remove</h2>
          {confirmRemove ? (
            <div className="parent-row">
              <span>Remove {profile.name} from this device? Their progress stays in storage but is hidden.</span>
              <button type="button" className="pill danger" onClick={onRemove}>
                Remove
              </button>
              <button type="button" className="pill dark" onClick={() => setConfirmRemove(false)}>
                Keep
              </button>
            </div>
          ) : (
            <button type="button" className="pill dark" onClick={() => setConfirmRemove(true)}>
              Remove {profile.name}…
            </button>
          )}
        </section>
      )}
    </main>
  );
}

function MinutesStepper({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const { min, max, step } = ARCADE_MINUTES;
  return (
    <div className="parent-row">
      <span>{label}</span>
      <div className="setup-stepper">
        <button type="button" aria-label={`${label}: fewer minutes`} disabled={value <= min} onClick={() => onChange(value - step)}>
          −
        </button>
        <strong>{value} min</strong>
        <button type="button" aria-label={`${label}: more minutes`} disabled={value >= max} onClick={() => onChange(value + step)}>
          +
        </button>
      </div>
    </div>
  );
}

// Worry time lives in moduleSettings['calm-cove'].worryTime as minutes after midnight (C-09).
const worryMinutes = (p: Profile): number | null => {
  const v = p.moduleSettings['calm-cove']?.worryTime;
  return typeof v === 'number' ? v : null;
};

function worryTimeValue(p: Profile): string {
  const m = worryMinutes(p);
  if (m === null) return '';
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function setWorryTime(p: Profile, hhmm: string): Profile {
  const { worryTime: _old, ...rest } = p.moduleSettings['calm-cove'] ?? {};
  const [h, m] = hhmm.split(':').map(Number);
  const cove = hhmm && Number.isFinite(h) && Number.isFinite(m) ? { ...rest, worryTime: h * 60 + m } : rest;
  return { ...p, moduleSettings: { ...p.moduleSettings, 'calm-cove': cove } };
}

const isLateWorry = (p: Profile) => (worryMinutes(p) ?? 0) >= 19 * 60;
