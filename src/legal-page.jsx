import React from 'react';
import {termsContactUrl, termsPath, termsTitle} from '../shared/terms.mjs';
import {privacyPath, privacyTitle} from '../shared/privacy.mjs';
import {reportPath} from '../shared/report-routes.mjs';
import {absolute} from '../shared/discovery-head.mjs';
import {DiscoveryHead} from './discovery-head.jsx';
import {legalDocument} from './legal/documents.mjs';
import {useLocale} from './locale.jsx';

export default function LegalPage({kind}) {
  const {locale,t} = useLocale();
  const {path,title,intro,sections,lang} = legalDocument(kind,locale);
  const privacy = path===privacyPath;
  return <article className="panel terms-page" lang={lang}>
    <DiscoveryHead metadata={{title:title+' | Kioski',text:intro,canonical:absolute(path)}}/>
    <h1>{title}</h1>
    <p>{intro}</p>
    <nav aria-label={t('On this page')}>
      <ul>{sections.map(({id,title})=><li key={id}><a href={'#'+id}>{title}</a></li>)}</ul>
    </nav>
    {sections.map(({id,title,paragraphs})=><section key={id} id={id} className="subsection">
      <h2>{title}</h2>
      {paragraphs.map(paragraph=><p key={paragraph}>{paragraph}</p>)}
    </section>)}
    <p><a href={termsContactUrl}>{t('Contact Bittrees')}</a>{t(privacy
      ? ' for privacy questions or to request access, correction, or deletion.'
      : ' for questions or legal notices.')}</p>
    {!privacy && <p><a href={reportPath}>{t('Report a listing or seller')}</a></p>}
    <p><a href={privacy ? termsPath : privacyPath}>{t(privacy ? termsTitle : privacyTitle)}</a></p>
  </article>;
}
