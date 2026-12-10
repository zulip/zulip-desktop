import Fifo from "p-fifo";
import type {Page} from "playwright-core";
import test from "tape";

import * as setup from "./setup.ts";

// Typing just a Zulip Cloud organization name should show the
// .zulipchat.com suffix and connect to that organization.
test("zulip-cloud-suffix", async (t) => {
  t.timeoutAfter(50e3);
  const app = await setup.createApp();
  try {
    const windows = new Fifo<Page>();
    for (const win of app.windows()) {
      void windows.push(win);
    }

    app.on("window", async (win) => windows.push(win));

    const mainWindow = await windows.shift();
    t.equal(await mainWindow.title(), "Zulip");

    const suffixFor = async (value: string) => {
      await mainWindow.fill(".setting-input-value", value);
      return mainWindow.textContent(".new-server-url-suffix");
    };

    t.equal(await suffixFor("my-org"), ".zulipchat.com");
    t.equal(await suffixFor("my-org  "), ".zulipchat.com");
    t.equal(await suffixFor("x".repeat(40)), ".zulipchat.com");

    t.equal(await suffixFor(""), "");
    t.equal(await suffixFor("ab"), "");
    t.equal(await suffixFor("x".repeat(41)), "");
    t.equal(await suffixFor("-my-org"), "");
    t.equal(await suffixFor("my-org-"), "");
    t.equal(await suffixFor("My-Org"), "");
    t.equal(await suffixFor("my_org"), "");
    t.equal(await suffixFor("my-org.zulipchat.com"), "");
    t.equal(await suffixFor("chat.zulip.org"), "");
    t.equal(await suffixFor("http://localhost"), "");

    await mainWindow.fill(".setting-input-value", "zulip-desktop-test");
    await mainWindow.click("#connect");

    const orgWebview = await windows.shift();
    await orgWebview.waitForSelector("#id_username");
  } finally {
    await setup.endTest(app);
  }
});
