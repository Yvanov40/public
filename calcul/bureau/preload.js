// Le lien entre la calculette (page) et l'application : mise à jour intégrée.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("calculBureau", {
  ecrire: (dossier, chemin, base64) => ipcRenderer.invoke("maj-ecrire", dossier, chemin, base64),
  activer: (dossier) => ipcRenderer.invoke("maj-activer", dossier),
  confirmer: () => ipcRenderer.invoke("maj-confirmer"),
  plateforme: process.platform
});
