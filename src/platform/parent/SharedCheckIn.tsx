import { useEffect, useState } from 'react';
import feelings from '../../../content/calm/feelings.json';
import { scopedStore } from '../storage';

// The one Cove weather check-in a child chose to "show a grown-up" (C-03). Only the latest; no history.

interface CheckIn {
  feeling: string;
  size: string;
  spot: string | null;
  ts: number;
}

const KEY = 'shared-checkin';

export function SharedCheckIn({ profileId, name }: { profileId: string; name: string }) {
  const store = scopedStore(`profile:${profileId}:calm-cove`);
  const [c, setC] = useState<CheckIn | null>(null);

  useEffect(() => {
    let live = true;
    void store.get<CheckIn | null>(KEY, null).then((v) => live && setC(v && typeof v.feeling === 'string' ? v : null));
    return () => {
      live = false;
    };
  }, [profileId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!c) return null;
  const f = feelings.feelings.find((x) => x.id === c.feeling);
  return (
    <div className="parent-row">
      <span>
        {name} wanted you to see: <strong>{f?.face} a {c.size} {f?.name ?? c.feeling}</strong>
        {c.spot ? `, felt in the ${c.spot}` : ''} ({new Date(c.ts).toLocaleString()}).
      </span>
      <button
        type="button"
        className="pill dark"
        onClick={() => {
          void store.remove(KEY);
          setC(null);
        }}
      >
        Seen ✓
      </button>
    </div>
  );
}
