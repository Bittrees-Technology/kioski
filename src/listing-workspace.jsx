import React,{useEffect,useRef,useState} from 'react';
import {api,FilePicker,Paged,path,price,Search,useResource} from './client.jsx';
import {useLocale} from './locale.jsx';
import {ipfsPhotoUrl,photoMaxBytes,photoTypes,photoUrl} from '../shared/listing-media.mjs';
import {listingPath} from '../shared/public-routes.mjs';
import {currencyPrecision,fiatCurrencies,maxPriceInputLength,priceUnits} from '../shared/currencies.mjs';
import {listingTagLabel,maxListingTags,maxTagLength,tagLocales} from '../shared/listing-tags.mjs';
import {LocationFields,LocationLabel} from './location-fields.jsx';
import {languages} from './translations.mjs';
import {ListingCsv} from './listing-csv.jsx';

const states=['draft','active','paused','sold','archived'];
const labels={draft:'Draft',active:'Active',paused:'Paused',sold:'Sold',archived:'Archived'};
const actions={draft:['archive'],active:['pause','sold','archive'],paused:['resume','sold','archive'],
  sold:['archive'],archived:['restore']};
const actionLabel={pause:'Pause',resume:'Resume',sold:'Mark sold',archive:'Archive',restore:'Restore',delete:'Delete draft'};

export function ListingPhoto({photo,size='thumb'}) {
  const gateway = ipfsPhotoUrl(photo,size);
  const [failed,setFailed] = useState(null);
  const fromGateway = gateway && gateway!==failed;
  return <img src={fromGateway?gateway:photoUrl(photo,size)} alt={photo.alt||''} loading="lazy"
    className={'photo-'+size} onError={fromGateway?()=>setFailed(gateway):undefined}/>;
}

export function ListingTags({tags}) {
  const {locale,t}=useLocale();
  if (!tags?.length) return null;
  return <ul className="tags listing-tags" aria-label={t('Listing tags')}>
    {tags.map(tag=><li key={tag.label}>{listingTagLabel(tag,locale)}</li>)}
  </ul>;
}

function TagEditor({tags,change,locked}) {
  const {t}=useLocale();
  function update(index,patch) {
    change(previous=>previous.map((tag,current)=>current===index?{...tag,...patch}:tag));
  }
  return <fieldset className="listing-fields" disabled={locked}>
    <legend>{t('Listing tags')}</legend>
    <p className="muted">{t('Add up to five tags. Buyers see the original label when a translation is missing.')}</p>
    {tags.map((tag,index)=><div className="tag-editor" key={index}>
      <label>{t('Tag label')}<input value={tag.label} maxLength={maxTagLength}
        onChange={event=>update(index,{label:event.target.value})}/></label>
      <details>
        <summary>{t('Optional translations')}</summary>
        <div className="fields">
          {tagLocales.map(language=><label key={language} lang={language}>{languages[language]}
            <input value={tag.translations[language]||''} maxLength={maxTagLength}
              onChange={event=>update(index,{translations:{...tag.translations,[language]:event.target.value}})}/>
          </label>)}
        </div>
      </details>
      <button type="button" onClick={()=>change(previous=>previous.filter((_,current)=>current!==index))}>{t('Remove tag')}</button>
    </div>)}
    <button type="button" disabled={tags.length>=maxListingTags}
      onClick={()=>change(previous=>[...previous,{label:'',translations:{}}])}>{t('Add tag')}</button>
  </fieldset>;
}

function upload(id,file,onProgress) {
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    xhr.open('POST',path('/api/upload-listing-photo',{listing:id}));
    xhr.setRequestHeader('Content-Type','application/octet-stream');
    xhr.timeout=25000;
    xhr.upload.onprogress=event=>{if(event.lengthComputable)onProgress(Math.round(event.loaded/event.total*100));};
    xhr.onerror=xhr.ontimeout=()=>reject(Error('Photo upload failed. Try again.'));
    xhr.onload=()=>{
      let data;
      try{data=JSON.parse(xhr.responseText);}catch{reject(Error('Photo upload failed. Try again.'));return;}
      if(xhr.status!==201){reject(Error(data.error||'Photo upload failed. Try again.'));return;}
      resolve(data);
    };
    xhr.send(file);
  });
}

