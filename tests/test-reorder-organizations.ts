import assert from "node:assert";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import process from "node:process";

import Fifo from "p-fifo";
import type {Page} from "playwright-core";
import test from "tape";
import {z} from "zod";

import * as setup from "./setup.ts";

async function startMockZulipServer(
  realmName: string,
): Promise<{server: http.Server; url: string}> {
  const server = http.createServer((request, response) => {
    const address = server.address();
    if (address === null || typeof address === "string") {
      response.writeHead(500);
      response.end();
      return;
    }

    const baseUrl = `http://127.0.0.1:${address.port}`;
    if (request.url === "/api/v1/server_settings") {
      response.writeHead(200, {"Content-Type": "application/json"});
      response.end(
        JSON.stringify({
          /* eslint-disable @typescript-eslint/naming-convention -- Zulip API fields use snake_case */
          realm_name: realmName,
          realm_uri: baseUrl,
          realm_icon: "",
          zulip_version: "9.0",
          zulip_feature_level: 250,
          /* eslint-enable @typescript-eslint/naming-convention */
        }),
      );
      return;
    }

    response.writeHead(200, {"Content-Type": "text/html"});
    response.end(
      `<!doctype html><title>${realmName}</title><body>${realmName}</body>`,
    );
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert.ok(address !== null);
  assert.ok(typeof address === "object");
  return {server, url: `http://127.0.0.1:${address.port}`};
}

test("drag-and-drop reorders 3 organizations and persists order", async (t) => {
  t.timeoutAfter(50e3);
  const orgA = await startMockZulipServer("Org Alpha");
  const orgB = await startMockZulipServer("Org Beta");
  const orgC = await startMockZulipServer("Org Gamma");
  const app = await setup.createApp();

  try {
    const windows = new Fifo<Page>();
    for (const win of app.windows()) {
      void windows.push(win);
    }

    app.on("window", async (win) => windows.push(win));

    const mainWindow = await windows.shift();
    t.equal(await mainWindow.title(), "Zulip");

    await mainWindow.fill(".setting-input-value", orgA.url);
    await mainWindow.click("#connect");
    await mainWindow.waitForSelector(
      "#tabs-container .tab:not(.functional-tab)",
    );

    await mainWindow.click("#add-tab");
    await mainWindow.fill(".setting-input-value", orgB.url);
    await mainWindow.click("#connect");
    await mainWindow.waitForFunction(() => {
      const tabs = document.querySelectorAll(
        "#tabs-container .tab:not(.functional-tab)",
      );
      return (
        tabs.length === 2 && Boolean(tabs[1]?.classList.contains("active"))
      );
    });

    await mainWindow.click("#add-tab");
    await mainWindow.fill(".setting-input-value", orgC.url);
    await mainWindow.click("#connect");
    await mainWindow.waitForFunction(() => {
      const tabs = document.querySelectorAll(
        "#tabs-container .tab:not(.functional-tab)",
      );
      return (
        tabs.length === 3 && Boolean(tabs[2]?.classList.contains("active"))
      );
    });

    const readSidebarOrder = async () =>
      mainWindow.evaluate(() =>
        [
          ...document.querySelectorAll(
            "#tabs-container .tab:not(.functional-tab)",
          ),
        ].map((tab) => ({
          label: tab.querySelector(".server-tooltip")?.textContent?.trim(),
          shortcut: tab
            .querySelector(".server-tab-shortcut")
            ?.textContent?.trim(),
          active: tab.classList.contains("active"),
        })),
      );

    const prefix = process.platform === "darwin" ? "⌘" : "Ctrl+";
    t.deepEqual(await readSidebarOrder(), [
      {label: "Org Alpha", shortcut: `${prefix}1`, active: false},
      {label: "Org Beta", shortcut: `${prefix}2`, active: false},
      {label: "Org Gamma", shortcut: `${prefix}3`, active: true},
    ]);

    // Activate the middle organization (Org Beta) before dragging Org Alpha past it.
    await mainWindow
      .locator("#tabs-container .tab:not(.functional-tab)")
      .nth(1)
      .click();
    await mainWindow.waitForTimeout(150);

    const firstBox = await mainWindow
      .locator("#tabs-container .tab:not(.functional-tab)")
      .nth(0)
      .boundingBox();
    const thirdBox = await mainWindow
      .locator("#tabs-container .tab:not(.functional-tab)")
      .nth(2)
      .boundingBox();
    if (firstBox === null || thirdBox === null) {
      throw new Error("Expected organization tab bounding boxes");
    }

    const startX = firstBox.x + firstBox.width / 2;
    const startY = firstBox.y + firstBox.height / 2;
    const endY = thirdBox.y + thirdBox.height / 2 + 4;

    await mainWindow.mouse.move(startX, startY);
    await mainWindow.mouse.down();
    await mainWindow.mouse.move(startX, endY, {steps: 15});
    await mainWindow.mouse.up();

    t.deepEqual(await readSidebarOrder(), [
      {label: "Org Beta", shortcut: `${prefix}1`, active: true},
      {label: "Org Gamma", shortcut: `${prefix}2`, active: false},
      {label: "Org Alpha", shortcut: `${prefix}3`, active: false},
    ]);

    // Verify saved order in domain.json on disk.
    const userDataPath = await app.evaluate(({app: electronApp}) =>
      electronApp.getPath("userData"),
    );
    const domainJsonRaw = await fs.promises.readFile(
      path.join(userDataPath, "config/domain.json"),
      "utf8",
    );
    const domainJson = z
      .object({
        domains: z.array(z.object({alias: z.string(), url: z.string()})),
      })
      .parse(JSON.parse(domainJsonRaw));
    t.deepEqual(
      domainJson.domains.map((domain) => domain.alias),
      ["Org Beta", "Org Gamma", "Org Alpha"],
    );

    // Clicking the newly reordered third tab should activate Org Alpha.
    await mainWindow
      .locator("#tabs-container .tab:not(.functional-tab)")
      .nth(2)
      .click();
    t.deepEqual(await readSidebarOrder(), [
      {label: "Org Beta", shortcut: `${prefix}1`, active: false},
      {label: "Org Gamma", shortcut: `${prefix}2`, active: false},
      {label: "Org Alpha", shortcut: `${prefix}3`, active: true},
    ]);

    // Hovering the first tab should display Org Beta's tooltip.
    await mainWindow
      .locator("#tabs-container .tab:not(.functional-tab)")
      .nth(0)
      .hover();
    const firstTooltipVisible = await mainWindow.evaluate(() => {
      const $tooltip = document.querySelector(
        "#tabs-container .tab:not(.functional-tab) .server-tooltip",
      );
      return $tooltip instanceof HTMLElement
        ? {
            text: $tooltip.textContent?.trim(),
            display: $tooltip.style.display,
          }
        : null;
    });
    t.deepEqual(firstTooltipVisible, {text: "Org Beta", display: ""});

    // Drag Org Alpha (index 2) back up to index 0.
    const topBox = await mainWindow
      .locator("#tabs-container .tab:not(.functional-tab)")
      .nth(0)
      .boundingBox();
    const bottomBox = await mainWindow
      .locator("#tabs-container .tab:not(.functional-tab)")
      .nth(2)
      .boundingBox();
    if (topBox === null || bottomBox === null) {
      throw new Error("Expected organization tab bounding boxes");
    }

    await mainWindow.mouse.move(
      bottomBox.x + bottomBox.width / 2,
      bottomBox.y + bottomBox.height / 2,
    );
    await mainWindow.mouse.down();
    await mainWindow.mouse.move(topBox.x + topBox.width / 2, topBox.y + 4, {
      steps: 20,
    });
    await mainWindow.mouse.up();

    t.deepEqual(await readSidebarOrder(), [
      {label: "Org Alpha", shortcut: `${prefix}1`, active: true},
      {label: "Org Beta", shortcut: `${prefix}2`, active: false},
      {label: "Org Gamma", shortcut: `${prefix}3`, active: false},
    ]);

    // Wait for the previous 200ms swap animation to finish before starting a new drag.
    await mainWindow.waitForTimeout(250);

    // Drag Org Alpha (index 0) past Org Beta & Org Gamma to index 2, then move
    // outside sidebar width to verify the overlay is removed and reordering commits.
    await mainWindow.mouse.move(
      firstBox.x + firstBox.width / 2,
      firstBox.y + firstBox.height / 2,
    );
    await mainWindow.mouse.down();
    await mainWindow.mouse.move(firstBox.x + firstBox.width / 2, endY, {
      steps: 15,
    });
    await mainWindow.mouse.move(120, endY, {steps: 5});

    t.equal(
      await mainWindow.evaluate(
        () => document.querySelector(".tab-drag-fallback") === null,
      ),
      true,
    );
    t.deepEqual(await readSidebarOrder(), [
      {label: "Org Beta", shortcut: `${prefix}1`, active: false},
      {label: "Org Gamma", shortcut: `${prefix}2`, active: false},
      {label: "Org Alpha", shortcut: `${prefix}3`, active: true},
    ]);
    await mainWindow.mouse.up();
  } finally {
    await setup.endTest(app);
    orgA.server.close();
    orgB.server.close();
    orgC.server.close();
  }
});
