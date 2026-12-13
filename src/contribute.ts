// The public repo holds the application, provider profiles and contribution templates.
export const PUBLIC_REPO = 'https://github.com/pandemicsyn/sandboxwars';
export const CONTRIBUTING = `${PUBLIC_REPO}/blob/main/CONTRIBUTING.md`;

// Opens the "Add or update a sandbox provider" issue form, prefilled where possible.
export function providerIssue(fields: { change?: string; affected?: string } = {}) {
  const query = new URLSearchParams({ template: 'provider.yml', ...fields });
  return `${PUBLIC_REPO}/issues/new?${query}`;
}