function PhotoEditor({id,photos,onChange,enabled,onBusy,locked}) {
  const {t}=useLocale();
  const [uploads,setUploads]=useState([]);
  const [limitNotice,setLimitNotice]=useState(false);
  const running=useRef(false);
  function replace(key,patch){setUploads(previous=>previous.map(entry=>entry.key===key?{...entry,...patch}:entry));}
  async function send(entries) {
    if(running.current||!entries.length)return;
    running.current=true;
    onBusy(true);
    try{
      for(const entry of entries){
        replace(entry.key,{progress:0,error:''});
        try{
          if(entry.file.size>photoMaxBytes)throw Error('Photo exceeds 3 MB');
          if(!photoTypes.includes(entry.file.type))throw Error('Choose a JPEG, PNG, or WebP photo');
          const image=await upload(id,entry.file,progress=>replace(entry.key,{progress}));
          onChange(previous=>[...previous,{id:image.id,alt:''}]);
          setUploads(previous=>previous.filter(item=>item.key!==entry.key));
        }catch(error){replace(entry.key,{error:error.message,progress:null});}
      }
    }finally{running.current=false;onBusy(false);}
  }
  function select(event) {
    const remaining=Math.max(0,6-photos.length-uploads.length);
    setLimitNotice(event.target.files.length>remaining);
    const entries=Array.from(event.target.files).slice(0,remaining).map(file=>({key:crypto.randomUUID(),file,progress:0}));
    event.target.value='';
    setUploads(previous=>[...previous,...entries]);
    void send(entries);
  }
  function move(index,destination) {
    if(destination<0||destination>=photos.length)return;
    onChange(previous=>{
      const updated=[...previous];
      const [item]=updated.splice(index,1);
      updated.splice(destination,0,item);
      return updated;
    });
  }
  const canUpload=enabled&&!locked&&photos.length+uploads.length<6;
  return <fieldset className="listing-fields"><legend>{t('Photos')}</legend>
    <p className="muted">{t(enabled?'Up to six JPEG, PNG, or WebP photos. Maximum 3 MB each.':'Photo uploads are unavailable.')}</p>
    {enabled&&<FilePicker label="Add photos" multiple accept={photoTypes.join(',')} disabled={!canUpload} onChange={select}/>}
    {limitNotice&&<p role="alert">{t('Choose up to six photos')}</p>}
    <ul className="photo-editor-list">{photos.map((photo,index)=><li key={photo.id}>
      <ListingPhoto photo={photo}/>
      <div>{index===0&&<strong>{t('Cover photo')}</strong>}
        <label>{t('Photo description')}<input value={photo.alt} maxLength={160} disabled={locked}
          onChange={event=>{const alt=event.target.value;onChange(previous=>previous.map(item=>item.id===photo.id?{...item,alt}:item));}}/></label>
        <div className="listing-actions">
          <button type="button" disabled={locked||index===0} onClick={()=>move(index,index-1)}>{t('Move earlier')}</button>
          <button type="button" disabled={locked||index===photos.length-1} onClick={()=>move(index,index+1)}>{t('Move later')}</button>
          <button type="button" disabled={locked} onClick={()=>onChange(previous=>previous.filter(item=>item.id!==photo.id))}>{t('Remove photo')}</button>
        </div>
      </div>
    </li>)}</ul>
    {uploads.length>0&&<ul className="upload-status" aria-live="polite">{uploads.map(entry=><li key={entry.key}>
      <span>{entry.file.name}</span>
      {entry.error?<><span className="error">{t(entry.error)}</span>
        <button type="button" disabled={locked} onClick={()=>void send([entry])}>{t('Retry')}</button>
        <button type="button" disabled={locked} onClick={()=>setUploads(previous=>previous.filter(item=>item.key!==entry.key))}>{t('Remove photo')}</button>
      </>:<progress max="100" value={entry.progress} aria-label={t('Uploading photo')}/>}
    </li>)}</ul>}
  </fieldset>;
}


function CurrencySelect({value,onChange,choose=false}) {
  const {locale,t} = useLocale();
  const names = new Intl.DisplayNames(locale,{type:'currency'});
  return <select name="currency" value={value} onChange={onChange}>
    {choose&&<option value="">{t('Choose a currency')}</option>}
    <optgroup label={t('Fiat currencies')}>
      {fiatCurrencies.map(code=><option key={code} value={code}>{code} · {names.of(code)}</option>)}
    </optgroup>
    <optgroup label={t('Cryptocurrencies')}>
      <option value="BTC">{t('Bitcoin (BTC)')}</option>
      <option value="SATS">{t('Satoshis (sats)')}</option>
      <option value="ETH">{t('Ether (ETH)')}</option>
    </optgroup>
  </select>;
}

