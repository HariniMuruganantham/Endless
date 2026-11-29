'use client';
import './shelf.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFS, DIM, KINDS, decor } from '@/lib/decor';
import { api } from '@/lib/api';
import { ROW, SIDE, SHELF_W as W, base, bookDims, layoutOf, resolveLayout, snapDrop, changeMode, fit, fitText, hasTamil } from '@/lib/shelf-layout';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const COLORS = ['#1f5f5b', '#b3592a', '#2f4f87', '#6b2a7a', '#d08fb0', '#d9953a', '#2a7a56', '#8e7bc4', '#8fae84', '#b8304a', '#7a4a35', '#3a7fb8', '#d9b46a', '#4a4a6a'];
const SWT = ['#1f5f5b', '#b3592a', '#2f4f87', '#6b2a7a', '#d08fb0', '#d9953a', '#2a7a56', '#8e7bc4', '#b8304a', '#2b2b30'];
const ddims = d => (d.kind === 'lights' ? { w: W, h: 44 } : { w: DIM[d.kind][0] * d.size, h: DIM[d.kind][1] * d.size });
const bookBg = (b, m) => {
  const col = b.color || COLORS[b.id % COLORS.length], band = 'rgba(246,236,208,.35)';
  if (m === 'spine' && b.spine_data) return `url(${b.spine_data}) center/cover`;
  if (m === 'front' && b.cover_data) return `url(${b.cover_data}) center/cover`;
  return `linear-gradient(0deg,transparent 0 12px,${band} 12px 13px,transparent 13px calc(100% - 13px),${band} calc(100% - 13px) calc(100% - 12px),transparent calc(100% - 12px)),repeating-linear-gradient(0deg,rgba(255,255,255,.05) 0 2px,transparent 2px 4px),${col}`;
};
// Reads the chosen photo, shrinks it and returns a small JPEG. Uses a data: address (always allowed), never a blob: one.
const readImage = f => new Promise((res, rej) => {
  const fr = new FileReader();
  fr.onerror = () => rej(new Error('read'));
  fr.onload = () => { const img = new Image(); img.onload = () => res(img); img.onerror = () => rej(new Error('decode')); img.src = fr.result; };
  fr.readAsDataURL(f);
});
const shrink = async (f, max) => {
  const img = await readImage(f), k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); // white behind see-through PNGs
  return c.toDataURL('image/jpeg', 0.82);
};

