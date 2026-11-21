import React, {lazy, Suspense, useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {LoginPanel, EmailSignIn, EthereumSignIn} from './shared/login/LoginPanel.jsx';
import {useSharedSignIn} from '../shared/sso/useSharedSignIn.jsx';
import {ActionForm, api, Paged, path, price, Search, useResource} from './client.jsx';
import {LocaleProvider, useLocale} from './locale.jsx';
import {categoryLabel, categoryTemplates} from '../shared/category-templates.mjs';
import {ListingContactOptions, SellerContactSettings} from './seller-contact.jsx';
import {ListingPhoto, ListingTags, ListingWorkspace} from './listing-workspace.jsx';
import {FlagListing, ListingReports} from './listing-moderation.jsx';
import {PublicReport, PublicReportQueue} from './public-reports.jsx';
import {moderationPath,reportLink,reportPath} from '../shared/report-routes.mjs';
import {RoleManagement} from './role-management.jsx';
import {BuyerCart, CartButton, useBuyerCart} from './buyer-cart.jsx';
import {ForwardingSettings,SellerChatControls,SpamReports} from './chat-safety.jsx';
import {SiteFooter,SiteHeader} from './site-chrome.jsx';
import {Rating, Vendor, VendorPhotoSettings} from './vendor.jsx';
import {listingPath,marketPath,publicRoute,vendorPath} from '../shared/public-routes.mjs';
import {privacyPath,privacyTitle} from '../shared/privacy.mjs';
import {termsPath} from '../shared/terms.mjs';
import {browseMetadata,listingMetadata} from '../shared/discovery-head.mjs';
import {DiscoveryHead,useDiscoveryHead} from './discovery-head.jsx';
import {marketGroups} from '../shared/market-directory.mjs';
import {LocationLabel} from './location-fields.jsx';
import {readLocation,saveLocation} from './location-menu.jsx';
import {MarketDirectory} from './market-directory.jsx';
import {AppearanceSettings,useAppearance} from './appearance.jsx';
import {AgentAccess} from './agent-access.jsx';
import './style.css';

const LegalPage = lazy(() => import('./legal-page.jsx'));

function SignIn({methods, onSignIn}) {
  const {locale, t} = useLocale();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const sso = useResource('sso/status');
  async function run(action) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try { await action(); }
    catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }
  const emailControl = methods.email ? <EmailSignIn {...{email, code, challenge, busy, t}}
    onEmailChange={setEmail} onCodeChange={setCode}
    onReset={() => {setChallenge(''); setCode(''); setNotice('');}}
    onSubmit={event => {
      event.preventDefault();
      run(async () => {
        if (challenge) {
          await api('auth/verify-email', {data: {challenge, code}});
          onSignIn();
        } else {
          const result = await api('auth/email', {data: {email, locale}});
          setChallenge(result.challenge);
          setNotice('Check your email for a verification code.');
        }
      });
    }} /> : null;
  const wallet = methods.wallet ? <EthereumSignIn t={t} busy={busy} onClick={() => run(async () => {
    const provider = window.ethereum;
    if (!provider?.request) throw Error('Open Kioski in a browser with an Ethereum wallet.');
    const walletError = error => {
      throw Error(error?.code===4001 ? 'Wallet sign-in was cancelled.' : 'Could not sign in with Ethereum. Try again.');
    };
    const [address] = await Promise.resolve().then(()=>provider.request({method:'eth_requestAccounts'})).catch(walletError);
    if (!address) throw Error('Select an account in your wallet.');
    const [{signInProof}, challenge] = await Promise.all([
      import('./wallet-sign-in.mjs'), api('auth/nonce', {data: {}})
    ]);
    await api('auth/wallet', {data:await signInProof(provider,address,challenge).catch(walletError)});
    onSignIn();
  })} /> : null;
  const returnTo = location.pathname + location.search;
  const shared = sso.result?.configured ? <p><a href={path('/api/sso/start', {mode: 'resume', return_to: returnTo})}>
    {t('Continue with Bittrees')}</a></p> : null;
  return <LoginPanel product="Kioski" t={t} email={emailControl} wallet={wallet}
    description={t(emailControl && wallet ? 'Use your email address or Ethereum wallet.' : wallet ? 'Use your Ethereum wallet.' :
      emailControl ? 'Use your email address.' : 'Use a shared Bittrees session.')}
    notice={notice ? <span role="status">{t(notice)}</span> : null}
    footer={<>{shared}<p>{t('Your first sign-in creates a buyer account. You can add a seller profile when you’re ready to list goods.')}</p>
      <p><a href={privacyPath}>{t(privacyTitle)}</a></p>
      {!emailControl && !wallet && !shared && <p>{t('Account sign-in is currently unavailable.')}</p>}</>} />;
}