function ListingEditor({item,enabled,ipfsPhotos,ListingPlacement,onExit,onSave,importing=false,onSkip,onPublished}) {
  const {locale,t}=useLocale();
  const draft=item.status==='draft';
  const [version,setVersion]=useState(item.version);
  const [fields,setFields]=useState(()=>({
    title:item.title||'',description:item.description||'',price:item.price||'',currency:item.currency||(importing?'':'EUR'),
    condition:item.condition||(importing?'':'used'),pickup_area:item.pickup_area||'',shipping:item.shipping||false,country:item.country||'',city:item.city||''
  }));
  const [market,setMarket]=useState(()=>item.market_id?{id:item.market_id,name:item.market_name,slug:item.market_slug,approved:item.market_approved,market_group:item.market_group,country:item.market_country,city:item.market_city}:null);
  const [category,setCategory]=useState(()=>item.category_id?{id:item.category_id,name:item.category_name,template_key:item.category_template}:null);
  const [photos,setPhotos]=useState(item.photos||[]);
  const [tags,setTags]=useState(item.tags||[]);
  const [preview,setPreview]=useState(false);
  const previewButton=useRef(null);
  const previewPanel=useRef(null);
  useEffect(()=>{
    if(!preview)return;
    previewPanel.current?.focus({preventScroll:true});
    previewPanel.current?.scrollIntoView({block:'start'});
  },[preview]);
  function closePreview(){
    setPreview(false);
    previewButton.current?.focus();
  }
  const [busy,setBusy]=useState(false);
  const saving=useRef(false);
  const [uploading,setUploading]=useState(false);
  const [notice,setNotice]=useState(null);
  const snapshot=JSON.stringify({fields,market:market?.id,category:category?.id,photos,tags});
  const savedSnapshot=useRef(snapshot);
  function back(){
    if(saving.current||uploading)return;
    if(importing){onExit();return;}
    if(savedSnapshot.current!==snapshot&&!window.confirm(t('Discard unsaved changes?')))return;
    onExit('');
  }
  const update=event=>{
    const {name,value,type,checked}=event.target;
    setFields(previous=>({...previous,[name]:type==='checkbox'?checked:value}));
  };
  const amount=fields.price.replace(',','.');
  const validAmount=priceUnits(amount,fields.currency)!==null;
  const missing=!market?.approved||!category||fields.title.trim().length<2||fields.description.trim().length<2||
    !validAmount||!['used','new','refurbished'].includes(fields.condition);
  async function save(publish) {
    if(saving.current||uploading)return;
    if(publish&&missing){setNotice({error:true,text:importing?'Check the title, description, price, currency, condition, market, and category.':'Add a market, category, title, description, and valid price.'});return;}
    saving.current=true;
    setBusy(true);setNotice(null);
    try{
      const labels=tags.map(tag=>({label:tag.label.trim(),translations:Object.fromEntries(
        Object.entries(tag.translations).filter(([,value])=>value.trim())
      )})).filter(tag=>tag.label || Object.keys(tag.translations).length);
      if(importing){
        await api('listings',{data:{...fields,price:amount,id:item.id,market:market.id,category:category.id,tags:labels}});
        onPublished();
        return;
      }
      const response=await api(draft?(publish?'publish-draft':'save-draft'):'update-listing',{data:{
        ...fields,price:amount,id:item.id,version,market:market?.id,category:category?.id,photos,tags:labels
      }});
      setVersion(response.version);
      savedSnapshot.current=snapshot;
      if(publish)onExit(draft?'Listing published.':'Changes saved.');
      else {setNotice({text:'Draft saved.'});onSave();}
    }catch(error){setNotice({error:true,text:error.message});}
    finally{saving.current=false;setBusy(false);}
  }
  const locked=busy||uploading;
  return <>
    <button type="button" className="back" disabled={locked} onClick={back}>{t('Back to your listings')}</button>
    {!importing&&<h2>{t('Listing editor')}</h2>}
    <div className="listing-editor">
    <div className="editor-form">
    <ListingPlacement market={market} category={category} locked={locked}
      selectMarket={value=>{setMarket(value);setCategory(null);}} selectCategory={setCategory}/>
    <form className="editor-form" onSubmit={event=>{event.preventDefault();if(!importing)void save(true);}}>
      {importing ? <p className="muted">{t('Add photos from Edit after publishing.')}</p> :
        <PhotoEditor id={item.id} photos={photos} onChange={setPhotos} enabled={enabled} onBusy={setUploading} locked={locked}/>}
      <fieldset className="listing-fields" disabled={busy}><legend>{t('Item details')}</legend>
        <label>{t('Title')}<input name="title" value={fields.title} maxLength={120} onChange={update}/></label>
        <label>{t('Description')}<textarea name="description" value={fields.description} maxLength={3000} rows={5} onChange={update}/></label>
        <label>{t('Condition')}<select name="condition" value={fields.condition} onChange={update}>
          {importing&&<option value="">{t('Choose a condition')}</option>}
          <option value="used">{t('Used')}</option><option value="new">{t('New')}</option><option value="refurbished">{t('Refurbished')}</option>
        </select></label>
      </fieldset>
      <TagEditor tags={tags} change={setTags} locked={locked}/>
      <fieldset className="listing-fields" disabled={busy}><legend>{t('Price and delivery')}</legend>
        <div className="fields">
          <label>{t('Price')}<input name="price" inputMode={currencyPrecision(fields.currency)===0?'numeric':'decimal'}
            value={fields.price} onChange={update} maxLength={maxPriceInputLength}/></label>
          <label>{t('Currency')}<CurrencySelect value={fields.currency} onChange={update} choose={importing}/></label>
        </div>
        <LocationFields country={fields.country} city={fields.city} empty="Use market location"
          onCountry={country=>setFields(previous=>({...previous,country,city:''}))}
          onCity={city=>setFields(previous=>({...previous,city}))}/>
        <label>{t('Pickup area')}<input name="pickup_area" value={fields.pickup_area} onChange={update} maxLength={120}/></label>
        <label className="shipping-choice"><input type="checkbox" name="shipping" checked={fields.shipping} onChange={update}/>{t('Shipping available')}</label>
      </fieldset>
      <div className="editor-footer listing-actions">
        {importing ? <>
          <button type="button" className="primary" disabled={locked} onClick={()=>void save(true)}>{t('Approve and publish')}</button>
          <button type="button" disabled={locked} onClick={onSkip}>{t('Skip item')}</button>
        </> : <>
          <button type="submit" className="primary" disabled={locked}>{t(draft?'Publish listing':'Save changes')}</button>
          {draft&&<button type="button" disabled={locked} onClick={()=>void save(false)}>{t('Save draft')}</button>}
        </>}
        <button type="button" className="preview-toggle" ref={previewButton} aria-expanded={preview}
          aria-controls="buyer-preview" onClick={()=>setPreview(value=>!value)}>{t('Preview')}</button>
        {notice&&<p role={notice.error?'alert':'status'} className={notice.error?'error':'success'}>{t(notice.text)}</p>}
      </div>
      {ipfsPhotos&&photos.length>0&&<p className="muted">{t('Public photos may remain on IPFS after you remove them from Kioski.')}</p>}
    </form>
    </div>
    <aside className={'buyer-preview'+(preview?' preview-open':'')} aria-label={t('Buyer preview')}
      id="buyer-preview" ref={previewPanel} tabIndex={-1}>
      <div className="preview-heading"><h2>{t('Buyer preview')}</h2>
        <button type="button" className="preview-close" onClick={closePreview}>{t('Hide preview')}</button>
      </div>
      {photos[0]&&<ListingPhoto photo={photos[0]} size="detail"/>}
      <h3>{fields.title||t('Untitled item')}</h3>
      {validAmount&&<strong>{price({...fields,price:amount},locale)}</strong>}
      <p className="description">{fields.description}</p>
      <ListingTags tags={tags.filter(tag=>tag.label.trim())}/>
      <LocationLabel country={fields.country||market?.country} city={fields.country?fields.city:market?.city}/>
      {fields.pickup_area&&<p>{t('Pickup area')} {fields.pickup_area}</p>}
      {fields.shipping&&<p>{t('Shipping available')}</p>}
    </aside>
  </div></>;
}

