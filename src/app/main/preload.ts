import { contextBridge, ipcRenderer } from "electron";
import type { DesktopBridge } from "../shared/bridge";

const bridge: DesktopBridge = {
  loadSettings: () => ipcRenderer.invoke("settings:load"),
  saveSettings: (changes) => ipcRenderer.invoke("settings:save", changes),
  toggleFullscreen: () => ipcRenderer.invoke("window:toggle-fullscreen"),
  quit: () => ipcRenderer.invoke("app:quit"),
};

contextBridge.exposeInMainWorld("desktop", bridge);
