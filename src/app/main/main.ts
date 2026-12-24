import { join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow, ipcMain, Menu, net, protocol } from "electron";
import { serveProfileFiles } from "./profileFiles";
import { serveRooms } from "./roomBridge";
import { SettingsStore } from "./settingsStore";

const RENDERER = resolve(import.meta.dirname, "renderer");
const PAGE = "app://game/index.html";

// Tests give every launch its own folder.
const userData = process.env.PUZZLE_MASHUP_USER_DATA;
if (userData) app.setPath("userData", userData);

// A real origin, unlike file://, lets the page start module workers.
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function serveRenderer(): void {
  protocol.handle("app", (request) => {
    const file = resolve(RENDERER, `.${decodeURIComponent(new URL(request.url).pathname)}`);
    if (!file.startsWith(RENDERER + sep)) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).href);
  });
}

function openWindow(settings: SettingsStore): void {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    title: "Puzzle Mashup",
    backgroundColor: "#171432",
    fullscreen: settings.get().fullscreen,
    webPreferences: {
      preload: join(import.meta.dirname, "preload.cjs"),
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());

  ipcMain.handle("settings:load", () => settings.get());
  ipcMain.handle("settings:save", (_event, changes: unknown) => settings.update(changes));
  ipcMain.handle("window:toggle-fullscreen", () => {
    const fullscreen = !window.isFullScreen();
    window.setFullScreen(fullscreen);
    settings.update({ fullscreen });
    return fullscreen;
  });
  ipcMain.handle("app:quit", () => app.quit());
  serveProfileFiles(ipcMain, window, settings);
  const leaveRooms = serveRooms(ipcMain, window.webContents);
  window.on("close", leaveRooms);
  app.on("before-quit", leaveRooms);
  void window.loadURL(PAGE);
}

app.on("window-all-closed", () => app.quit());

void app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  serveRenderer();
  openWindow(new SettingsStore(join(app.getPath("userData"), "settings.json")));
});
