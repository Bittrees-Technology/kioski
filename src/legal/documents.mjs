import {privacyIntro, privacyPath, privacySections, privacyTitle} from '../../shared/privacy.mjs';
import {termsIntro, termsPath, termsSections, termsTitle} from '../../shared/terms.mjs';
import {translate} from '../translations.mjs';
import german from './de.mjs';
import spanish from './es.mjs';
import french from './fr.mjs';
import portuguese from './pt-PT.mjs';
import chinese from './zh-CN.mjs';

const translations = {de:german, es:spanish, fr:french, 'pt-PT':portuguese, 'zh-CN':chinese};
const english = {
  terms:{path:termsPath,title:termsTitle,intro:termsIntro,sections:termsSections},
  privacy:{path:privacyPath,title:privacyTitle,intro:privacyIntro,sections:privacySections}
};

export function legalDocument(kind, locale) {
  const source = english[kind];
  const localized = translations[locale]?.[kind];
  if (!localized) return {...source,lang:'en'};

  return {
    path:source.path,
    title:translate(locale,source.title),
    lang:locale,
    intro:localized.intro,
    sections:source.sections.map(({id}) => {
      const [title,...paragraphs] = localized.sections[id];
      return {id,title,paragraphs};
    })
  };
}
