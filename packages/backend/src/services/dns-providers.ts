/** Where people manage their DNS, by the end of its name servers' names. */
const providers = [
  {
    id: 'cloudflare',
    nameServers: ['.ns.cloudflare.com'],
    name: 'Cloudflare',
    fields: { name: 'Name', value: 'Target' },
    guide:
      'https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-subdomain/',
    // Its proxy answers with its own addresses, which hides the record.
    note: 'Set Proxy status to DNS only, and keep it that way.',
  },
  {
    id: 'godaddy',
    nameServers: ['.domaincontrol.com'],
    name: 'GoDaddy',
    fields: { name: 'Name', value: 'Value' },
    guide: 'https://www.godaddy.com/help/add-a-cname-record-19236',
    note: null,
  },
  {
    id: 'namecheap',
    nameServers: ['.registrar-servers.com'],
    name: 'Namecheap',
    fields: { name: 'Host', value: 'Value' },
    guide:
      'https://www.namecheap.com/support/knowledgebase/article.aspx/9646/2237/how-to-create-a-cname-record-for-your-domain/',
    note: null,
  },
  {
    id: 'squarespace',
    nameServers: ['.squarespacedns.com'],
    name: 'Squarespace',
    fields: { name: 'Name', value: 'Data' },
    guide:
      'https://support.squarespace.com/hc/en-us/articles/215744668-Pointing-a-Squarespace-domain',
    note: null,
  },
  {
    id: 'ionos',
    nameServers: ['.ui-dns.com', '.ui-dns.org', '.ui-dns.de', '.ui-dns.biz'],
    name: 'IONOS',
    fields: { name: 'Host name', value: 'Points to' },
    guide:
      'https://www.ionos.com/help/domains/configuring-cname-records-for-subdomains/configuring-a-cname-record-for-a-subdomain/',
    note: null,
  },
  {
    id: 'porkbun',
    nameServers: ['.porkbun.com'],
    name: 'Porkbun',
    fields: { name: 'Host', value: 'Answer' },
    guide: 'https://kb.porkbun.com/article/200-how-to-create-a-subdomain',
    note: null,
  },
];

/** The provider these name servers belong to, if it is one we know. */
export function providerOf(nameServers: string[]) {
  return providers.find((provider) =>
    nameServers.some((server) =>
      provider.nameServers.some((end) => server.endsWith(end)),
    ),
  )?.id;
}

/** What to call a provider and the fields of its form for a new record. */
export function describeProvider(id: string | null) {
  const provider = providers.find((candidate) => candidate.id === id);

  if (!provider) {
    return null;
  }

  const { name, fields, guide, note } = provider;

  return { name, fields, guide, note };
}