export default function Shelf() {
  const [books, setBooks] = useState([]), [deco, setDeco] = useState([]), [sel, setSel] = useState(null), [drag, setDrag] = useState(null), [view, setView] = useState(null), [ask, setAsk] = useState(null), [msg, setMsg] = useState('');
  const fi = useRef(), fs = useRef(), fp = useRef(), pal = useRef(), saving = useRef(new Set());
  useEffect(() => {
    api('/api/books').then(b => setBooks(b.filter(x => x.status === 'finished'))); api('/api/decor').then(setDeco);
    const measure = () => { // scale the one shared shelf drawing to this screen: 3-4 rows visible, never wider than the screen
      const head = document.querySelector('.top')?.offsetHeight || 60, bar = pal.current?.offsetHeight || 66;
      setView(fit({ vw: document.documentElement.clientWidth - 16, vh: window.innerHeight, chrome: head + bar + 28 }));
    };
    measure(); window.addEventListener('resize', measure); window.addEventListener('orientationchange', measure);
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('orientationchange', measure); };
  }, []);
  const scale = view?.scale ?? 1;
  const laid = useMemo(() => resolveLayout(books), [books]); // every book gets a legal place; same result on every device
  useEffect(() => { // save places that were worked out (new books, books pushed apart) so phone and laptop always agree
    const todo = laid.filter(o => o.changed && !saving.current.has(o.id));
    if (!todo.length) return;
    todo.forEach(o => saving.current.add(o.id));
    api('/api/books/layout', 'POST', { items: todo.map(o => ({ id: o.id, layout: layoutOf(o) })) })
      .then(() => setBooks(bs => bs.map(b => { const o = todo.find(t => t.id === b.id); return o ? { ...b, layout: layoutOf(o) } : b; })))
      .catch(() => {}).finally(() => todo.forEach(o => saving.current.delete(o.id)));
  }, [laid]);
  const byId = useMemo(() => new Map(books.map(b => [b.id, b])), [books]);
  const items = useMemo(() => {
    const out = laid.map(o => ({ ...o, key: 'b' + o.id, kind: 'book', b: byId.get(o.id), z: o.mode === 'flat' ? 3 : 2 }));
    deco.forEach(d => { const m = ddims(d); out.push({ key: 'd' + d.id, kind: 'decor', d, ...m, x: clamp(d.x, 0, W - m.w), y: d.y, z: d.z }); });
    return out;
  }, [laid, byId, deco]);
  const rows = Math.max(3, Math.ceil((Math.max(0, ...items.map(i => i.y)) + 40) / ROW) + 1), H = rows * ROW;
  const cur = items.find(i => i.key === sel);
  const others = id => laid.filter(o => o.id !== id);

  const loadBooks = () => api('/api/books').then(b => setBooks(b.filter(x => x.status === 'finished')));
  const loadDecor = () => api('/api/decor').then(setDeco);
  const saved = (j, reload) => { if (j?.error) { setMsg(j.error); reload(); } };   // show why a save failed and go back to what is really saved
  const lost = reload => () => { setMsg('Could not save. Check your connection and try again.'); reload(); };
  const patchBook = (id, p) => { setBooks(bs => bs.map(b => b.id === id ? { ...b, ...p } : b)); return api('/api/books/' + id, 'PATCH', p).then(j => saved(j, loadBooks)).catch(lost(loadBooks)); };
  const putDecor = (d, p) => {
    const nd = { ...d, ...p }; setDeco(ds => ds.map(o => o.id === d.id ? nd : o));
    const { img, ...rest } = nd; // photo is only re-sent when it changes
    return api('/api/decor', 'POST', { ...rest, ...(p.img !== undefined ? { img: p.img } : {}) }).then(j => saved(j, loadDecor)).catch(lost(loadDecor));
  };
  const snapDecor = (it, x, y) => { // decorations may sit in front of or on top of books
    let best = null, bd = 30;
    for (let r = 0; r < rows; r++) { const dd = Math.abs(y - base(r)); if (dd < bd) { bd = dd; best = base(r); } }
    for (const o of laid) if (o.mode === 'flat') { const top = o.y - o.h, dd = Math.abs(y - top); if (dd < 34 && x + it.w > o.x && x < o.x + o.w && dd < bd) { bd = dd; best = top; } }
    return { x: clamp(x, 0, W - it.w), y: best ?? y };
  };
  const modeLayout = m => { // new place for the open book when its mode changes: a flat book goes on top of the previous flat one
    const o = laid.find(l => l.id === cur.id);
    return layoutOf({ mode: m, ...changeMode({ ...o, mode: m, ...bookDims(cur.b, m) }, others(o.id), Date.now()) });
  };
  const down = (e, it) => { e.currentTarget.setPointerCapture(e.pointerId); setSel(it.key); setDrag({ key: it.key, sx: e.clientX, sy: e.clientY, ox: it.x, oy: it.y, x: it.x, y: it.y, moved: false }); };
  const move = e => drag && setDrag({ ...drag, moved: true, x: drag.ox + (e.clientX - drag.sx) / scale, y: drag.oy + (e.clientY - drag.sy) / scale });
  const up = () => {
    if (drag?.moved) {
      const it = items.find(i => i.key === drag.key);
      if (it.kind === 'book') patchBook(it.id, { layout: layoutOf({ ...it, ...snapDrop(it, drag.x, drag.y, others(it.id)) }) }); // never on top of another book, except a flat one
      else putDecor(it.d, snapDecor(it, drag.x, drag.y));
    }
    setDrag(null);
  };
  const addDecor = kind => {
    const id = Date.now().toString(36), d = kind === 'lights' ? { id, kind, x: 0, y: 70, z: 1, size: 3 } : { id, kind, x: 40 + Math.random() * Math.max(40, W - 220), y: base(0), z: 10, size: 1 };
    setDeco(ds => [...ds, d]); api('/api/decor', 'POST', d);
  };
  const removeBook = b => setAsk({ msg: `Remove "${b.title}" from your library?`, go: async () => { await api('/api/books/' + b.id, 'DELETE'); setBooks(bs => bs.filter(x => x.id !== b.id)); setSel(null); } });
  const mode = m => patchBook(cur.id, { layout: modeLayout(m) });
  const onFile = async (input, max, apply) => { // pick a photo: shrink it, then save it
    const f = input.files?.[0]; input.value = ''; if (!f) return; setMsg('');
    try { apply(await shrink(f, max)); } catch { setMsg('That picture could not be read. Please choose a JPG or PNG photo.'); }
  };

  return (
    <div id="shelf">
      <div dangerouslySetInnerHTML={{ __html: DEFS }} />
      <div className="pal" ref={pal} aria-label="Add decorations">
        {KINDS.map(k => <button key={k} title={k} aria-label={`Add ${k}`} onClick={() => addDecor(k)}>{k === 'lights' ? '✨' : <div style={{ width: '100%', height: '100%' }} dangerouslySetInnerHTML={{ __html: decor(k, 0) }} />}</button>)}
      </div>
      {msg && <p className="note" role="alert" onClick={() => setMsg('')}>{msg} <small>(tap to dismiss)</small></p>}
      {books.length === 0 && <p style={{ textAlign: 'center' }}>Your shelf is empty. Finish a book on the To be read page and it will land here.</p>}
      {view && <div style={{ height: (H + 22) * scale, width: (W + SIDE) * scale, margin: '0 auto' }}>
        <div className="case" style={{ width: W + SIDE, height: H + 22, transform: `scale(${scale})` }} onPointerDown={e => e.target === e.currentTarget && setSel(null)}>
          {Array.from({ length: rows }, (_, r) => <div key={r} className="plank" style={{ top: base(r) }} />)}
          {items.map(it => {
            const p = drag?.key === it.key ? drag : it, b = it.b;
            const st = { left: p.x, top: p.y - it.h, width: it.w, height: it.h, zIndex: it.z + (drag?.key === it.key ? 20 : 0) };
            const m = it.mode || 'spine', img = b && ((m === 'front' && b.cover_data) || (m === 'spine' && b.spine_data));
            const fsz = b && (m === 'spine' ? fitText(b.title, it.h - 14, it.w - 6) : m === 'flat' ? fitText(b.title, it.w - 24, it.h - 6) : fitText(b.title, it.w - 20, 90));
            return (
              <div key={it.key} className={'it' + (sel === it.key ? ' sel' : '')} style={st} onPointerDown={e => down(e, it)} onPointerMove={move} onPointerUp={up} title={b?.title}>
                {it.kind === 'decor'
                  ? <div style={{ width: '100%', height: '100%' }} dangerouslySetInnerHTML={{ __html: decor(it.d.kind, it.w, it.d) }} />
                  : m === 'flat' && b.spine_data
                    ? <div className="bk flat" style={{ position: 'relative', background: '#222' }}><div style={{ position: 'absolute', left: '50%', top: '50%', width: it.h, height: it.w, transform: 'translate(-50%,-50%) rotate(-90deg)', background: `url(${b.spine_data}) center/cover` }} /></div>
                  : <div className={`bk ${m}`} style={{ background: bookBg(b, m), fontSize: fsz, letterSpacing: hasTamil(b.title) ? 0 : undefined }}>{img ? null : <span>{b.title}</span>}</div>}
              </div>);
          })}
        </div>
      </div>}
      {cur && (
        <div className="dock">
          {cur.kind === 'book' ? <>
            <div className="dt">
              <b>{cur.b.title}</b>{cur.b.author && ` by ${cur.b.author}`}{cur.b.rating ? ` · ${'★'.repeat(cur.b.rating)}` : ''}{cur.b.pages ? ` · ${cur.b.pages} pages` : ''}
              {cur.b.description && <p>{cur.b.description.slice(0, 260)}{cur.b.description.length > 260 ? '…' : ''}</p>}
              <p>{cur.b.review ? <><i>My review:</i> {cur.b.review}</> : <i>No review written.</i>}</p>
              {Object.entries(cur.b.custom || {}).filter(([, v]) => v).map(([k, v]) => <p key={k}><i>{k}:</i> {v}</p>)}
            </div>
            <div className="dr"><button onClick={() => mode('spine')}>Spine</button><button onClick={() => mode('flat')}>Lay flat</button><button onClick={() => mode('front')}>Front cover</button><button onClick={() => fi.current.click()}>Cover image</button><button onClick={() => fs.current.click()}>Spine image</button></div>
            <div className="dr">
              {SWT.map(c => <button key={c} className="sw2" aria-label={`Colour ${c}`} style={{ background: c }} onClick={() => patchBook(cur.b.id, { color: c })} />)}
              <input id="cc" type="color" aria-label="Custom colour" value={cur.b.color || COLORS[cur.b.id % COLORS.length]} onChange={e => patchBook(cur.b.id, { color: e.target.value })} />
              <button onClick={() => patchBook(cur.b.id, { color: null })}>Auto colour</button>
              <button onClick={() => { patchBook(cur.b.id, { status: 'tbr', layout: { mode: cur.mode || 'spine' } }); setBooks(bs => bs.filter(x => x.id !== cur.b.id)); setSel(null); }}>Back to TBR</button>
              <button style={{ background: '#e8a8a8' }} onClick={() => removeBook(cur.b)}>Remove</button>
            </div>
            <input ref={fi} type="file" accept="image/*" hidden onChange={e => onFile(e.target, 260, u => patchBook(cur.b.id, { cover_data: u, layout: modeLayout('front') }))} />
            <input ref={fs} type="file" accept="image/*" hidden onChange={e => onFile(e.target, 420, u => patchBook(cur.b.id, { spine_data: u, layout: modeLayout('spine') }))} />
          </> : (<>
            {cur.d.kind === 'poster' && <div className="dr">{[0, 1, 2, 3, 4].map(i => (
              <button key={i} aria-label={`Poster design ${i + 1}`} onClick={() => putDecor(cur.d, { design: i, img: null })}
                style={{ width: 40, height: 52, padding: 3, outline: (cur.d.design | 0) === i && !cur.d.img ? '3px solid #ffcf70' : 'none' }}
                dangerouslySetInnerHTML={{ __html: decor('poster', 0, { design: i }) }} />))}</div>}
            <div className="dr">
              <button onClick={() => putDecor(cur.d, { size: Math.min(3, cur.d.size + 0.25) })}>Bigger</button>
              <button onClick={() => putDecor(cur.d, { size: Math.max(0.5, cur.d.size - 0.25) })}>Smaller</button>
              <button onClick={() => putDecor(cur.d, { z: cur.d.z > 5 ? 1 : 10 })}>{cur.d.z > 5 ? 'Send behind books' : 'Bring in front'}</button>
              {['frame', 'polaroid', 'poster'].includes(cur.d.kind) && <><button onClick={() => fp.current.click()}>{cur.d.kind === 'poster' ? 'Use my own picture' : 'Upload photo'}</button>
                {cur.d.kind === 'poster' && cur.d.img && <button onClick={() => putDecor(cur.d, { img: null })}>Remove my picture</button>}
                <input ref={fp} type="file" accept="image/*" hidden onChange={e => onFile(e.target, 380, u => putDecor(cur.d, { img: u }))} /></>}
              <button style={{ background: '#e8a8a8' }} onClick={() => { setDeco(ds => ds.filter(o => o.id !== cur.d.id)); api('/api/decor?id=' + cur.d.id, 'DELETE'); setSel(null); }}>Remove</button>
            </div></>)}
        </div>)}
      {ask && (
        <div className="modal" role="dialog" aria-label="Confirm"><form onSubmit={e => e.preventDefault()}>
          <p>{ask.msg}</p>
          <div className="row"><button type="button" style={{ background: '#a33a3a' }} onClick={() => { const g = ask.go; setAsk(null); g(); }}>Remove</button><button type="button" className="ghost" onClick={() => setAsk(null)}>Cancel</button></div>
        </form></div>)}
    </div>);
}
