(() => {
  "use strict";

  const REPO = "auqgesttdev/American-Hood";
  const RELEASE_API = "https://api.github.com/repos/" + REPO + "/releases/latest";
  const CHECK_KEY = "ah_update_last_successful_check";
  const CHECK_INTERVAL = 6 * 60 * 60 * 1000;
  let panel, statusNode, titleNode, descriptionNode, primaryButton, checkButton;
  let releaseInfo = null;
  let checking = false;
  let primaryAction = null;

  function nativeUpdater() {
    const cap = window.Capacitor;
    if (!cap || typeof cap.registerPlugin !== "function") return null;
    if (!cap.__americanHoodUpdater) cap.__americanHoodUpdater = cap.registerPlugin("ApkUpdater");
    return cap.__americanHoodUpdater;
  }

  function parseVersion(value) {
    const match = String(value || "").trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/);
    return match ? match.slice(1, 4).map(Number) : null;
  }

  function isNewer(remote, current) {
    const a = parseVersion(remote);
    const b = parseVersion(current);
    if (!a || !b) return false;
    for (let i = 0; i < 3; i++) {
      if (a[i] > b[i]) return true;
      if (a[i] < b[i]) return false;
    }
    return false;
  }

  function setStatus(message) {
    if (statusNode) statusNode.textContent = message || "";
  }

  function openPanel() {
    createPanel();
    panel.hidden = false;
  }

  function setPrimary(label, handler, disabled) {
    primaryButton.textContent = label;
    primaryButton.disabled = !!disabled;
    primaryAction = handler || null;
  }

  function createPanel() {
    if (panel) return;
    const style = document.createElement("style");
    style.textContent = [
      "#ah-update-launcher{position:fixed;z-index:2147482998;right:12px;top:calc(env(safe-area-inset-top,0px) + 12px);border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:8px 12px;background:rgba(18,23,31,.94);color:#fff;font:700 12px system-ui,sans-serif;box-shadow:0 3px 14px #0008}",
      "#ah-update-panel{position:fixed;z-index:2147483000;left:14px;right:14px;top:calc(env(safe-area-inset-top,0px) + 54px);max-width:460px;margin:0 auto;padding:16px;background:rgba(15,18,24,.98);color:#fff;border:1px solid rgba(255,255,255,.18);border-radius:16px;box-shadow:0 12px 40px #000b;font:14px/1.45 system-ui,sans-serif}",
      "#ah-update-panel[hidden],#ah-update-launcher[hidden]{display:none}",
      "#ah-update-panel h3{margin:0 0 6px;font-size:17px}#ah-update-panel p{margin:5px 0 12px;color:#cbd0d8}",
      "#ah-update-actions{display:flex;gap:8px;flex-wrap:wrap}#ah-update-actions button{border:0;border-radius:10px;padding:11px 13px;font-weight:700;font-size:13px}",
      "#ah-update-primary{background:#bd303b;color:#fff;flex:1;min-width:130px}#ah-update-check{background:#34404e;color:#fff}#ah-update-close{background:#252c35;color:#fff}",
      "#ah-update-status{font-size:12px;color:#c1cad5;margin-top:10px;min-height:17px}#ah-update-primary:disabled,#ah-update-check:disabled{opacity:.6}"
    ].join("");
    document.head.appendChild(style);

    const launcher = document.createElement("button");
    launcher.id = "ah-update-launcher";
    launcher.type = "button";
    launcher.textContent = "↻ Обновления";
    launcher.addEventListener("click", () => {
      openPanel();
      if (!releaseInfo && !checking) checkForUpdate(true);
    });
    document.body.appendChild(launcher);

    panel = document.createElement("section");
    panel.id = "ah-update-panel";
    panel.hidden = true;
    panel.innerHTML = '<h3 id="ah-update-title">Центр обновлений</h3><p id="ah-update-description">Здесь можно проверить новую версию American Hood.</p><div id="ah-update-actions"><button id="ah-update-primary" type="button">Проверить обновления</button><button id="ah-update-check" type="button">Проверить снова</button><button id="ah-update-close" type="button">Закрыть</button></div><div id="ah-update-status" role="status" aria-live="polite"></div>';
    document.body.appendChild(panel);
    titleNode = panel.querySelector("#ah-update-title");
    descriptionNode = panel.querySelector("#ah-update-description");
    statusNode = panel.querySelector("#ah-update-status");
    primaryButton = panel.querySelector("#ah-update-primary");
    checkButton = panel.querySelector("#ah-update-check");
    primaryButton.addEventListener("click", () => {
      if (primaryAction) primaryAction();
      else checkForUpdate(true);
    });
    checkButton.addEventListener("click", () => checkForUpdate(true));
    panel.querySelector("#ah-update-close").addEventListener("click", () => { panel.hidden = true; });
  }

  function showUpdate(release) {
    releaseInfo = release;
    openPanel();
    titleNode.textContent = "Доступно обновление";
    descriptionNode.textContent = "Новая версия " + release.tag_name + " доступна. Скачивание начнётся по кнопке ниже. После загрузки Android откроет системную установку.";
    setStatus("Проверь, что у тебя есть интернет и достаточно места на устройстве.");
    setPrimary("Скачать обновление", startUpdate, false);
  }

  function showCurrent(version) {
    releaseInfo = null;
    titleNode.textContent = "American Hood обновлена";
    descriptionNode.textContent = "Установлена версия " + version + ". Более новой стабильной версии пока нет.";
    setStatus("Последняя проверка: " + new Date().toLocaleString());
    setPrimary("Проверить ещё раз", () => checkForUpdate(true), false);
  }

  function showNoRelease() {
    releaseInfo = null;
    titleNode.textContent = "Центр обновлений";
    descriptionNode.textContent = "Пока нет опубликованного стабильного APK-релиза. Когда он появится, игра сможет найти его здесь.";
    setStatus("Это не ошибка игры. Канал релизных APK ещё не запущен.");
    setPrimary("Проверить ещё раз", () => checkForUpdate(true), false);
  }

  async function startUpdate() {
    const plugin = nativeUpdater();
    if (!plugin || !releaseInfo) {
      setStatus("Нативный загрузчик не найден. Установи APK-сборку American Hood с поддержкой обновлений.");
      return;
    }
    const asset = (releaseInfo.assets || []).find(item =>
      item.name === "american-hood.apk" &&
      item.browser_download_url === "https://github.com/" + REPO + "/releases/download/" + releaseInfo.tag_name + "/american-hood.apk"
    );
    if (!asset) {
      setStatus("В релизе отсутствует ожидаемый файл american-hood.apk или ссылка не прошла проверку.");
      return;
    }
    try {
      const permission = await plugin.canInstallPackages();
      if (!permission || !permission.allowed) {
        setStatus("Android просит один раз разрешить установку приложений из American Hood. Нажми кнопку разрешения, включи переключатель и вернись в игру.");
        setPrimary("Открыть настройки Android", async () => {
          try { await plugin.openInstallSettings(); }
          catch (_) { setStatus("Не удалось открыть настройки. Разрешение можно найти в настройках Android → Установка неизвестных приложений → American Hood."); }
        }, false);
        return;
      }
      setPrimary("Загрузка запущена", null, true);
      checkButton.disabled = true;
      setStatus("Android загружает APK в фоне. Дождись системного уведомления о завершении загрузки; затем откроется установщик. Установку нужно подтвердить вручную.");
      await plugin.downloadAndInstall({ url: asset.browser_download_url });
    } catch (error) {
      checkButton.disabled = false;
      setPrimary("Повторить загрузку", startUpdate, false);
      setStatus(error && error.message ? error.message : "Не удалось начать загрузку. Проверь интернет и попробуй снова.");
    }
  }

  async function checkForUpdate(force) {
    const plugin = nativeUpdater();
    if (!plugin || !document.body) return;
    createPanel();
    if (checking) return;
    const last = Number(localStorage.getItem(CHECK_KEY) || 0);
    if (!force && Date.now() - last < CHECK_INTERVAL) return;
    checking = true;
    checkButton.disabled = true;
    setPrimary("Проверяем…", null, true);
    titleNode.textContent = "Проверка обновлений";
    descriptionNode.textContent = "Связываемся с GitHub и проверяем последнюю стабильную версию.";
    setStatus("Пожалуйста, подожди…");
    try {
      const current = await plugin.getAppVersion();
      if (!current || !current.versionName) throw new Error("Не удалось прочитать установленную версию приложения.");
      const response = await fetch(RELEASE_API, {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store"
      });
      if (response.status === 404) {
        localStorage.setItem(CHECK_KEY, String(Date.now()));
        showNoRelease();
        return;
      }
      if (response.status === 403 || response.status === 429) {
        throw new Error("GitHub временно ограничил запросы. Подожди немного и проверь ещё раз.");
      }
      if (!response.ok) throw new Error("GitHub ответил ошибкой (" + response.status + "). Попробуй позже.");
      const release = await response.json();
      if (!release || release.draft || release.prerelease || !parseVersion(release.tag_name)) {
        throw new Error("Последний релиз имеет неподдерживаемый номер версии.");
      }
      const expectedUrl = "https://github.com/" + REPO + "/releases/download/" + release.tag_name + "/american-hood.apk";
      const asset = (release.assets || []).find(item => item.name === "american-hood.apk" && item.browser_download_url === expectedUrl);
      if (!asset) throw new Error("Релиз найден, но файл american-hood.apk в нём отсутствует.");
      localStorage.setItem(CHECK_KEY, String(Date.now()));
      if (isNewer(release.tag_name, current.versionName)) {
        showUpdate(release);
      } else {
        showCurrent(current.versionName);
      }
    } catch (error) {
      titleNode.textContent = "Не удалось проверить обновления";
      descriptionNode.textContent = "Игра продолжает работать. Проверь подключение к интернету и попробуй ещё раз.";
      setStatus(error && error.message ? error.message : "Неизвестная ошибка проверки.");
      setPrimary("Повторить проверку", () => checkForUpdate(true), false);
    } finally {
      checking = false;
      checkButton.disabled = false;
    }
  }

  window.addEventListener("load", () => {
    if (!nativeUpdater()) return;
    createPanel();
    window.setTimeout(() => checkForUpdate(false), 3500);
  }, { once: true });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !panel || panel.hidden || !releaseInfo) return;
    const plugin = nativeUpdater();
    if (!plugin) return;
    plugin.canInstallPackages().then(result => {
      if (result && result.allowed && primaryButton.textContent === "Открыть настройки Android") {
        setStatus("Разрешение получено. Теперь можно продолжить скачивание.");
        setPrimary("Продолжить скачивание", startUpdate, false);
      }
    }).catch(() => {});
  });
})();