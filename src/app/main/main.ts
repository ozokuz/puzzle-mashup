import { join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow, ipcMain, Menu, net, protocol } from "electron";
import { hexColor } from "../assets/assets";
import { themeColors } from "../shared/themes";
import { serveProfileFiles } from "./profileFiles";
import { ReplayStore } from "./replayStore";
import { serveRooms } from "./roomBridge";
import { SettingsStore } from "./settingsStore";

const RENDERER = resolve(import.meta.dirname, "renderer");
const PAGE = "app://game/index.html";

// Tests give every launch its own folder.
const userData = process.env.PUZZLE_MASHUP_USER_DATA;
if (userData) app.setPath("userData", userData);

// Tests keep discovery inside this computer: "127.0.0.1:20000" is the only network and the port.
const [discoveryHost, discoveryPort] = process.env.PUZZLE_MASHUP_DISCOVERY?.split(":") ?? [];
const discovery = discoveryHost ? { interfaces: () => [discoveryHost], port: Number(discoveryPort) } : {};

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
    // Until the page is there.
    backgroundColor: hexColor(themeColors(settings.get().theme).canvas),
    fullscreen: settings.get().fullscreen,
    webPreferences: {
      preload: join(import.meta.dirname, "preload.cjs"),
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());

  const rooms = serveRooms(ipcMain, window.webContents, () => settings.get().findableOnLan, discovery);
  ipcMain.handle("settings:load", () => settings.get());
  ipcMain.handle("settings:save", (_event, changes: unknown) => {
    settings.update(changes);
    rooms.settingsChanged();
  });
  ipcMain.handle("window:toggle-fullscreen", () => {
    const fullscreen = !window.isFullScreen();
    window.setFullScreen(fullscreen);
    settings.update({ fullscreen });
    return fullscreen;
  });
  ipcMain.handle("app:quit", () => app.quit());
  const replays = new ReplayStore(join(app.getPath("userData"), "replays"));
  ipcMain.handle("replay:save", (_event, text: unknown) => replays.save(String(text)));
  ipcMain.handle("replay:list", () => replays.list());
  ipcMain.handle("replay:load", (_event, id: unknown) => replays.load(id));
  ipcMain.handle("replay:delete", (_event, id: unknown) => replays.delete(id));
  serveProfileFiles(ipcMain, window, settings);
  window.on("close", rooms.leave);
  app.on("before-quit", rooms.leave);
  void window.loadURL(PAGE);
}

app.on("window-all-closed", () => app.quit());

void app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  serveRenderer();
  openWindow(new SettingsStore(join(app.getPath("userData"), "settings.json")));
});
