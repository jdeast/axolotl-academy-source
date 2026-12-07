import { EASY_YEARS, WINS_TO_OPEN } from '../levels';
import { ageOf, setShowEasy, showsEasyFor } from '../profiles';
import type { ModuleManifest, Profile } from '../types';

// Too-easy things for one child (grown-up area): activities hidden because she has outgrown them, and modules
// hiding their easiest levels (platform/levels.ts). Each switch turns that module's showEasy on.

/** Modules with something hidden as too easy at this age. */
export function easyThings(modules: ModuleManifest[], age: number) {
  const playable = modules.filter((m) => m.load && m.minAge <= age);
  return {
    outgrown: playable.filter((m) => m.outgrownAt !== undefined && age >= m.outgrownAt),
    levels: playable.filter((m) => m.easyLevels && age >= m.easyLevels.from && !(m.outgrownAt !== undefined && age >= m.outgrownAt)),
  };
}

export function EasyThings({ profile, modules, onChange, onBack }: { profile: Profile; modules: ModuleManifest[]; onChange: (p: Profile) => void; onBack: () => void }) {
  const age = ageOf(profile, new Date().getFullYear());
  const { outgrown, levels } = easyThings(modules, age);
  const row = (m: ModuleManifest, note: string) => (
    <label key={m.id} className="parent-toggle">
      <span className="parent-toggle-icon" aria-hidden>
        {m.icon}
      </span>
      <span className="parent-toggle-text">
        {m.title}
        <small>{note}</small>
      </span>
      <input type="checkbox" className="switch" checked={showsEasyFor(profile, m.id)} onChange={(e) => onChange(setShowEasy(profile, m.id, e.target.checked))} />
    </label>
  );

  return (
    <main className="screen parent">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack}>
          ← Back
        </button>
        <h1>🙈 Too-easy things</h1>
        <span />
      </header>

      <section className="parent-card">
        <p className="parent-help">
          Harder levels open by age, or early: winning the hardest open level {WINS_TO_OPEN} times opens the next one
          (it shows a ✨). Levels made for children {EASY_YEARS} or more years younger than {profile.name} are hidden, and
          so are activities {profile.name} has outgrown. Switch one on to show its easy parts again.
        </p>
        {!outgrown.length && !levels.length && <p className="parent-help">Nothing is hidden for {profile.name} yet.</p>}
      </section>

      {outgrown.length > 0 && (
        <section className="parent-card">
          <h2>Outgrown activities</h2>
          {outgrown.map((m) => row(m, `Too easy from age ${m.outgrownAt}. Switch on to put it back on the home screen, easy levels included.`))}
        </section>
      )}

      {levels.length > 0 && (
        <section className="parent-card">
          <h2>Easy levels</h2>
          {levels.map((m) => row(m, `${m.easyLevels!.what}. Switch on to show them again.`))}
        </section>
      )}
    </main>
  );
}
