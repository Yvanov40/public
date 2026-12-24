// « Calcul » pour ordinateur (Windows et Mac).
//   - La calculette est dans l'application (dossier www) : elle marche sans connexion.
//   - Mise à jour intégrée : la page compare sa version à celle du site, télécharge la nouvelle
//     dans le dossier de l'application (maj/<version>) et redémarre dessus ; feuilles et réglages restent
//     (même adresse calcul://app/, donc même stockage). La nouvelle version n'est gardée qu'une fois ouverte sans souci.
//   - Une application réinstallée plus récente que la dernière mise à jour repart de sa propre page.
const { app, BrowserWindow, Menu, shell, protocol, net, ipcMain } = require("electron");
const path = require("path"), fs = require("fs"), { pathToFileURL } = require("url");

// L'appli s'appelait « Calcul » : les feuilles restent dans le même dossier de l'ordinateur
app.setPath("userData", path.join(app.getPath("appData"), "Calcul"));
protocol.registerSchemesAsPrivileged([{ scheme: "calcul", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

const EMBARQUE = path.join(__dirname, "www");
const MAJ = () => path.join(app.getPath("userData"), "maj");
const REGLAGE = () => path.join(app.getPath("userData"), "version-active.json");
const propre = (n) => String(n || "").replace(/[^\w.-]/g, "");
const numV = (v) => parseInt(String(v || "").replace(/\D+/g, ""), 10) || 0;
function versionDe(dossier) { try { return (fs.readFileSync(path.join(dossier, "sw.js"), "utf8").match(/const VERSION\s*=\s*"([^"]+)"/) || [])[1] || ""; } catch (e) { return ""; } }
let enAttente = null;   // nouvelle version ouverte, pas encore confirmée
function dossierActif() {
  if (enAttente) return path.join(MAJ(), enAttente);
  try {
    const n = propre(JSON.parse(fs.readFileSync(REGLAGE(), "utf8")).actif), d = path.join(MAJ(), n);
    if (n && fs.existsSync(path.join(d, "index.html")) && numV(versionDe(d)) > numV(versionDe(EMBARQUE))) return d;
  } catch (e) {}
  return EMBARQUE;
}

let fenetre = null;
function creerFenetre() {
  fenetre = new BrowserWindow({
    width: 760, height: 960, minWidth: 360, minHeight: 520, show: false, title: "Kalq",
    backgroundColor: "#f4f3ef", icon: path.join(__dirname, "build", "icon.png"), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true }
  });
  fenetre.once("ready-to-show", () => fenetre.show());
  fenetre.loadURL("calcul://app/index.html");
  const externe = (url) => { if (/^(https?|mailto|tel):/i.test(url)) shell.openExternal(url); };
  fenetre.webContents.setWindowOpenHandler(({ url }) => { externe(url); return { action: "deny" }; });
  fenetre.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("calcul://")) { e.preventDefault(); externe(url); } });
  fenetre.on("closed", () => { fenetre = null; });
}

ipcMain.handle("maj-ecrire", (e, dossier, chemin, base64) => {
  const racine = path.join(MAJ(), propre(dossier)), f = path.normalize(path.join(racine, String(chemin)));
  if (!f.startsWith(racine + path.sep)) throw new Error("chemin refusé");
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, Buffer.from(String(base64), "base64"));
  return true;
});
ipcMain.handle("maj-activer", (e, dossier) => {
  const n = propre(dossier); if (!fs.existsSync(path.join(MAJ(), n, "index.html"))) throw new Error("mise à jour incomplète");
  enAttente = n; e.sender.reloadIgnoringCache(); return true;
});
ipcMain.handle("maj-confirmer", () => {
  if (!enAttente) return false;
  const garde = enAttente; enAttente = null;
  fs.writeFileSync(REGLAGE(), JSON.stringify({ actif: garde }));
  try { for (const n of fs.readdirSync(MAJ())) if (n !== garde) fs.rmSync(path.join(MAJ(), n), { recursive: true, force: true }); } catch (e) {}
  return true;
});

function menu() {
  const mac = process.platform === "darwin";
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ label: "Kalq", submenu: [{ role: "about", label: "À propos de Kalq" }, { type: "separator" }, { role: "hide", label: "Masquer" }, { role: "quit", label: "Quitter" }] }] : []),
    { label: "Fichier", submenu: [mac ? { role: "close", label: "Fermer la fenêtre" } : { role: "quit", label: "Quitter" }] },
    { label: "Édition", submenu: [{ role: "undo", label: "Annuler" }, { role: "redo", label: "Rétablir" }, { type: "separator" }, { role: "cut", label: "Couper" }, { role: "copy", label: "Copier" }, { role: "paste", label: "Coller" }, { role: "selectAll", label: "Tout sélectionner" }] },
    { label: "Affichage", submenu: [
      { role: "reload", label: "Recharger" },
      { type: "separator" },
      { role: "zoomIn", label: "Zoom avant" }, { role: "zoomOut", label: "Zoom arrière" }, { role: "resetZoom", label: "Taille réelle" },
      { type: "separator" },
      { role: "togglefullscreen", label: "Plein écran" },
      { role: "toggleDevTools", label: "Outils de développement" }
    ] },
    { label: "Fenêtre", submenu: [{ role: "minimize", label: "Réduire" }, { role: "zoom", label: "Agrandir" }] }
  ]));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (fenetre) { if (fenetre.isMinimized()) fenetre.restore(); fenetre.focus(); } });
  app.whenReady().then(() => {
    protocol.handle("calcul", (req) => {
      const racine = dossierActif();
      let p = decodeURIComponent(new URL(req.url).pathname); if (!p || p === "/") p = "/index.html";
      const f = path.normalize(path.join(racine, p));
      if (!f.startsWith(racine + path.sep) || !fs.existsSync(f)) return new Response("", { status: 404 });
      return net.fetch(pathToFileURL(f).toString());
    });
    menu(); creerFenetre();
  });
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) creerFenetre(); });
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
}
