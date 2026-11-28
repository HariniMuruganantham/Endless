'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
const COLORS = ['#1f5f5b', '#b3592a', '#2f4f87', '#6b2a7a', '#d08fb0', '#d9953a', '#2a7a56', '#8e7bc4', '#8fae84', '#b8304a', '#7a4a35', '#3a7fb8', '#d9b46a', '#4a4a6a'];

export default function TBR() {
  const [books, setBooks] = useState([]), [q, setQ] = useState(''), [sugg, setSugg] = useState([]), [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null), [man, setMan] = useState({ title: '', author: '', pages: '', description: '' }), t = useRef();
  const load = () => api('/api/books').then(b => setBooks(b.filter(x => x.status === 'tbr')));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    clearTimeout(t.current);
    if (q.trim().length < 3) return setSugg([]);
    t.current = setTimeout(async () => { setBusy(true); setSugg(await api('/api/search?q=' + encodeURIComponent(q))); setBusy(false); }, 450);
  }, [q]);
  const add = async b => { await api('/api/books', 'POST', b); setQ(''); setSugg([]); load(); };
  const addManual = async e => {
    e.preventDefault();
    await add({ title: man.title, author: man.author, description: man.description, pages: man.pages ? +man.pages : undefined });
    setMan({ title: '', author: '', pages: '', description: '' });
  };
  const remove = async b => { if (confirm(`Remove "${b.title}" from your list?`)) { await api('/api/books/' + b.id, 'DELETE'); load(); } };
  return (
    <main>
      <h1>To be read</h1>
      <label htmlFor="s">Type part of a title. Matches appear as you type.</label>
      <input id="s" value={q} onChange={e => setQ(e.target.value)} placeholder="e.g. midnight libr" autoComplete="off" />
      {busy && <p>Searching…</p>}
      {(sugg.length > 0 || q.trim().length > 2) && !busy && (
        <div className="sugg">
          {sugg.map((s, i) => (
            <button key={i} onClick={() => add(s)}>
              {s.cover_url ? <img src={s.cover_url} alt="" /> : <img alt="" />}
              <span><b>{s.title}</b><br />{s.author}{s.pages ? ` · ${s.pages} pages` : ''}</span>
            </button>))}
          <button onClick={() => add({ title: q })}>Add "{q}" as typed</button>
        </div>)}
      <details style={{ marginTop: 10 }}><summary>Add a book manually</summary>
        <form onSubmit={addManual} style={{ display: 'grid', gap: 8, marginTop: 8 }}>
          <input required placeholder="Title" aria-label="Title" maxLength={300} value={man.title} onChange={e => setMan({ ...man, title: e.target.value })} />
          <input placeholder="Author" aria-label="Author" maxLength={300} value={man.author} onChange={e => setMan({ ...man, author: e.target.value })} />
          <input type="number" min="1" placeholder="Pages" aria-label="Pages" value={man.pages} onChange={e => setMan({ ...man, pages: e.target.value })} />
          <textarea rows={3} placeholder="Description" aria-label="Description" value={man.description} onChange={e => setMan({ ...man, description: e.target.value })} />
          <button>Add book</button>
        </form></details>
      {books.length === 0 && <p>Nothing on your list yet. Search above to add your first book.</p>}
      {books.map(b => (
        <div className="card" key={b.id}>
          {b.cover_url ? <img src={b.cover_url} alt="" /> : <div style={{ width: 48, height: 70, borderRadius: 3, background: b.color || COLORS[b.id % COLORS.length], flex: 'none' }} />}
          <div style={{ flex: 1 }}>
            <b>{b.title}</b><div>{b.author}{b.pages ? ` · ${b.pages} pages` : ''}</div>
            {b.description && <p>{b.description}</p>}
            <div className="row"><button onClick={() => setDone(b)}>Finished reading</button><button className="ghost" onClick={() => remove(b)}>Remove</button></div>
          </div>
        </div>))}
      {done && <FinishDialog book={done} onClose={() => { setDone(null); load(); }} />}
    </main>);
}

function FinishDialog({ book, onClose }) {
  const [rating, setRating] = useState(0), [review, setReview] = useState(''), [pages, setPages] = useState(book.pages || '');
  const [fields, setFields] = useState([]), [vals, setVals] = useState({}), [nf, setNf] = useState('');
  useEffect(() => { api('/api/fields').then(setFields); }, []);
  const saveFields = f => { setFields(f); api('/api/fields', 'PUT', f); };
  const submit = async e => {
    e.preventDefault();
    await api('/api/books/' + book.id, 'PATCH', { rating: rating || null, review, pages: pages ? +pages : null, custom: vals, status: 'finished' });
    onClose();
  };
  return (
    <div className="modal" role="dialog" aria-label="Finished reading"><form onSubmit={submit}>
      <h2>{book.title}</h2>
      <div className="stars" aria-label="Rating">{[1, 2, 3, 4, 5].map(n => <button type="button" key={n} onClick={() => setRating(n)} aria-label={`${n} stars`}>{n <= rating ? '★' : '☆'}</button>)}</div>
      <label>Page count<input type="number" min="1" value={pages} onChange={e => setPages(e.target.value)} /></label>
      <label>Your review<textarea rows={4} value={review} onChange={e => setReview(e.target.value)} /></label>
      {fields.map(f => (
        <label key={f.id}>{f.label}
          <div className="row" style={{ marginTop: 0 }}>
            <input style={{ flex: 1 }} value={vals[f.label] || ''} onChange={e => setVals({ ...vals, [f.label]: e.target.value })} />
            <button type="button" className="ghost" onClick={() => saveFields(fields.filter(x => x.id !== f.id))} aria-label={`Remove field ${f.label}`}>✕</button>
          </div></label>))}
      <div className="row" style={{ marginTop: 0 }}>
        <input style={{ flex: 1 }} value={nf} onChange={e => setNf(e.target.value)} placeholder="New field, e.g. Favourite character" />
        <button type="button" className="ghost" onClick={() => { if (nf.trim()) { saveFields([...fields, { id: Date.now().toString(36), label: nf.trim().slice(0, 60) }]); setNf(''); } }}>Add field</button>
      </div>
      <div className="row"><button>Move to bookshelf</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
    </form></div>);
}
