import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { shownRungs, showsEasy, useLadderWins, type ShownRung } from '../../platform/levels';
import type { ModuleProps } from '../../platform/types';
import { COUNT_LADDER, fitsBoard, ghostByDefault, gridFor, dropSave, findSave, isHuge, layout, modeFor, putSave, readSaves, withAlways, type Saved } from './logic';
import { addPhoto, BOOK_PICTURES, bundledUrl, loadImage, PHOTOS_KEY, pictureUrl, PLACE_PICTURES } from './pictures';
import { StripTable } from './StripTable';
import { Table } from './Table';
import './puzzle-pool.css';

// Puzzle Pool (G-05): jigsaw puzzles from the Pip book pictures, photos of places, or the child's own photos. Pick a picture, pick how
// many pieces (shown as a little grid, no reading needed), and drag pieces to the board; each snaps in when it is
// close to its spot. No timer, no score. Every puzzle in progress is saved after each move,
// one for each picture and piece count. Bigger counts open by age,
// or after finishing three puzzles at the biggest open count (✨); counts far below her age are hidden.

const SAVES = 'saves';
/** The one puzzle older versions kept. */
const CURRENT = 'current';
const DONE = 'done';
const COUNT = 'count';

type View = { kind: 'pick' } | { kind: 'size'; picture: string } | { kind: 'play'; saved: Saved; fresh: boolean };

export default function PuzzlePool({ ctx }: ModuleProps) {
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const [view, setView] = useState<View>({ kind: 'pick' });
  const [saves, setSaves] = useState<Saved[] | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [lastCount, setLastCount] = useState<number | null>(null);
  const { wins, win } = useLadderWins(ctx.store);

  useEffect(() => {
    let live = true;
    void Promise.all([
      ctx.store.get<unknown>(SAVES, null),
      ctx.store.get<unknown>(CURRENT, null),
      ctx.store.get<string[]>(DONE, []),
      ctx.store.get<string[]>(PHOTOS_KEY, []),
      ctx.store.get<number | null>(COUNT, null),
    ]).then(([s, old, d, p, n]) => {
      if (!live) return;
      const all = readSaves(s, old);
      setSaves(all);
      if (old) void ctx.store.set(SAVES, all).then(() => ctx.store.remove(CURRENT));
      setDone(d);
      setPhotos(p);
      setLastCount(n);
    });
    return () => {
      live = false;
    };
  }, [ctx.store]);

  // Nothing can be started before the saves are read, so nothing can overwrite them.
  if (!saves) return <main className="screen center">⏳</main>;

  const keep = (next: Saved[]) => {
    setSaves(next);
    void ctx.store.set(SAVES, next);
  };

  if (view.kind === 'play') {
    return (
      <Play
        ctx={ctx}
        age={age}
        saved={view.saved}
        fresh={view.fresh}
        onSave={(s) => keep(putSave(saves, s))}
        onFinished={(s) => {
          win(s.count);
          keep(dropSave(saves, s));
          if (!done.includes(s.picture)) {
            const d = [...done, s.picture];
            setDone(d);
            void ctx.store.set(DONE, d);
          }
        }}
        onAgain={(picture) => setView({ kind: 'size', picture })}
        onPicker={() => setView({ kind: 'pick' })}
      />
    );
  }

  if (view.kind === 'size') {
    return (
      <SizePick
        ctx={ctx}
        counts={withAlways(
          shownRungs(COUNT_LADDER, age, wins ?? {}, showsEasy(ctx.settings)),
          PLACE_PICTURES.find((p) => p.id === view.picture)?.always,
        )}
        picture={view.picture}
        last={lastCount}
        saves={saves}
        onBack={() => setView({ kind: 'pick' })}
        onPick={(count, aspect) => {
          const going = findSave(saves, view.picture, count);
          if (going) return setView({ kind: 'play', saved: going, fresh: false });
          const { cols, rows } = gridFor(count, aspect);
          const n = cols * rows;
          const saved: Saved = {
            picture: view.picture,
            count,
            cols,
            rows,
            seed: Date.now() % 2147483647,
            placed: new Array(n).fill(false),
            pos: Array.from({ length: n }, () => [0, 0] as [number, number]),
          };
          setLastCount(count);
          void ctx.store.set(COUNT, count);
          setView({ kind: 'play', saved, fresh: true });
        }}
      />
    );
  }

  return (
    <Picker
      ctx={ctx}
      saves={saves}
      done={done}
      photos={photos}
      onPhotos={setPhotos}
      onResume={(s) => setView({ kind: 'play', saved: s, fresh: false })}
      onPick={(picture) => setView({ kind: 'size', picture })}
    />
  );
}