function MarketPicker({market,select}) {
  const {t}=useLocale();
  const {result,error}=useResource('markets');
  return <div className="picker">
    <label>{t('Market')}<select aria-label={t('Market')} value={market?.approved?market.id:''}
      onChange={event=>select(result?.items.find(item=>item.id===event.target.value)||null)}>
      <option value="">{t('Choose an approved market')}</option>
      {result?.items.map(item=><option key={item.id} value={item.id}>{t(marketGroups[item.market_group]?.label||item.name)}</option>)}
    </select></label>
    {error&&<p role="alert">{t(error)}</p>}
    {market&&!market.approved&&<p role="status">{t('Choose an approved market to publish this listing.')}</p>}
  </div>;
}

function CategoryPicker({market, category, select, revision}) {
  const {locale, t} = useLocale();
  if (!market) return null;
  if (category) return <p><strong>{categoryLabel(category.name, category.template_key, locale)}</strong> <button type="button" onClick={() => select(null)}>{t('Change category')}</button></p>;
  return <Paged key={market.id} route="categories" query={{market: market.id}} cursor="after" revision={revision}
    empty="This market has no categories yet." render={items => <ul className="tags" aria-label={t('Categories')}>
      {items.map(item => <li key={item.id}><button type="button" onClick={() => select(item)}>{categoryLabel(item.name, item.template_key, locale)}</button></li>)}</ul>} />;
}

function Browse({open,revision,cart,place,changeLocation}) {
  const {locale,t}=useLocale();
  const [address,setAddress]=useState(()=>publicRoute(location).market);
  const selected=useResource(address?path('market',{slug:address}):null);
  const [picked,setPicked]=useState(null);
  const market = picked || (address ? selected.result : null);
  const metadata = browseMetadata(market);
  const marketName = market && t(marketGroups[market.market_group]?.label || market.name);
  if (locale!=='en') metadata.title = marketName ? marketName+' | Kioski' : t('Kioski · Marketplace for goods');
  useDiscoveryHead(address && !market?.approved ?
    {title:selected.error || market ? t('Page unavailable')+' | Kioski' : 'Kioski'} : metadata,
    address && !market && !selected.error ? marketPath(address) : undefined);
  const [category,setCategory]=useState(null);
  const [template,setTemplate]=useState(()=>{
    const key=new URLSearchParams(location.search).get('template');
    return Object.hasOwn(categoryTemplates,key)?key:'';
  });
  const [search,setSearch]=useState('');
  const heading=useRef(null);
  function navigate(target, href) {
    const current = location.pathname + location.search + location.hash;
    if (current !== href) history.pushState(null, '', href);
    setAddress(null);
    setPicked(target.market || null);
    setTemplate(target.template || '');
    setCategory(null);
    setSearch('');
    requestAnimationFrame(() => {
      heading.current?.focus({preventScroll:true});
      window.scrollTo(0, 0);
    });
  }
  const directoryHref = path('/', place);
  const marketHref = market => path(marketPath(market.slug), place);
  const categoryHref = template => path('/', {...place, template});
  if (!address && !market && !template) return <section className="market-directory" id="market-directory">
    <header className="directory-heading"><h1 ref={heading} tabIndex={-1}>{t('Markets')}</h1></header>
    <MarketDirectory revision={revision} {...{marketHref,categoryHref}}
      selectMarket={market => navigate({market}, marketHref(market))}
      selectTemplate={template => navigate({template}, categoryHref(template))}/>
  </section>;

  const title = category ? categoryLabel(category.name,category.template_key,locale) :
    categoryTemplates[template]?.[locale] || t(marketGroups[market?.market_group]?.label || market?.name || 'Listings');
  return <section className="listings directory-listings" id="listings">
    <header className="directory-heading">
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      <a href={directoryHref} onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigate({}, directoryHref);
      }}>{t('All markets')}</a>
    </header>
    {selected.error && <p role="alert">{t(selected.error)}</p>}
    {address && !market && !selected.error && <p role="status">{t('Loading…')}</p>}
    {(market || template) && <>
      {place.country&&<div className="browse-context"><LocationLabel {...place}/>
        <button type="button" onClick={changeLocation}>{t('Change location')}</button></div>}
      <div className="browse-controls"><Search label={t('Search listings')} maxLength={120} onSearch={setSearch}/>
        {market&&<CategoryPicker market={market} category={category} select={setCategory} revision={revision}/>}</div>
      <Paged key={[market?.id,category?.id,template,search,place.country,place.city].join('/')} route="listings" revision={revision}
        query={{market:market?.id,category:category?.id,template:market?null:template,q:search,...place}}
        empty="No listings here yet." render={items=><ul className="listing-list">{items.map(item=><li key={item.id}><article>
          {item.cover&&<ListingPhoto photo={item.cover}/>}
          <p className="muted">{t(item.market)} / {categoryLabel(item.category,item.category_template,locale)}</p>
          <h3><a href={path(listingPath(item.id), place)} onClick={event=>{
            if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
            event.preventDefault();open(item.id);
          }}>{item.title}</a></h3>
          <p className="description">{item.description}</p><ListingTags tags={item.tags}/>
          <p className="listing-meta"><strong>{price(item,locale)}</strong><span>{t(item.condition)}</span></p>
          <LocationLabel country={item.country} city={item.city}/><CartButton item={item} cart={cart}/>
        </article></li>)}</ul>}/>
    </>}
  </section>;
}

