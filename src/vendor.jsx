import React, {useState} from 'react';
import {ActionForm, api, FilePicker, Paged, path, price, useResource} from './client.jsx';
import {useLocale} from './locale.jsx';
import {categoryLabel} from '../shared/category-templates.mjs';
import {listingPath,vendorPath,vendorPhotoPath} from '../shared/public-routes.mjs';
import {vendorMetadata} from '../shared/discovery-head.mjs';
import {useDiscoveryHead} from './discovery-head.jsx';
import {reportLink} from '../shared/report-routes.mjs';
import {photoMaxBytes,photoTypes} from '../shared/listing-media.mjs';
import {ListingPhoto} from './listing-workspace.jsx';
import {CartButton} from './buyer-cart.jsx';

export function Rating({type, id, summary, account, signIn}) {
  const {locale, t} = useLocale();
  const [revision, setRevision] = useState(0);
  const {result: fresh} = useResource(revision ? path(type, {id}) : null, revision, true);
  const {result: own, error} = useResource(account ? path('rating', {type, id}) : null, revision, true);
  const {average, count} = fresh?.rating ?? summary ?? {};
  const number = new Intl.NumberFormat(locale, {maximumFractionDigits:1});
  return <section className="subsection rating-panel">
    <h2>{t(type === 'listing' ? 'Listing ratings' : 'Vendor ratings')}</h2>
    <p role="status">{count ? <>
      <span aria-hidden="true">★ </span>{t('{score} out of 5').replace('{score}', number.format(average))}
      {' · '}{t('Ratings received')} {number.format(count)}
    </> : t('No ratings yet.')}</p>
    {!account && <button type="button" onClick={signIn}>{t('Sign in to rate')}</button>}
    {account && error && <p role="alert">{t(error)}</p>}
    {account && own?.canRate && <ActionForm key={type+id} className="form rating-form" button="Save rating"
      complete="Rating saved." onSubmit={async ({score}) => {
        await api('rating', {data:{type,id,score:Number(score)}});
        setRevision(value=>value+1);
      }}>
      <label>{t('Your rating')}<select name="score" defaultValue={own.score ?? ''} required>
        <option value="" disabled>{t('Choose a rating')}</option>
        {[5,4,3,2,1].map(score=><option key={score} value={score}>
          {t('{score} out of 5').replace('{score}', number.format(score))}
        </option>)}
      </select></label>
    </ActionForm>}
  </section>;
}

export function VendorPhotoSettings({photoId, changed}) {
  const {t} = useLocale();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [filename,setFilename] = useState('');

  async function update(form) {
    if (busy) return;
    setNotice(null);
    const file = form ? new FormData(form).get('photo') : null;
    if (form && (!file?.size || !photoTypes.includes(file.type))) {
      setNotice({error:true, text:'Choose a JPEG, PNG, or WebP photo'});
      return;
    }
    if (file && file.size > photoMaxBytes) {
      setNotice({error:true, text:'Photo exceeds 3 MB'});
      return;
    }
    setBusy(true);
    try {
      if (file) {
        const response = await fetch('/api/vendor-photo', {
          method:'POST', headers:{'Content-Type':'application/octet-stream'}, body:file
        }).catch(() => { throw Error('Photo upload failed. Try again.'); });
        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          throw Error(error.error || 'Kioski is temporarily unavailable.');
        }
        form.reset();
        setFilename('');
      } else {
        await api('remove-vendor-photo', {data:{}});
      }
      changed();
      setNotice({text:file ? 'Profile photo saved.' : 'Profile photo removed.'});
    } catch (error) {
      setNotice({error:true, text:error.message});
    } finally {
      setBusy(false);
    }
  }

  return <section className="vendor-photo-settings">
    <h3>{t('Profile photo')}</h3>
    {photoId && <img className="vendor-photo" src={vendorPhotoPath(photoId)} width="96" height="96" alt=""/>}
    <form className="form" onSubmit={event => {event.preventDefault(); void update(event.currentTarget);}}>
      <FilePicker label="Choose a profile photo" name="photo" accept={photoTypes.join(',')} required disabled={busy}
        onChange={event=>setFilename(event.currentTarget.files[0]?.name||'')}/>
      {filename&&<p className="file-picker-filename" role="status">{filename}</p>}
      <p className="muted">{t('JPEG, PNG, or WebP. Maximum 3 MB.')}</p>
      <div className="listing-actions">
        <button className="primary" disabled={busy}>{t(busy ? 'Please wait…' : 'Upload profile photo')}</button>
        {photoId && <button type="button" disabled={busy} onClick={() => void update(null)}>{t('Remove profile photo')}</button>}
      </div>
    </form>
    {notice && <p role={notice.error ? 'alert' : 'status'}>{t(notice.text)}</p>}
  </section>;
}

export function Vendor({id, account, signIn, cart, revision, openListing}) {
  const {locale, t} = useLocale();
  const {result: vendor, error} = useResource(path('vendor',{id}), revision);
  useDiscoveryHead(vendor ? vendorMetadata(vendor) : {title:error ? t('Page unavailable')+' | Kioski' : 'Kioski'},
    !vendor && !error ? vendorPath(id) : undefined);
  if (error) return <p role="alert">{t(error)}</p>;
  if (!vendor) return <p role="status">{t('Loading…')}</p>;
  return <article className="panel vendor-profile">
    <header className="vendor-profile-heading">
      {vendor.photo_id && <img className="vendor-photo" src={vendorPhotoPath(vendor.photo_id)} width="96" height="96" alt=""/>}
      <div>
        <h1>{vendor.name}</h1>
        {vendor.website && <a className="profile-link" href={vendor.website} rel="noreferrer nofollow ugc">{t('Visit website')}</a>}
      </div>
    </header>
    {vendor.bio && <p className="description">{vendor.bio}</p>}
    <p><a className="report-link" href={reportLink('vendor', vendor.id)}>{t('Report this seller')}</a></p>
    <Rating key={vendor.id} type="vendor" id={vendor.id} summary={vendor.rating} {...{account,signIn}} />
    <section className="subsection">
      <h2>{t('Vendor listings')}</h2>
      <Paged route="listings" query={{vendor:vendor.id}} revision={revision} empty="No listings here yet."
        render={items=><ul className="listing-list">{items.map(item=><li key={item.id}><article>
          {item.cover && <ListingPhoto photo={item.cover}/>}
          <p className="muted">{t(item.market)} / {categoryLabel(item.category,item.category_template,locale)}</p>
          <h3><a href={listingPath(item.id)} onClick={event=>{
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            openListing(item.id);
          }}>{item.title}</a></h3>
          <p className="listing-meta"><strong>{price(item,locale)}</strong><span>{t(item.condition)}</span></p>
          <CartButton item={item} cart={cart}/>
        </article></li>)}</ul>} />
    </section>
  </article>;
}