/** Object URLs for photo ids, revoked when the list changes or the screen closes. */
function usePhotoUrls(ctx: ModuleProps['ctx'], ids: string[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    const made: string[] = [];
    void Promise.all(ids.map(async (id) => [id, await pictureUrl(ctx.store, id)] as const)).then((pairs) => {
      const map: Record<string, string> = {};
      for (const [id, url] of pairs) {
        if (!url) continue;
        made.push(url);
        map[id] = url;
      }
      if (live) setUrls(map);
      else made.forEach((u) => URL.revokeObjectURL(u));
    });
    return () => {
      live = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [ctx.store, ids.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return urls;
}

function Picker({
  ctx,
  saves,
  done,
  photos,
  onPhotos,
  onResume,
  onPick,
}: {
  ctx: ModuleProps['ctx'];
  saves: Saved[];
  done: string[];
  photos: string[];
  onPhotos: (ids: string[]) => void;
  onResume: (s: Saved) => void;
  onPick: (picture: string) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const photoUrls = usePhotoUrls(ctx, [...new Set([...photos, ...saves.map((s) => s.picture).filter((id) => id.startsWith('photo:'))])]);
  const urlOf = (id: string) => (id.startsWith('photo:') ? photoUrls[id] : bundledUrl(id));

  const choose = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setFailed(false);
    try {
      const id = await addPhoto(ctx.store, f, Date.now(), saves.map((s) => s.picture));
      onPhotos(await ctx.store.get<string[]>(PHOTOS_KEY, []));
      onPick(id);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const tile = (id: string, url: string | undefined, label: string) =>
    url && (
      <button key={id} type="button" className="pp-tile" aria-label={label} onClick={() => onPick(id)}>
        <img src={url} alt="" loading="lazy" draggable={false} />
        {done.includes(id) && <span className="pp-star">⭐</span>}
      </button>
    );

  return (
    <main className="screen">
      <header className="bar">
        <button className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
        <span className="pill" aria-hidden="true">
          🧩
        </span>
      </header>
      <div className="pp-tiles">
        {saves.map((s) => {
          const url = urlOf(s.picture);
          const total = s.placed.length;
          const placed = s.placed.filter(Boolean).length;
          return (
            url && (
              <button key={`${s.picture} ${s.count}`} type="button" className="pp-tile pp-resume" aria-label={`Keep going, ${placed} of ${total} pieces`} onClick={() => onResume(s)}>
                <img src={url} alt="" draggable={false} />
                <span className="pp-badge">▶</span>
                <span className="pp-total">{total}</span>
                <span className="pp-progress" aria-hidden="true">
                  <span style={{ width: `${(100 * placed) / total}%` }} />
                </span>
              </button>
            )
          );
        })}
        <button type="button" className="pp-tile pp-camera" aria-label="Take a photo" disabled={busy} onClick={() => camera.current?.click()}>
          <span>{busy ? '⏳' : failed ? '😕' : '📷'}</span>
        </button>
        <button type="button" className="pp-tile pp-camera" aria-label="Pick a saved picture" disabled={busy} onClick={() => file.current?.click()}>
          <span>📁</span>
        </button>
        {photos.map((id) => tile(id, photoUrls[id], 'Your photo'))}
        {PLACE_PICTURES.map((p) => tile(p.id, p.url, p.label))}
        {BOOK_PICTURES.map((p) => tile(p.id, p.url, 'Pip picture'))}
      </div>
      {/* capture opens the camera straight away on phones and tablets; without it they offer the gallery. */}
      {[camera, file].map((ref, k) => (
        <input
          key={k}
          ref={ref}
          type="file"
          accept="image/*"
          capture={k === 0 ? 'environment' : undefined}
          hidden
          onChange={(e) => {
            void choose(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      ))}
    </main>
  );
}

function usePicture(ctx: ModuleProps['ctx'], picture: string) {
  const [pic, setPic] = useState<{ url: string; img: HTMLImageElement } | null | 'gone'>(null);
  useEffect(() => {
    let live = true;
    let made: string | null = null;
    void pictureUrl(ctx.store, picture).then(async (url) => {
      if (!url) return live && setPic('gone');
      if (url.startsWith('blob:')) made = url;
      try {
        const img = await loadImage(url);
        if (live) setPic({ url, img });
      } catch {
        if (live) setPic('gone');
      }
    });
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [ctx.store, picture]);
  return pic;
}

function SizePick({
  ctx,
  counts: offered,
  picture,
  last,
  saves,
  onBack,
  onPick,
}: {
  ctx: ModuleProps['ctx'];
  counts: ShownRung<number>[];
  picture: string;
  last: number | null;
  saves: Saved[];
  onBack: () => void;
  onPick: (count: number, aspect: number) => void;
}) {
  const pic = usePicture(ctx, picture);
  useEffect(() => {
    if (pic === 'gone') onBack();
  }, [pic]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!pic || pic === 'gone') return <main className="screen center">⏳</main>;
  const aspect = pic.img.naturalWidth / pic.img.naturalHeight;
  // The table is about the screen minus the header; each count gets the board size it would really have.
  const counts = offered.filter(({ value: n }, k) => {
    const { board } = layout(window.innerWidth - 32, window.innerHeight - 110, aspect, n);
    return k === 0 || fitsBoard(n, aspect, board.w, board.h);
  });

  return (
    <main className="screen">
      <header className="bar">
        <button className="pill" onClick={onBack} aria-label="Pictures">
          ← 🖼️
        </button>
      </header>
      <img className="pp-preview" src={pic.url} alt="" draggable={false} />
      <div className="pp-counts">
        {counts.map(({ value: n, earned }) => {
          const { cols, rows } = gridFor(n, aspect);
          const going = findSave(saves, picture, n);
          return (
            <button key={n} type="button" className="pp-count" aria-pressed={n === last} aria-label={`${cols * rows} pieces${going ? ', keep going' : earned ? ', new' : ''}`} onClick={() => onPick(n, aspect)}>
              {earned && <span className="earned" aria-hidden>✨</span>}
              <span
                className={`pp-mini${isHuge(n) ? ' fine' : ''}`}
                style={{ aspectRatio: String(aspect), backgroundSize: `${100 / cols}% ${100 / rows}%` }}
              />
              <span className="pp-num">
                {going && '▶ '}
                {cols * rows}
              </span>
            </button>
          );
        })}
      </div>
    </main>
  );
}

function Play({
  ctx,
  age,
  saved,
  fresh,
  onSave,
  onFinished,
  onAgain,
  onPicker,
}: {
  ctx: ModuleProps['ctx'];
  age: number;
  saved: Saved;
  fresh: boolean;
  onSave: (s: Saved) => void;
  onFinished: (s: Saved) => void;
  onAgain: (picture: string) => void;
  onPicker: () => void;
}) {
  const pic = usePicture(ctx, saved.picture);
  const [ghost, setGhost] = useState(ghostByDefault(age));
  const [edgesTick, setEdgesTick] = useState(0);
  const [zoomTick, setZoomTick] = useState(0);
  const holder = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  // Turning the screen can swap the table for the strip one: the new one starts from the newest save.
  const newest = useRef({ saved, fresh });

  useLayoutEffect(() => {
    const el = holder.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [finished, setFinished] = useState(false);
  useEffect(() => {
    if (pic === 'gone') onPicker();
  }, [pic]); // eslint-disable-line react-hooks/exhaustive-deps

  // Settled once the picture is done, so the 🎉 row taking its space cannot swap tables.
  const fits = pic && pic !== 'gone' && size && size.w > 50 && size.h > 50 ? modeFor(saved.cols, saved.rows, pic.img.naturalWidth / pic.img.naturalHeight, size.w, size.h) : null;
  const last = useRef(fits);
  if (!finished) last.current = fits;
  const mode = last.current;
  const Surface = mode === 'strip' ? StripTable : Table;

  return (
    <main className="screen pp-play">
      <header className="bar">
        <button className="pill" onClick={onPicker} aria-label="Pictures">
          ← 🖼️
        </button>
        {!finished && (
          <span className="pp-tools">
            {mode && mode !== 'plain' && (
              <button className="pill" aria-label="Closer or whole table" onClick={() => setZoomTick((t) => t + 1)}>
                🔍
              </button>
            )}
            <button className="pill" aria-pressed={ghost} aria-label="Faint picture on the board" onClick={() => setGhost(!ghost)}>
              🖼️
            </button>
            <button className="pill" aria-label="Edge pieces on top" onClick={() => setEdgesTick((t) => t + 1)}>
              <span className="pp-edge-icon" aria-hidden="true" />
            </button>
          </span>
        )}
      </header>
      <div className="pp-holder" ref={holder}>
        {pic && pic !== 'gone' && mode ? (
          <Surface
            key={mode === 'strip' ? 'strip' : 'table'}
            ctx={ctx}
            start={newest.current.saved}
            fresh={newest.current.fresh}
            img={pic.img}
            url={pic.url}
            ghost={ghost && !finished}
            edgesTick={edgesTick}
            zoomTick={zoomTick}
            zoomable={mode !== 'plain'}
            onSave={(s) => {
              // The first save only spreads out a new puzzle: it is kept once a piece moves.
              const untouched = newest.current.fresh;
              newest.current = { saved: s, fresh: false };
              if (!untouched) onSave(s);
            }}
            onFinished={() => {
              setFinished(true);
              onFinished(saved);
            }}
          />
        ) : (
          <div className="pp-stage">⏳</div>
        )}
      </div>
      {finished && (
        <div className="pp-finished">
          <span className="pp-cheer" aria-hidden="true">
            🎉
          </span>
          <button className="pill big" aria-label="Same picture again" onClick={() => onAgain(saved.picture)}>
            🔁
          </button>
          <button className="pill big" aria-label="Another picture" onClick={onPicker}>
            🖼️
          </button>
        </div>
      )}
    </main>
  );
}
