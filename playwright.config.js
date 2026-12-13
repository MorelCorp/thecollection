// End-to-end tests on an emulated iPhone. WebKit is Safari's engine; Chromium
// is there too because only it supports service-worker tests in Playwright.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4317;

// A terminal inside VS Code installed as a snap leaks the snap's GIO/GTK paths; WebKit
// then loads the snap's networking module and cannot load any page. Drop them.
for (const v of ['GIO_MODULE_DIR', 'GTK_PATH', 'LOCPATH']) delete process.env[v];

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 20_000,
  use: { baseURL: `http://127.0.0.1:${PORT}/` }, // 127.0.0.1: service worker on
  webServer: {
    command: `node scripts/serve.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: true,
  },
  projects: [
    { name: 'iphone-webkit', use: { ...devices['iPhone 15'] } },
    { name: 'iphone-chromium', use: { ...devices['iPhone 15'], browserName: 'chromium' } },
    // Big screens: only the generic game smoke test, the menu and splash checks (layout scales, fills the screen).
    {
      name: 'ipad-portrait',
      testMatch: /(games|menu-screens|splash)\.spec\.js/,
      use: { ...devices['iPad Pro 11'], viewport: { width: 1024, height: 1366 } },
    },
    {
      name: 'ipad-landscape',
      testMatch: /(games|menu-screens|splash)\.spec\.js/,
      use: { ...devices['iPad Pro 11'], viewport: { width: 1366, height: 1024 } },
    },
    {
      name: 'desktop',
      testMatch: /(games|menu-screens|splash)\.spec\.js/,
      use: { browserName: 'chromium', viewport: { width: 1920, height: 1080 }, hasTouch: false },
    },
  ],
});
