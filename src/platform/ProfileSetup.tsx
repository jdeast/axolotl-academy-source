import { useState } from 'react';
import { ProfileForm } from './ProfileForm';
import { makeProfile, newProfileId, suggestInput, validateProfile, type ProfileError, type ProfileInput } from './profiles';
import type { Profile } from './types';
import { Avatar } from './Avatar';

// First-run setup, filled in by a parent. Later edits happen in the parent area.

export function ProfileSetup({ onDone }: { onDone: (profiles: Profile[]) => void }) {
  const year = new Date().getFullYear();
  const [added, setAdded] = useState<Profile[]>([]);
  const [form, setForm] = useState<ProfileInput>(() => suggestInput([], year));
  const [errors, setErrors] = useState<ProfileError[]>([]);
  const patch = (p: Partial<ProfileInput>) => {
    setForm((f) => ({ ...f, ...p }));
    setErrors([]);
  };

  const add = () => {
    const errs = validateProfile(form, added, year);
    if (errs.length) return setErrors(errs);
    const next = [...added, makeProfile(form, newProfileId())];
    setAdded(next);
    setForm(suggestInput(next, year));
  };

  const canFinish = added.length > 0 && !form.name.trim();

  return (
    <main className="screen setup">
      <h1>Who learns here?</h1>
      <p className="setup-lead">Add each kid. Only first names, nothing leaves this device.</p>

      {added.length > 0 && (
        <div className="setup-added">
          {added.map((p) => (
            <span key={p.id} className="setup-chip" style={{ background: p.color }}>
              <Avatar value={p.avatar} /> {p.name}
            </span>
          ))}
        </div>
      )}

      <section className="setup-card">
        <ProfileForm form={form} errors={errors} year={year} onChange={patch} onSubmit={add} />

        <button type="button" className="pill" onClick={add}>
          ＋ Add {form.name.trim() || 'kid'}
        </button>
      </section>

      <button type="button" className="pill big" disabled={!canFinish} onClick={() => onDone(added)}>
        Done ✓
      </button>
      {added.length > 0 && form.name.trim() && <p className="setup-lead">Add or clear the name to finish.</p>}
    </main>
  );
}
