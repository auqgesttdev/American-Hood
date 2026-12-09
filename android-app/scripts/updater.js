(() => {
  "use strict";
  const REPO = "auqgesttdev/American-Hood";
  const RELEASE_API = "https://api.github.com/repos/" + REPO + "/releases/latest";
  const CHECK_KEY = "ah_update_last_check";
  const CHECK_INTERVAL = 6 * 60 * 60 * 1000;
  let releaseInfo = null;
  let panel = null;
  let statusNode = null;
  let actionButton = null;
  let actionHandler = null;

  function nativeUpdater() {
    const cap = window.Capacitor;
    if (!cap || typeof cap.registerPlugin !== "function") return null;
    if (!cap.__americanHoodUpdater) {
      cap.__americanHoodUpdater = cap.registerPlugin("ApkUpdater");
    }
    return cap.__americanHoodUpdater;
  }

  function versionParts(value) {
    return String(value || "").replace(/^v/i, "").split(/[.+-]/).slice(0, 3).map(v => {
      const n = Number.parseInt(v, 10);
      return Number.isFinite(n) ? n : 0;
    });
  }

  function isNewer(remote, current) {
    const a = versionParts(remote);
    const b = versionParts(current);
    for (let i = 0; i < 3; i++) {
      if ((a[i] || 0) > (b[i] || 0)) return true;
      if ((a[i] || 0) < (b[i] || 0)) return false;
    }
    return false;
  }

  function createPanel() {
    if (panel) return;
    const style = document.createElement("style");
    style.textContent = [
      "#ah-update-panel{position:fixed;z-index:2147483000;left:16px;right:16px;top:calc(env(safe-area-inset-top,0px) + 14px);max-width:460px;margin:0 auto;padding:16px;background:rgba(15,18,24,.97);color:#fff;border:1px solid rgba(255,255,255,.16);border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.5);font:14px/1.45 system-ui,sans-serif}",
      "#ah-update-panel[hidden]{display:none}#ah-update-panel h3{margin:0 0 6px;font-size:17px}#ah-update-panel p{margin:5px 0 12px;color:#cbd0d8}",
      "#ah-update-actions{display:flex;gap:9px}#ah-update-actions button{border:0;border-radius:10px;padding:11px 14px;font-weight:700;font-size:14px}",
      "#ah-update-go{background:#d83b42;color:#fff;flex:1}#ah-update-later{background:#303640;color:#fff}#ah-update-status{font-size:12px;color:#aeb6c2;margin-top:9px}"
    ].join("");
    document.head.appendChild(style);
    panel = document.createElement("section");
    panel.id = "ah-update-panel";
    panel.hidden = true;
    panel.innerHTML = '<h3>Доступно обновление American Hood</h3><p id="ah-update-description"></p><div id="ah-update-actions"><button id="ah-update-go" type="button">Обновить</button><button id="ah-update-later" type="button">Позже</button></div><div id="ah-update-status" role="status"></div>';
    document.body.appendChild(panel);
    statusNode = panel.querySelector("#ah-update-status");
    actionButton = panel.querySelector("#ah-update-go");
    panel.querySelector("#ah-update-later").addEventListener("click", () => { panel.hidden = true; });
    actionHandler = startUpdate;
    actionButton.addEventListener("click", () => { if (actionHandler) actionHandler(); });
  }

  function showUpdate(release) {
    createPanel();
    const version = String(release.tag_name || "").replace(/^v/i, "");
    panel.querySelector("#ah-update-description").textContent =
      "Версия " + version + " уже доступна. Обновление будет скачано прямо в игру. Прогресс и сохранения останутся на месте.";
    panel.hidden = false;
    statusNode.textContent = "";
    actionButton.textContent = "Обновить";
    actionButton.disabled = false;
    releaseInfo = release;
  }

  async function startUpdate() {
    const plugin = nativeUpdater();
    if (!plugin || !releaseInfo) return;
    const asset = (releaseInfo.assets || []).find(item => item.name === "american-hood.apk");
    if (!asset || !/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\//.test(asset.browser_download_url || "")) {
      statusNode.textContent = "Ссылка на APK в релизе недоступна.";
      return;
    }
    try {
      const permission = await plugin.canInstallPackages();
      if (!permission.allowed) {
        statusNode.textContent = "Разреши установку обновлений для American Hood в настройках Android, затем вернись сюда.";
        actionButton.textContent = "Разрешить установку";
        actionHandler = async () => {
          try { await plugin.openInstallSettings(); }
          catch (_) { statusNode.textContent = "Не удалось открыть настройки Android."; }
        };
        return;
      }
      actionButton.disabled = true;
      actionButton.textContent = "Загрузка…";
      statusNode.textContent = "Android скачивает APK. После загрузки откроется системный установщик.";
      await plugin.downloadAndInstall({ url: asset.browser_download_url });
    } catch (error) {
      actionButton.disabled = false;
      actionButton.textContent = "Повторить";
      statusNode.textContent = error && error.message ? error.message : "Не удалось начать обновление.";
    }
  }

  async function checkForUpdate(force) {
    const plugin = nativeUpdater();
    if (!plugin || !document.body) return;
    const last = Number(localStorage.getItem(CHECK_KEY) || 0);
    if (!force && Date.now() - last < CHECK_INTERVAL) return;
    localStorage.setItem(CHECK_KEY, String(Date.now()));
    try {
      const current = await plugin.getAppVersion();
      const response = await fetch(RELEASE_API, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" });
      if (!response.ok) return;
      const release = await response.json();
      if (!release || release.draft || release.prerelease || !release.tag_name) return;
      const apk = (release.assets || []).some(item => item.name === "american-hood.apk");
      if (apk && isNewer(release.tag_name, current.versionName)) showUpdate(release);
    } catch (_) {
      // Update checks are optional; the game must remain playable without network access.
    }
  }

  window.addEventListener("load", () => window.setTimeout(() => checkForUpdate(false), 3500), { once: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && panel && !panel.hidden) {
      const plugin = nativeUpdater();
      if (plugin && releaseInfo) plugin.canInstallPackages().then(result => {
        if (result.allowed && actionButton.textContent === "Разрешить установку") {
          actionButton.textContent = "Продолжить загрузку";
          actionHandler = startUpdate;
          statusNode.textContent = "Разрешение получено. Можно продолжить.";
        }
      }).catch(() => {});
    }
  });
})();
