import * as managerPage from './manager.js';

export async function render(root, ctx) {
  return managerPage.render(root, { ...ctx, crmBase: '/admin/crm', crmAdmin: true });
}
