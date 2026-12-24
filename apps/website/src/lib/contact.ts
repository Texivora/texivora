/** Where people ask for access. The address needs an email routing rule. */
export const contactEmail = 'hello@texivora.com';

export const requestAccessLink = `mailto:${contactEmail}?subject=${encodeURIComponent('Texivora access request')}`;
