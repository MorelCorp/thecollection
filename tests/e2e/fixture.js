// Shared Playwright test: pretends the launch splash was already seen, so it does not eat the
// first click of specs that open the menu. splash.spec.js uses plain @playwright/test instead.
import { test as base, expect } from '@playwright/test';

export const test = base.extend({
  context: async ({ context }, use) => {
    await context.addInitScript(() => {
      try {
        sessionStorage.setItem('tc:splash-seen', '1');
      } catch {}
    });
    await use(context);
  },
});
export { expect };