function Listing({listing, account, signIn, openThread, changed, cart, canFlag, openVendor}) {
  const {locale, t} = useLocale();
  const {result: item, error} = useResource(path('listing', {id: listing}));
  useDiscoveryHead(item ? listingMetadata(item) : {title:error ? t('Page unavailable')+' | Kioski' : 'Kioski'},
    !item && !error ? listingPath(listing) : undefined);
  const [messageId] = useState(() => crypto.randomUUID());
  const [flagged, setFlagged] = useState(false);
  const chat = useRef(null);
  useEffect(() => {
    if (item&&location.hash==='#chat') {
      chat.current?.focus({preventScroll:true});
      chat.current?.scrollIntoView({block:'start'});
    }
  },[item,account]);
  if (error) return <p role="alert">{t(error)}</p>;
  if (flagged) return <p className="panel" role="status">{t('Listing hidden pending review.')}</p>;
  if (!item) return <p role="status">{t('Loading listing…')}</p>;
  return <article className="panel">
    <p className="muted">{t(item.market)} / {categoryLabel(item.category, item.category_template, locale)}</p>
    <h1>{item.title}</h1>
    <p className="listing-meta"><strong>{price(item, locale)}</strong><span>{t(item.condition)}</span></p>
    {item.photos?.length>0 && <div className="listing-gallery">{item.photos.map(photo=><ListingPhoto key={photo.id} photo={photo} size="detail"/>)}</div>}
    <p className="description">{item.description}</p>
    <ListingTags tags={item.tags}/>
    <p><LocationLabel country={item.country} city={item.city}/></p>
    {item.pickup_area&&<p>{t('Pickup area')} {item.pickup_area}</p>}
    {item.shipping&&<p>{t('Shipping available')}</p>}
    <p>{t('Listed by')} <strong>{item.seller_name}</strong></p>
    <div className="listing-actions">
      <CartButton item={item} cart={cart}/>
      {item.vendor_id&&<a className="profile-link" href={vendorPath(item.vendor_id)} onClick={event=>{
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openVendor(item.vendor_id);
      }}>{t('View seller profile')}</a>}
    </div>
    <section className="subsection" id="chat" ref={chat} tabIndex={-1}>
      <h2>{t('Kioski Chat')}</h2>
      {account ? <><ActionForm button="Send message" onSubmit={async data => {
        const value = await api('contact', {data: {listing, messageId, message: data.message}});
        changed(); openThread(value.thread_id);
      }}>
        <label>{t('Your message')}<textarea name="message" required minLength={2} maxLength={2000} rows={4} /></label>
        <p className="muted">{t('Your message goes to the seller’s Kioski inbox.')}</p>
      </ActionForm>
        <ListingContactOptions listing={listing} title={item.title} />
      </> : <button type="button" className="primary" onClick={signIn}>{t('Sign in to contact seller')}</button>}
    </section>
    <Rating type="listing" id={listing} summary={item.rating} {...{account,signIn}} />
    <p><a className="report-link" href={reportLink('listing', listing)}>{t('Report this listing')}</a></p>
    {account&&canFlag&&<FlagListing listing={listing} onFlagged={()=>setFlagged(true)}/>}
  </article>;
}

