import { AVATAR_COLORS, AVATARS, MAX_AGE, MAX_NAME, MIN_AGE, ageOf, type ProfileError, type ProfileInput } from './profiles';
import './profile-setup.css';
import { Avatar } from './Avatar';
import { speak } from './audio';

// Name, birth year, animal, and color. Shared by first-run setup and the parent area.

export const PROFILE_ERRORS: Record<ProfileError, string> = {
  'name-empty': 'Type a name.',
  'name-long': `Keep the name under ${MAX_NAME + 1} letters.`,
  'name-taken': 'Another kid already has that name.',
  'year-range': `Ages ${MIN_AGE} to ${MAX_AGE} only.`,
  avatar: 'Pick an animal.',
  color: 'Pick a color.',
};

export function ProfileForm({
  form,
  errors,
  year,
  onChange,
  onSubmit,
}: {
  form: ProfileInput;
  errors: ProfileError[];
  year: number;
  onChange: (patch: Partial<ProfileInput>) => void;
  onSubmit?: () => void;
}) {
  const patch = onChange;
  const age = ageOf(form, year);
  return (
    <>
      <label className="setup-field">
        <span>Name</span>
        <input
          value={form.name}
          maxLength={MAX_NAME + 5}
          autoComplete="off"
          onChange={(e) => patch({ name: e.target.value })}
          onKeyDown={(e) => e.key === 'Enter' && onSubmit?.()}
        />
      </label>

      <div className="setup-field">
        <span>Say it like</span>
        <div className="setup-say">
          <input
            value={form.sayName ?? ''}
            maxLength={40}
            autoComplete="off"
            placeholder="Optional"
            aria-label="Say it like"
            onChange={(e) => patch({ sayName: e.target.value })}
          />
          <button
            type="button"
            className="pill"
            aria-label="Hear the name"
            disabled={!(form.sayName?.trim() || form.name.trim())}
            onClick={() => void speak(form.sayName?.trim() || form.name.trim(), undefined, { force: true })}
          >
            🔊
          </button>
        </div>
        <small>If the voice says the name wrong, spell it the way it sounds (for example Shawn for Sean). Tap 🔊 to check.</small>
      </div>

      <div className="setup-field">
        <span>Born in</span>
        <div className="setup-stepper">
          <button
            type="button"
            aria-label="Earlier year"
            disabled={age >= MAX_AGE}
            onClick={() => patch({ birthYear: form.birthYear - 1 })}
          >
            −
          </button>
          <strong>
            {form.birthYear} <small>(age {age})</small>
          </strong>
          <button
            type="button"
            aria-label="Later year"
            disabled={age <= MIN_AGE}
            onClick={() => patch({ birthYear: form.birthYear + 1 })}
          >
            +
          </button>
        </div>
      </div>

      <div className="setup-field">
        <span>Animal</span>
        <div className="setup-grid" role="radiogroup" aria-label="Animal">
          {AVATARS.map((a) => (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={form.avatar === a}
              className="setup-avatar"
              style={form.avatar === a ? { background: form.color } : undefined}
              onClick={() => patch({ avatar: a })}
              aria-label={a === 'axolotl' ? 'Axolotl' : a}
            >
              <Avatar value={a} />
            </button>
          ))}
        </div>
      </div>

      <div className="setup-field">
        <span>Color</span>
        <div className="setup-grid" role="radiogroup" aria-label="Color">
          {AVATAR_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={form.color === c}
              aria-label={c}
              className="setup-swatch"
              style={{ background: c }}
              onClick={() => patch({ color: c })}
            />
          ))}
        </div>
      </div>

      {errors.length > 0 && (
        <ul className="setup-errors">
          {errors.map((e) => (
            <li key={e}>{PROFILE_ERRORS[e]}</li>
          ))}
        </ul>
      )}
    </>
  );
}
