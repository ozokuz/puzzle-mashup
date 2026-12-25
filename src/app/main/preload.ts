import { contextBridge, ipcRenderer } from "electron";
import { ROOM_LINK, type DesktopBridge } from "../shared/bridge";

const bridge: DesktopBridge = {
  loadSettings: () => ipcRenderer.invoke("settings:load"),
  saveSettings: (changes) => ipcRenderer.invoke("settings:save", changes),
  toggleFullscreen: () => ipcRenderer.invoke("window:toggle-fullscreen"),
  quit: () => ipcRenderer.invoke("app:quit"),
  exportProfile: (id) => ipcRenderer.invoke("profile:export", id),
  importProfile: () => ipcRenderer.invoke("profile:import"),
  saveReplay: (text) => ipcRenderer.invoke("replay:save", text),
  listReplays: () => ipcRenderer.invoke("replay:list"),
  loadReplay: (id) => ipcRenderer.invoke("replay:load", id),
  deleteReplay: (id) => ipcRenderer.invoke("replay:delete", id),
  hostRoom: () => ipcRenderer.invoke("room:host"),
  joinRoom: (address, isReturn) => ipcRenderer.invoke("room:join", address, isReturn),
  closeRoom: () => ipcRenderer.invoke("room:close"),
  searchRooms: (onRooms) => {
    ipcRenderer.removeAllListeners("search:rooms");
    ipcRenderer.on("search:rooms", (_event, rooms) => onRooms(rooms));
    return ipcRenderer.invoke("search:start");
  },
  stopSearch: () => {
    ipcRenderer.removeAllListeners("search:rooms");
    return ipcRenderer.invoke("search:stop");
  },
};

contextBridge.exposeInMainWorld("desktop", bridge);

// A port can't cross the bridge as a value, so it travels as a window message.
ipcRenderer.on("room:link", ({ ports }) => window.postMessage(ROOM_LINK, "*", ports));