function ListingPlacement({market,category,selectMarket,selectCategory,locked}) {
  const {t}=useLocale();
  return <fieldset className="listing-fields" disabled={locked}><legend>{t('Market and category')}</legend>
    <MarketPicker market={market} select={selectMarket}/>
    {market?.approved&&<CategoryPicker market={market} category={category} select={selectCategory}/>}
  </fieldset>;
}

function Sell({account, revision, changed, enabled, ipfsPhotos, canVerifyEmail}) {
  const {t} = useLocale();
  const [section, setSection] = useState(()=>new URLSearchParams(location.search).get('seller')==='profile'?'profile':'listings');
  const profile = <section className="subsection"><h2>{t(account.seller_name ? 'Seller profile' : 'Create a seller profile')}</h2>
    <ActionForm button="Save vendor profile" onSubmit={async data => {await api('seller', {data}); changed();}}>
      <label>{t('Public seller name')}<input name="name" required minLength={2} maxLength={80} defaultValue={account.seller_name || ''} /></label>
      <label>{t('Public vendor bio')}<textarea name="bio" maxLength={500} rows={3} defaultValue={account.vendor_bio || ''}/></label>
      <label>{t('Website (optional)')}
        <input name="website" type="url" maxLength={2048} autoComplete="url" placeholder="https://example.com"
          defaultValue={account.vendor_website || ''}/>
      </label>
    </ActionForm>
    {account.seller_name&&<VendorPhotoSettings photoId={account.vendor_photo_id} changed={changed}/>}
    {account.seller_name&&account.vendor_id&&<p><a className="profile-link" href={vendorPath(account.vendor_id)}>{t('View public profile')}</a></p>}
  </section>;
  return <section className="panel seller-desk">
    <h1>{t('Seller desk')}</h1>
    {account.seller_name ? <>
      <nav aria-label={t('Seller desk')} className="seller-nav">
        {[['listings','Your listings'],['profile','Seller profile']].map(([key,label])=>
          <button type="button" key={key} aria-pressed={section===key} onClick={()=>setSection(key)}>{t(label)}</button>)}
      </nav>
      <div hidden={section!=='listings'}><ListingWorkspace {...{revision,changed,enabled,ipfsPhotos,ListingPlacement}}/></div>
      {section==='profile'&&<>{profile}<SellerContactSettings canVerifyEmail={canVerifyEmail}/></>}
    </> : profile}
  </section>;
}

