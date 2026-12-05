import {bundleUrl} from "../../common/paths.ts";

import type {ServerManagerView} from "./main.ts";
import {ipcRenderer} from "./typed-ipc-renderer.ts";

const iconSize = 100;

const trayLogo = new Image();
trayLogo.src = new URL("resources/tray/traylinux.png", bundleUrl).href;
const trayLogoReady = trayLogo.decode().catch(() => undefined);

async function renderCanvas(unreadCount: number): Promise<HTMLCanvasElement> {
  await trayLogoReady;

  const canvas = document.createElement("canvas");
  canvas.width = iconSize;
  canvas.height = iconSize;
  const context = canvas.getContext("2d")!;

  if (trayLogo.naturalWidth > 0) {
    context.drawImage(trayLogo, 0, 0, iconSize, iconSize);
  }

  const count = unreadCount > 99 ? "99+" : String(unreadCount);
  context.font = "bold 31px Helvetica, sans-serif";
  const badgeWidth = Math.max(
    44,
    Math.ceil(context.measureText(count).width) + 16,
  );
  const badgeHeight = 43;
  const badgeX = iconSize - badgeWidth;
  const badgeY = iconSize - badgeHeight;

  context.beginPath();
  context.roundRect(badgeX, badgeY, badgeWidth, badgeHeight, badgeHeight / 2);
  context.fillStyle = "#B9FEEA";
  context.fill();
  context.lineWidth = 3;
  context.strokeStyle = "#ffffff";
  context.stroke();
  context.fillStyle = "#000000";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(count, badgeX + badgeWidth / 2, badgeY + badgeHeight / 2);

  return canvas;
}

export function initializeTray(serverManagerView: ServerManagerView) {
  ipcRenderer.on("render-tray-icon", (_event, unreadCount: number) => {
    void renderCanvas(unreadCount).then((canvas) => {
      ipcRenderer.send("update-tray-icon", unreadCount, canvas.toDataURL());
    });
  });

  ipcRenderer.on("toggle-tray", (_event, state: boolean) => {
    serverManagerView.preferenceView?.handleToggleTray(state);
  });
}
