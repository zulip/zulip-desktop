import test from "tape";

import * as setup from "./setup.ts";

test("unread tray icon retains the logo", async (t) => {
  t.timeoutAfter(30e3);
  const app = await setup.createApp();
  try {
    const window = await app.firstWindow();
    await window.waitForSelector("#connect");

    async function render(count: number): Promise<string> {
      return app.evaluate(async ({BrowserWindow, ipcMain}, unreadCount) => {
        const mainWindow = BrowserWindow.getAllWindows()[0];
        if (!mainWindow) {
          throw new Error("Main window not found");
        }

        return new Promise<string>((resolve, reject) => {
          const timer = setTimeout(() => {
            ipcMain.removeListener("update-tray-icon", listener);
            reject(new Error("Tray icon was not rendered"));
          }, 5000);
          const listener = (
            _event: Electron.IpcMainEvent,
            actualCount: number,
            data: string,
          ) => {
            if (actualCount !== unreadCount) {
              return;
            }

            clearTimeout(timer);
            ipcMain.removeListener("update-tray-icon", listener);
            resolve(data);
          };

          ipcMain.on("update-tray-icon", listener);
          mainWindow.webContents.send("render-tray-icon", unreadCount);
        });
      }, count);
    }

    const one = await render(1);
    const ninetyNine = await render(99);
    const hundred = await render(100);
    const larger = await render(101);
    t.notEqual(
      one,
      ninetyNine,
      "different unread counts have different badges",
    );
    t.notEqual(hundred, ninetyNine, "the overflow badge differs from 99");
    t.equal(hundred, larger, "large unread counts use the 99+ badge");
    const alpha = await window.evaluate(async (data) => {
      const image = new Image();
      image.src = data;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      return context.getImageData(50, 10, 1, 1).data[3];
    }, one);
    t.ok(alpha, "the logo is visible above the count badge");
  } finally {
    await setup.endTest(app);
  }
});
