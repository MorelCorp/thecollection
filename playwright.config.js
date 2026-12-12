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
  ],
});