function Inbox({thread, folder, openThread, showFolder, revision, changed}) {
  const {locale, t} = useLocale();
  const [before, setBefore] = useState(null);
  const [messageId, setMessageId] = useState(() => crypto.randomUUID());
  const [reportMessage,setReportMessage] = useState(null);
  const [folderBusy,setFolderBusy] = useState(false);
  const [folderError,setFolderError] = useState('');
  const [replySent,setReplySent] = useState(false);
  const {result, error, status} = useResource(thread ? path('thread', {id: thread, before}) : null, revision);
  async function moveChat(action) {
    if (folderBusy || !result) return;
    if (action==='delete' && !window.confirm(t('Delete your copy of this chat? The other person keeps theirs.'))) return;
    setFolderBusy(true);
    setFolderError('');
    try {
      await api('chat-folder',{data:{thread,action,...(action==='delete'&&{through:result.latest_sequence})}});
      changed();
      openThread(null);
    } catch (failure) {
      setFolderError(failure.message);
    } finally {
      setFolderBusy(false);
    }
  }
  return <section className="panel"><h1>{t('Inbox')}</h1>
    {!thread&&<ForwardingSettings/>}
    {!thread ? <>
      <nav className="chat-folder-actions" aria-label={t('Chat folders')}>
        <button type="button" aria-pressed={folder==='inbox'} onClick={()=>showFolder('inbox')}>{t('Inbox')}</button>
        <button type="button" aria-pressed={folder==='archived'} onClick={()=>showFolder('archived')}>{t('Archived chats')}</button>
      </nav>
      <Paged key={folder} route="inbox" query={{folder}} revision={revision}
      empty={folder==='archived'?'You have no archived chats.':'You have no conversations yet.'}
      render={items => <ul className="plain-list">{items.map(item => <li key={item.id}>
        <button type="button" onClick={() => openThread(item.id)}>{item.title}</button>
        <span className="muted">{t(item.buying ? 'Buying' : 'Selling')}</span>
      </li>)}</ul>} />
    </> : <>
      <div className="chat-folder-actions">
        <button type="button" disabled={folderBusy} onClick={() => openThread(null)}>
          {t(folder==='archived'?'Back to archived chats':'All conversations')}
        </button>
        {result&&<>
          <button type="button" disabled={folderBusy} onClick={()=>void moveChat(result.archived?'restore':'archive')}>
            {t(result.archived?'Move to inbox':'Archive chat')}
          </button>
          <button type="button" className="delete-chat" disabled={folderBusy} onClick={()=>void moveChat('delete')}>
            {t('Delete chat')}
          </button>
        </>}
      </div>
      {folderError&&<p role="alert">{t(folderError)}</p>}
      {error && <p role="alert">{t(error)}</p>}
      {status===404 && <div className="subsection">
        <p>{t('If you received this conversation on another account, sign in with that account.')}</p>
        <ActionForm button="Switch account" onSubmit={async () => {
          await api('auth/logout', {data: {}});
          window.location.reload();
        }}/>
      </div>}
      {!result && !error && <p role="status">{t('Loading conversation…')}</p>}
      {result && <>
        <h2>{result.title}</h2>
        <ul className="messages">{[...result.items].reverse().map(item => <li key={item.sequence} className={item.mine ? 'mine' : ''}>
          <span>{t(item.mine ? 'You' : result.buying ? 'Seller' : 'Buyer')}</span>
          <p>{item.body}</p>
          <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString(locale)}</time>
          {!result.buying&&!item.mine&&!result.reported&&<button type="button" className="report-message"
            onClick={()=>setReportMessage(item)}>{t('Report spam')}</button>}
        </li>)}</ul>
        {result.next && <button type="button" onClick={() => setBefore(result.next)}>{t('Older messages')}</button>}
        {before && <button type="button" onClick={() => setBefore(null)}>{t('Latest messages')}</button>}
        {result.blocked&&<p role="status">{t('Messaging is blocked for this conversation.')}</p>}
        {!result.blocked&&<ActionForm button="Send reply" complete="" onSubmit={async (data, form) => {
          setReplySent(false);
          await api('reply', {data: {...data, thread, messageId}}); form.reset();
          setBefore(null); setMessageId(crypto.randomUUID()); setReplySent(true); changed();
        }}>
          <label>{t('Reply')}<textarea name="message" required minLength={2} maxLength={2000} rows={3} /></label>
        </ActionForm>}
        {!result.buying&&<SellerChatControls {...{thread,result,changed,reportMessage}} clearReport={()=>setReportMessage(null)}/>}
      </>}
      {replySent&&<p role="status" className="success">{t('Message sent.')}</p>}
    </>}
  </section>;
}

function Moderation() {
  const {t} = useLocale();
  return <section className="panel"><h1>{t('Listing moderation')}</h1>
    <PublicReportQueue/>
    <ListingReports/>
    <ActionForm button="Apply visibility decision" onSubmit={async data => {
      await api('moderate', {data: {id: data.id, hidden: data.action === 'hide', reason: data.reason}});
    }}>
      <label>{t('Listing ID')}<input name="id" required maxLength={36} /></label>
      <label>{t('Visibility')}<select name="action"><option value="hide">{t('Hide')}</option><option value="restore">{t('Restore')}</option></select></label>
      <label>{t('Reason')}<textarea name="reason" required minLength={2} maxLength={500} /></label>
    </ActionForm>
    <SpamReports/>
  </section>;
}

