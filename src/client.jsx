import React, {useEffect, useRef, useState} from 'react';
import {useLocale} from './locale.jsx';
import {formatPriceUnits,priceUnits} from '../shared/currencies.mjs';

export async function api(path, {data, signal} = {}) {
  let response;
  try {
    response = await fetch('/api/' + path, {
      signal, cache: 'no-store',
      ...(data === undefined ? {} : {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)})
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw Error('Kioski is temporarily unavailable.');
  }
  const value = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(Error(value.error || 'Kioski is temporarily unavailable.'), {status: response.status});
  return value;
}

export function FilePicker({label, ...input}) {
  const {t} = useLocale();
  return <label className="file-picker">
    <input className="visually-hidden" type="file" {...input}/>
    <span>{t(label)}</span>
  </label>;
}

export function path(route, query) {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value));
  return route + (params.size ? '?' + params : '');
}

export function useResource(url, revision = 0, keep = false) {
  const [result, setResult] = useState(null);
  const [failure, setFailure] = useState(null);
  useEffect(() => {
    if (!keep) setResult(null);
    setFailure(null);
    if (!url) return;
    const controller = new AbortController();
    api(url, {signal: controller.signal}).then(setResult).catch(err => {
      if (!controller.signal.aborted) setFailure(err);
    });
    return () => controller.abort();
  }, [url, revision, keep]);
  return {result, error: failure?.message || '', status: failure?.status};
}

export function Paged({route, query = {}, cursor = 'before', empty, render, revision = 0, renderEmpty = false}) {
  const {t} = useLocale();
  const [next, setNext] = useState(null);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const request = useRef(null);
  const url = path(route, query);
  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    setRows([]);
    setLoaded(false);
    setNext(null);
    setError('');
    setBusy(false);
    api(url, {signal: controller.signal}).then(value => {
      setRows(value.items);
      setNext(value.next);
      setLoaded(true);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [url, revision]);
  async function more() {
    const {signal} = request.current;
    setBusy(true);
    setError('');
    try {
      const value = await api(path(route, {...query, [cursor]: next}), {signal});
      if (signal.aborted) return;
      setRows(previous => [...previous, ...value.items]);
      setNext(value.next);
    } catch (err) {
      if (!signal.aborted) setError(err.message);
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  return <>{error && <p role="alert" className="error">{t(error)}</p>}
    {!loaded && !error && <p role="status">{t('Loading…')}</p>}
    {loaded && rows.length === 0 && !renderEmpty && <p className="muted">{t(empty)}</p>}
    {(rows.length > 0 || (loaded && renderEmpty)) && render(rows)}
    {next && <button type="button" onClick={more} disabled={busy}>{t(busy ? 'Loading…' : 'Load more')}</button>}
  </>;
}

export function ActionForm({children, onSubmit, className, button, complete='Saved.'}) {
  const {t} = useLocale();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setFeedback('');
    setError(false);
    try {
      await onSubmit(Object.fromEntries(new FormData(form)), form);
      setFeedback(complete);
    } catch (err) {
      setFeedback(err.message);
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return <form onSubmit={submit} className={className || 'form'}>
    {children}
    <button className="primary" disabled={busy}>{t(busy ? 'Please wait…' : button)}</button>
    {feedback && <p role={error ? 'alert' : 'status'} className={error ? 'error' : 'success'}>{t(feedback)}</p>}
  </form>;
}

export function Search({label, onSearch, maxLength = 80}) {
  const {t} = useLocale();
  return <form className="search" onSubmit={event => {
    event.preventDefault();
    onSearch(new FormData(event.currentTarget).get('search').trim());
  }}>
    <label>{label}<input name="search" type="search" maxLength={maxLength} /></label>
    <button type="submit">{t('Search')}</button>
  </form>;
}

export function price(item, locale) {
  const units = priceUnits(item.price,item.currency);
  return units===null ? '' : formatPriceUnits(units,item.currency,locale);
}
