import React, {useEffect, useRef, useState} from 'react';
import {api, FilePicker, path} from './client.jsx';
import {useLocale} from './locale.jsx';
import {countryCodes} from '../shared/market-directory.mjs';
import {currencyPrecision} from '../shared/currencies.mjs';
import {listingCsvByteLimit, parseListingCsv} from '../shared/listing-csv.mjs';

async function prepareItem(row, signal) {
  const country = row.country?.toUpperCase();
  const currency = row.currency.toUpperCase();
  const condition = row.condition.toLowerCase();
  const item = {...row, status:'draft', country:countryCodes.includes(country) ? country : '',
    currency:currencyPrecision(currency)===null ? '' : currency,
    condition:['used','new','refurbished'].includes(condition) ? condition : '',
    shipping:/^(true|yes|1)$/i.test(row.shipping ?? '')};
  if (!row.market || !/^[a-z0-9-]{1,48}$/i.test(row.market)) return item;
  try {
    const market = await api(path('market',{slug:row.market.toLowerCase()}),{signal});
    if (!market.approved) return item;
    Object.assign(item,{market_id:market.id,market_name:market.name,market_slug:market.slug,market_approved:true,
      market_group:market.market_group,market_country:market.country,market_city:market.city});
    if (row.category) {
      const target = row.category.toLowerCase();
      let after;
      do {
        const {items,next} = await api(path('categories',{market:market.id,after}),{signal});
        const category = items.find(value => value.template_key === target || value.name.toLowerCase() === target);
        if (category) {
          Object.assign(item,{category_id:category.id,category_name:category.name,category_template:category.template_key});
          break;
        }
        after = next;
      } while (after);
    }
  } catch { /* Sellers can choose any placement that could not be matched. */ }
  return item;
}

function ReviewItem({row, Editor, ...props}) {
  const {t} = useLocale();
  const [item,setItem] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    prepareItem(row,controller.signal).then(value => {
      if (!controller.signal.aborted) setItem(value);
    });
    return () => controller.abort();
  }, [row]);
  if (!item) return <p role="status">{t('Loading listing…')}</p>;
  return <Editor item={item} importing {...props}/>;
}

export function ListingCsv({Editor, ListingPlacement, changed, onClose}) {
  const {t} = useLocale();
  const [rows,setRows] = useState([]);
  const [position,setPosition] = useState(0);
  const [published,setPublished] = useState(0);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');
  const heading = useRef(null);
  const row = rows[position];

  useEffect(() => { heading.current?.focus(); }, [position, rows]);

  async function load(event) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (!file || loading) return;
    setLoading(true);
    setError('');
    try {
      if (file.size > listingCsvByteLimit) throw Error('Choose a CSV file under 512 KB.');
      const source = await file.arrayBuffer().then(bytes => new TextDecoder('utf-8',{fatal:true}).decode(bytes))
        .catch(() => { throw Error('Save the file as a UTF-8 CSV and try again.'); });
      setRows(parseListingCsv(source).map(item => ({...item,id:crypto.randomUUID()})));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function close() {
    if (!row || window.confirm(t('Exit CSV import? Remaining items will be discarded.'))) onClose();
  }

  function next(approved) {
    if (approved) {
      setPublished(previous => previous + 1);
      changed();
    }
    setPosition(previous => previous + 1);
  }

  return <section className="seller-workspace csv-workspace" aria-labelledby="csv-heading">
    <h2 id="csv-heading" tabIndex={-1} ref={heading}>{t('Import listings from CSV')}</h2>
    {!rows.length ? <>
      <p>{t('Download the template, replace the example, and add up to 30 goods. Review and publish each item separately.')}</p>
      <p className="muted">{t('Leave market and category blank to choose them during review. Use a currency code and a two-letter country code.')}</p>
      <a className="profile-link" href="/listing-template.csv" download="kioski-listing-template.csv">{t('Download CSV template')}</a>
      <FilePicker label="Choose CSV file" accept=".csv,text/csv" disabled={loading} onChange={load}/>
      {loading&&<p role="status">{t('Please wait…')}</p>}
      {error&&<p role="alert" className="error">{t(error)}</p>}
      <button type="button" className="back" disabled={loading} onClick={close}>{t('Back to your listings')}</button>
    </> : row ? <>
      <p role="status">{t('Item {current} of {total}').replace('{current}',position+1).replace('{total}',rows.length)}</p>
      <ReviewItem key={row.id} row={row} {...{Editor,ListingPlacement}} onExit={close}
        onSkip={() => next(false)} onPublished={() => next(true)}/>
    </> : <>
      <p role="status">{t('Published {published}. Skipped {skipped}.').replace('{published}',published).replace('{skipped}',rows.length-published)}</p>
      <button type="button" onClick={close}>{t('Back to your listings')}</button>
    </>}
  </section>;
}
