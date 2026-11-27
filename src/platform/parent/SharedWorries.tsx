import { useEffect, useState } from 'react';
import { scopedStore } from '../storage';

// Worry critters from a child under 8 (C-08): there is no worry time at that age, so the grown-up sees them here,
// talks about them, and marks them talked about. From 8 they stay private until worry time.

interface Worry {
  id: string;
  ts: number;
  pictureKey: string;
  voiceKey?: string;
  text?: string;
  sorted?: string;
}

const KEY = 'worries';

export function SharedWorries({ profileId, name, age }: { profileId: string; name: string; age: number }) {
  const store = scopedStore(`profile:${profileId}:calm-cove`);
  const [worries, setWorries] = useState<Worry[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    if (age >= 8) return;
    let live = true;
    const made: string[] = [];
    void (async () => {
      const raw = await store.get<Worry[]>(KEY, []);
      const list = (Array.isArray(raw) ? raw : []).filter((w) => w && !w.sorted);
      const out: Record<string, string> = {};
      for (const w of list) {
        for (const k of [w.pictureKey, w.voiceKey]) {
          if (!k) continue;
          const b = await store.getBlob(k);
          if (b) made.push((out[k] = URL.createObjectURL(b)));
        }
      }
      if (!live) return;
      setWorries(list);
      setUrls(out);
    })();
    return () => {
      live = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [profileId, age]); // eslint-disable-line react-hooks/exhaustive-deps

  if (age >= 8 || !worries.length) return null;

  const done = async (id: string) => {
    const raw = await store.get<Worry[]>(KEY, []);
    await store.set(KEY, (Array.isArray(raw) ? raw : []).filter((w) => w.id !== id));
    setWorries((ws) => ws.filter((w) => w.id !== id));
  };

  return (
    <div className="parent-worries">
      <p className="parent-help">
        {name} put {worries.length === 1 ? 'a worry' : `${worries.length} worries`} in the worry jar. Listen, then talk
        about it together.
      </p>
      {worries.map((w) => (
        <div key={w.id} className="parent-row">
          {urls[w.pictureKey] && <img src={urls[w.pictureKey]} alt="Worry critter" className="parent-worry-pic" />}
          {w.voiceKey && urls[w.voiceKey] && <audio controls src={urls[w.voiceKey]} />}
          {w.text && <span>“{w.text}”</span>}
          <button type="button" className="pill dark" onClick={() => void done(w.id)}>
            Talked about it ✓
          </button>
        </div>
      ))}
    </div>
  );
}
