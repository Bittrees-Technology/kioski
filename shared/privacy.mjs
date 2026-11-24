export const privacyPath = '/privacy';
export const privacyTitle = 'Privacy Notice';
export const privacyIntro = 'Bittrees operates Kioski and is responsible for personal information it handles to provide the marketplace. This notice explains what Kioski collects, how it is used, and what other people can see.';

export const privacySections = [
  {
    id: 'information',
    title: 'Information Kioski collects',
    paragraphs: [
      'When you sign in, Kioski processes the email address or Ethereum wallet address you use. It checks email codes or wallet signatures and keeps verification and session records. Wallet sign-in uses a message signature. It does not ask for a seed phrase or private key or submit a blockchain transaction.',
      'Kioski stores the information you provide when you create markets or listings, edit your seller profile, save contact methods, send messages, rate a seller or listing, block a user, or file a report. It also processes technical information such as timestamps, IP addresses used to limit sign-in attempts, and security and service logs.'
    ]
  },
  {
    id: 'visibility',
    title: 'What other people can see',
    paragraphs: [
      'Public pages may show your seller name, bio, active listings, published photos, and rating averages and counts. Kioski does not display your sign-in email or wallet address as part of your public seller profile. Individual rater identities are not published.',
      'Sellers can choose to share contact details with signed-in buyers. A buyer who sees a contact detail can copy or share it. Kioski Chat messages are available to the participants. Authorized moderators may see material needed to review a report, such as a reported message excerpt. If a recipient turns on email forwarding, copies of new messages can be sent to their verified email address.'
    ]
  },
  {
    id: 'photos',
    title: 'Public photos and IPFS',
    paragraphs: [
      'Kioski may publish resized photos from active listings through IPFS, a distributed file network. Others may keep or serve copies. Removing a photo or hiding a listing on Kioski does not erase copies held by other gateways, caches, or users. Keep private details out of photos you intend to publish.'
    ]
  },
  {
    id: 'purposes',
    title: 'Why Kioski uses information',
    paragraphs: [
      'Kioski uses this information to provide sign-in, listings, seller profiles, ratings, contact options, and messaging. Where applicable, processing needed to provide the service you request is based on performing our agreement with you. Kioski uses security and moderation information in its legitimate interests to operate reliably, prevent abuse, and protect users. It also handles information to meet legal obligations and address legal claims. Where consent is the basis for processing, you can withdraw it.'
    ]
  },
  {
    id: 'providers',
    title: 'Service providers and third-party apps',
    paragraphs: [
      'Kioski uses Vercel for hosting, Neon for database storage, and Resend for verification emails and optional message forwarding. Where enabled, Bittrees Roles supports shared sign-in and staff permission checks. These services receive information needed for their functions. Kioski may also disclose information when legally required.',
      'When you open an external contact link or choose to verify an account through a third-party service, that service handles information under its own privacy terms. If you arrange payment outside Kioski, the payment provider or blockchain may process details of the transaction. Public blockchain records can remain visible independently of Kioski.',
      'Service providers and public networks may process information in other countries. You can contact Bittrees for information about applicable transfer safeguards.'
    ]
  },
  {
    id: 'storage',
    title: 'Cookies, browser storage, and retention',
    paragraphs: [
      'Kioski uses cookies for sign-in, session security, and shared sign-in preferences. Your browser stores your language and saved items locally and can remember recent listing selections for the browser session. You can clear these choices through your browser settings.',
      'If you opt in on the Kioski homepage, Google Analytics uses cookies and receives the public page address and browser data to measure visits. You can change your choice on the analytics preferences page hosted by Bittrees Insights.',
      'Sign-in challenges and sessions expire according to their security settings. Account, listing, chat, rating, and moderation records may be kept as needed to provide the service, prevent abuse, handle disputes, and meet legal obligations. Signing out ends the session. You can remove optional contact details in Seller Desk and turn off forwarding in Inbox. Removing data from Kioski cannot recall copies already sent by email or published through IPFS.'
    ]
  },
  {
    id: 'rights',
    title: 'Your choices and privacy rights',
    paragraphs: [
      'Depending on applicable law, you may be able to request access to your information, correction, deletion, restriction, or a portable copy. You may also have the right to object to certain uses and complain to your data protection authority. Bittrees may ask you to verify your identity before acting on a request.',
      'Updates to this notice will be posted here. Bittrees will provide additional notice where required.'
    ]
  }
];
