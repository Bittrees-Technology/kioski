import assert from 'node:assert/strict';
import test from 'node:test';
import {verificationEmail} from '../lib/verification-email.mjs';
import {categoryLabel, categoryTemplates} from '../shared/category-templates.mjs';
import {portuguese} from '../src/portuguese.mjs';
import {languages, translate} from '../src/translations.mjs';
import {legalDocument} from '../src/legal/documents.mjs';

test('each marketplace language covers the interface, category suggestions and verification email', () => {
  const sharedSpellings = {fr: new Set(['Description', 'Active']), de: new Set(['Moderation'])};
  const subjects = {
    en: 'Your Kioski sign-in code',
    'pt-PT': 'O seu código de acesso ao Kioski',
    es: 'Tu código de acceso a Kioski',
    fr: 'Votre code de connexion Kioski',
    de: 'Ihr Kioski-Anmeldecode',
    'zh-CN': 'Kioski 登录验证码'
  };
  for (const locale of Object.keys(languages)) {
    for (const key of Object.keys(portuguese)) {
      const text = translate(locale, key);
      assert.ok(typeof text === 'string' && text.length > 0, locale + ': ' + key);
      if (locale !== 'en' && !sharedSpellings[locale]?.has(key)) {
        assert.notEqual(text, key, locale + ': ' + key);
      }
    }
    for (const [key, labels] of Object.entries(categoryTemplates)) {
      assert.ok(labels[locale], locale + ': ' + key);
      assert.equal(categoryLabel(labels.en, key, locale), labels[locale]);
    }
    assert.equal(categoryLabel('Seller’s category', null, locale), 'Seller’s category');
    const email = verificationEmail(locale, '12345678');
    assert.equal(email.subject, subjects[locale]);
    assert.match(email.text, /12345678/);
  }
  assert.deepEqual(verificationEmail('unknown', '12345678'), verificationEmail('en', '12345678'));
});

test('every language has complete policies and translated footer and report links', () => {
  const labels = ['Terms', 'Privacy', 'Report a problem', 'Report a listing or seller', 'On this page',
    'Contact Bittrees', 'Listing or seller profile link', 'Reason', 'Send report', 'Report sent for review.',
    ' for privacy questions or to request access, correction, or deletion.', ' for questions or legal notices.'];
  for (const locale of Object.keys(languages).filter(key => key !== 'en')) {
    for (const label of labels) assert.notEqual(translate(locale,label),label,locale + ': ' + label);
    for (const kind of ['terms','privacy']) {
      const source = legalDocument(kind,'en');
      const policy = legalDocument(kind,locale);
      assert.equal(policy.lang,locale);
      assert.equal(policy.path,source.path);
      assert.notEqual(policy.title,source.title);
      assert.ok(policy.intro.trim() && policy.intro!==source.intro);
      assert.deepEqual(policy.sections.map(section=>section.id),source.sections.map(section=>section.id));
      policy.sections.forEach(({title,paragraphs},index) => {
        const original = source.sections[index];
        assert.ok(title.trim() && title!==original.title);
        assert.equal(paragraphs.length,original.paragraphs.length);
        paragraphs.forEach((text,i)=>assert.ok(text.trim() && text!==original.paragraphs[i]));
      });
    }
  }
});

test('seller desk, saved items, chat and sign-in feedback are localized', () => {
  const labels = [
    'Seller desk','New listing','Listing editor','Choose a valid listing action','Choose each photo once',
    'Choose a photo','Add photos','Choose a profile photo','Choose CSV file','Draft saved.','Website (optional)',
    'Saved items','Could not check availability. Your items are still saved.','Unavailable items',
    'Kioski Chat','Cancel','Send reply','Message sent.','Choose a block action.',
    'Choose a forwarding preference.','Your sign-in email is already verified.',
    'Wallet sign-in was cancelled.','Could not sign in with Ethereum. Try again.',
    'Kioski is temporarily unavailable.','Page unavailable'
  ];
  for (const locale of Object.keys(languages).filter(key=>key!=='en')) {
    for (const label of labels) assert.notEqual(translate(locale,label),label,locale+': '+label);
  }
});