function EditListing({id,...props}) {
  const {t}=useLocale();
  const {result,error}=useResource(path('my-listing',{id}));
  if(error)return <p role="alert">{t(error)}</p>;
  if(!result)return <p role="status">{t('Loading listing…')}</p>;
  return <ListingEditor item={result} {...props}/>;
}

export function ListingWorkspace({revision,changed,enabled,ipfsPhotos,ListingPlacement}) {
  const {locale,t}=useLocale();
  const [status,setStatus]=useState('');
  const [search,setSearch]=useState('');
  const [editing,setEditing]=useState(null);
  const [importing,setImporting]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState(null);
  const newDraftId=useRef(null);
  const inventory=useRef(null);
  useEffect(()=>{
    function closeOutside(event){
      const open=inventory.current?.querySelector('details[open]');
      if(open&&!open.contains(event.target))open.open=false;
    }
    document.addEventListener('pointerdown',closeOutside);
    return ()=>document.removeEventListener('pointerdown',closeOutside);
  },[]);
  function open(id){setEditing(id);setNotice(null);window.scrollTo(0,0);}
  async function create(){
    if(busy)return;
    setBusy(true);setNotice(null);
    try{
      newDraftId.current??=crypto.randomUUID();
      const draft=await api('create-draft',{data:{id:newDraftId.current}});
      newDraftId.current=null;
      open(draft.id);changed();
    }catch(error){setNotice({error:true,text:error.message});}
    finally{setBusy(false);}
  }
  async function runAction(item,action,menu){
    if(busy)return;
    const deleting=action==='delete';
    menu.open=false;
    menu.querySelector('summary')?.focus();
    if(deleting&&!window.confirm(t('Permanently delete this draft and its photos?')))return;
    if(action==='sold'&&!window.confirm(t('Mark this item sold? Buyers will no longer see it.')))return;
    setBusy(true);setNotice(null);
    try{
      await api(deleting?'delete-draft':'listing-state',{data:{id:item.id,version:item.version,action}});
      changed();setNotice({text:deleting?'Draft deleted.':'Listing updated.'});
    }catch(error){setNotice({error:true,text:error.message});}
    finally{setBusy(false);}
  }
  if(editing)return <section className="seller-workspace">
    <EditListing key={editing} id={editing} enabled={enabled} ipfsPhotos={ipfsPhotos} ListingPlacement={ListingPlacement}
      onSave={changed} onExit={text=>{setEditing(null);setNotice(text?{text}:null);changed();window.scrollTo(0,0);}}/>
  </section>;
  if(importing)return <ListingCsv Editor={ListingEditor} {...{ListingPlacement,changed}}
    onClose={()=>{setImporting(false);window.scrollTo(0,0);}}/>;
  return <section className="seller-workspace">
    <div className="seller-heading"><h2>{t('Your listings')}</h2>
      <div className="listing-actions">
        <button type="button" disabled={busy} onClick={()=>{setImporting(true);window.scrollTo(0,0);}}>{t('Import CSV')}</button>
        <button type="button" className="primary" disabled={busy} onClick={create}>{t('New listing')}</button>
      </div>
    </div>
    <div className="seller-filters">
      <Search label={t('Search listings')} maxLength={120} onSearch={setSearch}/>
      <label>{t('Listing status')}<select value={status} onChange={event=>setStatus(event.target.value)}>
        <option value="">{t('All statuses')}</option>
        {states.map(value=><option key={value} value={value}>{t(labels[value])}</option>)}
      </select></label>
    </div>
    {notice&&<p role={notice.error?'alert':'status'}>{t(notice.text)}</p>}
    <Paged route="my-listings" query={{q:search,status}} revision={revision} empty="No listings match."
      render={items=><ul ref={inventory} className="seller-inventory">{items.map(item=>{
        const canDelete=!item.moderated&&!item.under_review&&
          (item.status==='draft'||(item.status==='archived'&&item.archived_from==='draft'));
        const available=canDelete?[...actions[item.status],'delete']:actions[item.status];
        return <li key={item.id} className="inventory-row">
          <div className="inventory-summary">
            {item.cover?<ListingPhoto photo={item.cover}/>:<span className="photo-placeholder" aria-hidden="true"/>}
            <div className="inventory-title"><strong>{item.title||t('Untitled item')}</strong>
              {item.market&&<span className="muted">{t(item.market)}</span>}</div>
          </div>
          <div className="inventory-status">
            <span className="inventory-state">{t(labels[item.status])}</span>
            {item.price!==null&&item.currency&&<strong>{price(item,locale)}</strong>}
            {item.moderated&&<span className="muted">{t(item.under_review?'Listing hidden pending review.':'Hidden by moderation')}</span>}
          </div>
          <div className="listing-actions">
            {!item.under_review&&['draft','active','paused'].includes(item.status)&&<button type="button" onClick={()=>open(item.id)}>{t('Edit')}</button>}
            {item.status==='active'&&!item.moderated&&<a href={listingPath(item.id)}>{t('View listing')}</a>}
            <details className="inventory-menu" name="inventory-actions" onKeyDown={event=>{
              if(event.key!=='Escape'||!event.currentTarget.open)return;
              event.currentTarget.open=false;
              event.currentTarget.querySelector('summary')?.focus();
            }}>
              <summary>{t('Actions')}</summary>
              <div className="inventory-menu-content">
                {available.map(action=><button key={action} className={action==='delete'?'delete-draft':undefined}
                  disabled={busy} type="button" onClick={event=>void runAction(item,action,event.currentTarget.closest('details'))}>
                  {t(actionLabel[action])}
                </button>)}
              </div>
            </details>
          </div>
        </li>;
      })}</ul>}/>
  </section>;
}