function routeView(query) {
  if (location.pathname === reportPath || location.pathname === reportPath + '/') return 'report';
  if (location.pathname === moderationPath || location.pathname === moderationPath + '/') return 'moderate';
  if (location.pathname === privacyPath || location.pathname === privacyPath + '/') return 'privacy';
  if (location.pathname === termsPath || location.pathname === termsPath + '/') return 'terms';
  if (query.get('settings') === 'agent-access') return 'agent-access';
  return publicRoute(location).vendor ? 'vendor' : query.has('thread')||query.has('inbox')?'inbox':(query.has('saved') || query.has('cart'))?'cart':query.has('seller')?'sell':query.get('settings')==='appearance'?'settings':'browse';
}

const chatFolder = query => query.get('inbox') === 'archived' ? 'archived' : 'inbox';

function withLocation(target, place) {
  const url = new URL(target, location.origin);
  for (const key of ['country', 'city']) {
    if (place[key]) url.searchParams.set(key, place[key]);
    else url.searchParams.delete(key);
  }
  return url.pathname + url.search + url.hash;
}

function App() {
  const {t} = useLocale();
  const [place,setPlace]=useState(readLocation);
  const [view, setView] = useState(() => routeView(new URLSearchParams(location.search)));
  const [vendor, setVendor] = useState(() => publicRoute(location).vendor);
  const [listing, setListing] = useState(() => publicRoute(location).listing);
  const [browseRevision, resetBrowse] = useState(0);
  const [thread, setThread] = useState(() => new URLSearchParams(location.search).get('thread'));
  const [folder, setFolder] = useState(() => chatFolder(new URLSearchParams(location.search)));
  const [revision, setRevision] = useState(0);
  const [sessionRevision, setSessionRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [signInReturn, setSignInReturn] = useState('browse');
  const cart = useBuyerCart();
  const signInView = ['sell','inbox','moderate','roles','sign-in','agent-access'].includes(view);
  const {result: session, error} = useResource('session', sessionRevision, true);
  const account = session?.account;
  const {result:roleAccess,error:roleError} = useResource(account && session.moderation ? 'roles/access' : null,
    `${sessionRevision}:${view==='moderate'}`);
  const changed = () => setRevision(previous => previous + 1);
  const refresh = () => setSessionRevision(previous => previous + 1);
  useSharedSignIn(sessionRevision, session !== null);
  const appearance = useAppearance(account, refresh);

  useEffect(() => {
    const update = () => {
      const query = new URLSearchParams(location.search);
      const current = location.pathname + location.search + location.hash;
      const target = withLocation(current, place);
      if (target !== current) history.replaceState(history.state, '', target);
      setListing(publicRoute(location).listing);
      setVendor(publicRoute(location).vendor);
      setThread(query.get('thread'));
      setFolder(chatFolder(query));
      setView(routeView(query));
      resetBrowse(value => value + 1);
    };
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, [place]);

  function go(next, item = null, chat = false, nextFolder = null) {
    let target;
    if (next==='inbox') {
      const selected = nextFolder ?? (view==='inbox'?folder:'inbox');
      setFolder(selected);
      target = path('/',{thread:item,inbox:selected==='archived'?'archived':item?null:'1'});
    } else {
      target = next==='vendor' ? vendorPath(item) : item ? listingPath(item)+(chat?'#chat':'') :
        next==='cart'? '/?saved=1' : next==='sell' ? '/?seller=listings' : next==='settings' ? '/?settings=appearance' :
        next==='moderate' ? moderationPath : next==='agent-access' ? '/?settings=agent-access' : '/';
    }
    target = withLocation(target, place);
    const fromResults = next === 'browse' && item && view === 'browse' && !listing;
    if (location.pathname + location.search + location.hash !== target) {
      history.pushState(fromResults ? {fromResults:true} : null, '', target);
    }
    setView(next);
    setListing(next==='browse'?item:null);
    setVendor(next==='vendor'?item:null);
    setThread(next==='inbox'?item:null);
    if (next==='browse'&&!item) resetBrowse(value => value + 1);
    window.scrollTo(0, 0);
  }
  function updateLocation(next){
    saveLocation(next);
    setPlace(next);
    history.replaceState(history.state, '', withLocation(location.href, next));
  }
  function changeLocation(){
    const menu=document.querySelector('.location-menu');
    if(menu){menu.open=true;menu.querySelector('summary')?.focus();window.scrollTo(0,0);}
  }
  function openThread(value) {go('inbox',value);}
  const signIn = () => {
    setSignInReturn(view==='inbox'&&thread ? 'inbox' : view==='vendor' ? 'vendor' : 'browse');
    setView('sign-in');
    window.scrollTo(0, 0);
  };
  async function signOut() {
    try {await api('auth/logout',{data:{}});go('browse');refresh();}
    catch(error) {setNotice(error.message);}
  }
  const homeHref = path('/', place);
  const legalView = view==='terms'||view==='privacy';
  const pageTitle = {report:'Report a listing or seller', moderate:'Moderation', cart:'Saved items', inbox:'Inbox',
    sell:'Seller desk', settings:'Appearance', roles:'Manage roles', 'agent-access':'Agent access', 'sign-in':'Sign in'}[view];
  return <>
    {view !== 'browse' && view !== 'vendor' && !legalView && <DiscoveryHead metadata={{
      title:pageTitle ? t(pageTitle)+' | Kioski' : 'Kioski'
    }} />}
    <SiteHeader {...{view,account,go,signIn,signOut,place,homeHref}} onLocation={updateLocation} access={roleAccess} cartCount={cart.entries.length}/>
    <main>
      {notice && <p role="alert">{t(notice)}</p>}
      <p className={cart.notice?.visible?'cart-notice':'visually-hidden'} role="status">
        {cart.notice&&t(cart.notice.text)}
      </p>
      {view === 'browse' && (listing ? <>
        <button className="back" type="button" onClick={() => history.state?.fromResults ? history.back() : go('browse')}>{t('Back to listings')}</button>
        <Listing key={listing} openVendor={id=>go('vendor',id)} canFlag={session?.listingFlags} {...{listing, account, signIn, openThread, changed, cart}} />
      </> : <Browse key={browseRevision} open={id => go('browse', id)} revision={revision} cart={cart} {...{place,changeLocation}} />)}
      {legalView&&<Suspense fallback={<p role="status">{t('Loading…')}</p>}><LegalPage kind={view}/></Suspense>}
      {view==='vendor'&&vendor&&<Vendor key={vendor} id={vendor} openListing={id=>go('browse',id)} {...{account,signIn,cart,revision}} />}
      {view==='report'&&<PublicReport/>}
      {view==='settings'&&<AppearanceSettings {...{account,appearance}} ready={session!==null || Boolean(error)}/>}
      {view==='cart'&&<BuyerCart cart={cart} open={(id,chat)=>go('browse',id,chat)} browse={()=>go('browse')} revision={revision}/>}
      {signInView && !session && <p role="status">{t(error || 'Checking your account…')}</p>}
      {signInView && session && !account && <div className="sign-in"><SignIn methods={session.signIn}
        onSignIn={() => {if (view === 'sign-in') setView(signInReturn); refresh();}} /></div>}
      {view === 'sign-in' && account && <p>{t('You’re signed in.')} <button type="button" onClick={() => signInReturn==='vendor' ? go('vendor',vendor) : go('browse',listing)}>{t('Continue browsing')}</button></p>}
      {view === 'sell' && account && <Sell {...{account, revision, enabled:session.photos, ipfsPhotos:session.ipfsPhotos,
        canVerifyEmail:session.signIn.email, changed: () => {changed(); refresh();}}} />}
      {view === 'inbox' && account && <Inbox key={thread || 'inbox'} {...{thread, folder, openThread, revision, changed}}
        showFolder={next=>go('inbox',null,false,next)} />}
      {view === 'moderate' && account && (roleAccess?.moderation ? <Moderation /> :
        <p role="status">{t(session.moderation && !roleAccess && !roleError ? 'Checking your account…' : 'Kioski catalog authority required')}</p>)}
      {view === 'roles' && account && <RoleManagement access={roleAccess} />}
      {view === 'agent-access' && account && <AgentAccess seller={Boolean(account.seller_name)} />}
    </main>
    <SiteFooter homeHref={homeHref} appearanceHref={path('/', {settings:'appearance', ...place})}/>
  </>;
}

createRoot(document.getElementById('root')).render(<LocaleProvider><App /></LocaleProvider>);
