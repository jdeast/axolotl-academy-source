import { useEffect, useState } from 'react';
import { askGemini, loadTutorSettings, saveTutorSettings, type TutorSettings } from '../tutor';
import { DEFAULT_TUTOR } from '../tutorLogic';

// Grown-up area: the online helper (X-05). Off by default. When on, a "Why?" button after a missed question asks
// Google Gemini for a short kid-level explanation, using the grown-up's own free API key.

export function TutorSettingsCard() {
  const [s, setS] = useState<TutorSettings>(DEFAULT_TUTOR);
  const [draft, setDraft] = useState('');
  const [test, setTest] = useState<string | null>(null);

  useEffect(() => {
    void loadTutorSettings().then((x) => {
      setS(x);
      setDraft(x.key);
    });
  }, []);

  const save = async (next: TutorSettings) => {
    setS(next);
    await saveTutorSettings(next);
  };

  const runTest = async () => {
    await save({ ...s, key: draft });
    setTest('Asking…');
    const r = await askGemini({ subject: 'math', question: '7 × 8', answer: '56', given: '54', hint: '7 × 4 is 28. Double it.', age: 9 });
    setTest('error' in r ? `Did not work: ${r.error}` : `Works. Pip says: “${r.text}”`);
  };

  return (
    <section className="parent-card">
      <h2>Online helper</h2>
      <label className="parent-toggle">
        <span className="parent-toggle-icon" aria-hidden>
          🤔
        </span>
        <span className="parent-toggle-text">
          “Why?” explanations
          <small>After a missed question, a Why? button asks Google Gemini to explain it in kid words. Without internet, or when off, it shows the built-in hint.</small>
        </span>
        <input type="checkbox" className="switch" checked={s.enabled} onChange={(e) => void save({ ...s, key: draft, enabled: e.target.checked })} />
      </label>
      <label className="parent-voice-row">
        <span>Gemini API key</span>
        <input type="password" autoComplete="off" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => void save({ ...s, key: draft })} placeholder="Paste key" />
      </label>
      <button type="button" className="pill dark" onClick={() => void runTest()} disabled={!draft.trim()}>
        ▶ Test
      </button>
      {test && <p className="parent-help">{test}</p>}
      <p className="parent-help">
        Get a free key at aistudio.google.com → Get API key (no card needed). The key stays on this tablet and is left out of backups. What is sent: the
        question, the right answer, her answer, and her age. Never her name. On Google’s free tier, Google may use what is
        sent to improve its products, and the free tier allows a limited number of questions a day; answers are saved on
        the tablet so a repeated question costs nothing.
      </p>
    </section>
  );
}
