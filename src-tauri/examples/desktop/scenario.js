(() => {
  const pause = () => new Promise((resolve) => setTimeout(resolve, 40));
  async function wait(label, find) {
    await window.__TAURI_INTERNALS__.invoke("step", { label });
    const deadline = Date.now() + 6000;
    do {
      const value = find();
      if (value) return value;
      await pause();
    } while (Date.now() < deadline);
    throw new Error("Waiting for " + label + " — " + document.body.innerText.slice(-800));
  }
  const click = async (label) =>
    (
      await wait(label, () =>
        Array.from(document.querySelectorAll("button")).find(
          (b) =>
            !b.disabled &&
            (b.textContent.trim() === label || b.ariaLabel === label || b.title.startsWith(label + " (")),
        ),
      )
    ).click();
  async function scenario() {
    await click("Take a tour");
    async function tourStep(title, selector) {
      await wait(title, () => {
        const target = document.querySelector(selector)?.getBoundingClientRect();
        const ring = document.querySelector(".signal-spotlight")?.getBoundingClientRect();
        const card = document.querySelector(".signal-tour");
        if (!target || !ring || !card?.innerText.includes(title)) return false;
        const box = card.getBoundingClientRect();
        return (
          ring.left <= target.left &&
          ring.right >= target.right &&
          ring.top <= target.top + 2 &&
          ring.bottom >= target.bottom &&
          (box.bottom < ring.top || box.top > ring.bottom)
        );
      });
    }
    await tourStep("Find a server", ".signal-find");
    await click("Next");
    await tourStep("Save your favourites", '[data-page="favourites"]');
    await click("Next");
    await tourStep("Manage your mods", '[data-page="mods"]');
    await click("Next");
    await tourStep("Join the game", ".signal-actions");
    await click("Done");
    await wait("interface size suggestion", () => document.body.innerText.includes("Use 125%"));
    await click("Keep 100%");
    await wait("kept default size", () => localStorage.getItem("interfaceSizeChosen") === "true");
    const input = await wait("search", () => document.querySelector('input[type="search"]'));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "absent");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await wait("empty search", () => document.body.innerText.includes("No servers match"));
    await click("Clear search");
    await wait("server with missing mod", () => document.body.innerText.includes("Fixture Island"));
    const region = document.querySelector('[data-server-id] [role="gridcell"]:nth-child(4)');
    if (region.textContent !== "GB" || region.querySelector("img")) throw new Error("Unexpected default region");
    const actions = await wait("launch actions", () => document.querySelector(".signal-actions"));
    const [detailsAction, playAction] = actions.querySelectorAll("button");
    if (detailsAction.offsetHeight !== playAction.offsetHeight) throw new Error("Launch actions are misaligned");
    const refresh = document.querySelector('[aria-keyshortcuts="F5"]');
    if (!refresh || refresh.offsetWidth < 24 || refresh.offsetHeight < 24) throw new Error("Refresh target too small");
    await click("Join by IP");
    const address = await wait("direct join address", () => document.querySelector(".signal-join input"));
    await wait("disabled lookup", () => document.querySelector('.signal-join button[type="submit"]:disabled'));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(address, "192.0.2.1:2302");
    address.dispatchEvent(new Event("input", { bubbles: true }));
    await wait("enabled lookup", () => document.querySelector('.signal-join button[type="submit"]:enabled'));
    await click("Cancel");
    await wait("direct join closed", () => !document.querySelector('[role="dialog"]'));
    await click("Filters");
    (
      await wait("ready to play switch", () =>
        Array.from(document.querySelectorAll("label")).find((label) => label.textContent.includes("Ready to play")),
      )
    ).click();
    await click("Apply filters");
    await wait("ready filter closed", () => !document.querySelector('[role="dialog"]'));
    await wait("missing mod excluded", () => document.body.innerText.includes("No servers match"));
    await click("Clear filters");
    await wait("server restored", () => document.body.innerText.includes("Fixture Island"));
    await click("Filters");
    (
      await wait("filter", () =>
        Array.from(document.querySelectorAll("label")).find((label) => label.textContent.includes("No password")),
      )
    ).click();
    await click("Apply filters");
    await wait("filters closed", () => !document.querySelector('[role="dialog"]'));
    await wait("saved filter", () => JSON.parse(localStorage.getItem("filters"))?.noPassword);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "Island");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await click("Filters");
    (
      await wait("clear inside filter menu", () =>
        Array.from(document.querySelectorAll(".signal-filters button")).find(
          (button) => button.textContent.trim() === "Clear filters",
        ),
      )
    ).click();
    await wait(
      "cleared without applying",
      () =>
        !document.querySelector(".signal-filters") && JSON.parse(localStorage.getItem("filters"))?.noPassword === false,
    );
    if (input.value !== "Island") throw new Error("Clear filters removed the search");
    await click("Clear search");
    await click("Add to favourites");
    await click("Favourites");
    await wait("saved favourite", () => localStorage.getItem("favourites")?.includes("192.0.2.1"));
    await click("Import DZSA favourites");
    await wait("duplicate skipped", () => document.body.innerText.includes("No new DZSA favourites found"));
    const row = await wait("server row", () => document.querySelector("[data-server-id]"));
    row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }));
    (
      await wait("activity menu", () =>
        Array.from(document.querySelectorAll('[role="menuitem"]')).find(
          (item) => item.textContent.trim() === "Population and alerts",
        ),
      )
    ).click();
    await click("7 days");
    await wait("population sample", () =>
      Array.from(document.querySelectorAll('[role="dialog"] [role="img"]')).some((bar) => bar.textContent === "27"),
    );
    if (localStorage.getItem("population")) throw new Error("Local history is still being collected");
    await click("Notify when back online");
    await click("Cancel restart alert");
    await click("Notify when a slot is available");
    await wait("slot alert", () => document.body.innerText.includes("A slot is available"));
    document.querySelector('[role="dialog"] [data-slot="dialog-close"]').click();
    await wait("activity closed", () => !document.querySelector('[role="dialog"]'));
    await wait("cached mod list", () => document.body.innerText.includes("Server mod list unconfirmed"));
    await click("Download 1 mod and play");
    await wait("download progress", () => document.body.innerText.includes("50%"));
    await click("Cancel download");
    await wait("cancelled", () => document.body.innerText.includes("Download cancelled"));
    await click("Download 1 mod and play");
    await wait("game running", () => document.body.innerText.includes("DayZ is running"));
    (await wait("close dialog", () => document.querySelector('[role="dialog"] button'))).click();
    await wait("launch dialog closed", () => !document.querySelector('[role="dialog"]'));
    await click("Recent");
    await wait(
      "recent server",
      () =>
        localStorage.getItem("recent")?.includes("192.0.2.1") &&
        document.querySelector('[role="grid"]')?.textContent.includes("Fixture Island"),
    );
    await window.__TAURI_INTERNALS__.invoke("confirm_server");
    (await wait("details", () => document.querySelector('button[aria-controls="server-details"]'))).click();
    await click("Refresh this server");
    await wait("unknown versions", () => document.body.innerText.includes("Mod versions unconfirmed"));
    await wait("unverified mod icon", () => document.querySelector('[aria-label="Version unconfirmed"]'));
    await window.__TAURI_INTERNALS__.invoke("verify_versions");
    await click("Refresh this server");
    await wait("verified after retry", () => document.body.innerText.includes("All up to date"));
    await click("Mods");
    await wait("workshop warning", () => document.body.innerText.includes("Workshop couldn't be reached"));
    await wait("per-mod warning", () => document.body.innerText.includes("Version unconfirmed"));
    await window.__TAURI_INTERNALS__.invoke("workshop_online");
    await click("Check again");
    await wait("three pending mods", () =>
      document.querySelector(".signal-tools")?.innerText.includes("Update 3 mods"),
    );
    await click("Update Fixture 43");
    await wait("single mod updated", () => document.querySelector("#mod-43")?.innerText.includes("Installed"));
    if (document.querySelector('.signal-mod-columns[aria-selected="true"]')) throw new Error("Update selected the row");
    await wait("missing mod action", () => document.querySelector('[aria-label="Download Fixture 45"]'));
    await click("Update 2 mods");
    await wait("remaining mods updated", () =>
      [44, 45].every((id) => document.querySelector("#mod-" + id)?.innerText.includes("Installed")),
    );
    if (document.querySelector('.signal-tools [title="Compact view"]'))
      throw new Error("Compact view still in toolbar");
    await click("Settings");
    const search = await wait("settings search", () => document.querySelector('input[aria-label="Search settings"]'));
    function findSetting(query) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(search, query);
      search.dispatchEvent(new Event("input", { bubbles: true }));
    }
    findSetting("  COMPACT  view ");
    (await wait("compact result", () => document.querySelector("#compact-servers"))).click();
    await wait("saved row height", () => localStorage.getItem("compactServers") === "true");
    findSetting("-noPause");
    await wait(
      "launch flag",
      () => document.querySelector("#option-noPause") && !document.querySelector("#compact-servers"),
    );
    findSetting("beta");
    await wait("channel", () => document.querySelector("#update-channel"));
    findSetting("unlikely-setting");
    await wait("no matching settings", () => document.body.innerText.includes("No matching settings"));
    async function chooseSection(name) {
      const tab = await wait(name, () =>
        Array.from(document.querySelectorAll('[role="tab"]')).find((tab) => tab.textContent.trim() === name),
      );
      tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    }
    await chooseSection("Appearance");
    await wait(
      "appearance tab",
      () =>
        !search.value &&
        document.querySelector("#theme") &&
        document.querySelector("#compact-servers")?.getAttribute("aria-checked") === "true",
    );
    (await wait("country flags", () => document.querySelector("#country-flags"))).click();
    (await wait("full country names", () => document.querySelector("#full-country-names"))).click();
    await wait("saved country display", () => {
      const settings = JSON.parse(localStorage.getItem("settings"));
      return settings.showCountryFlags && settings.showFullCountryNames;
    });
    findSetting("discord");
    await wait("discord result", () => document.querySelector("#discord-status"));
    document.querySelector('[role="dialog"] [aria-label="Clear search"]').click();
    await wait(
      "restored appearance",
      () => document.querySelector("#compact-servers") && !document.querySelector("#discord-status"),
    );
    await chooseSection("Game");
    const profile = await wait("profile", () => document.querySelector("#profile-name"));
    const pane = profile.closest('[role="tabpanel"]');
    const summary = pane.querySelector(".signal-arguments summary");
    const before = summary.offsetTop;
    summary.click();
    await wait("expanded command line", () => pane.querySelector(".signal-command").getBoundingClientRect().height > 0);
    if (pane.scrollHeight > pane.clientHeight || summary.offsetTop !== before) {
      throw new Error(
        `Expanded command line shifted or overflowed the Game pane (${pane.scrollHeight}/${pane.clientHeight})`,
      );
    }
    summary.click();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(profile, "Fixture Player");
    profile.dispatchEvent(new Event("input", { bubbles: true }));
    await wait("saved profile", () => JSON.parse(localStorage.getItem("settings")).profileName === "Fixture Player");
  }
  async function afterReload() {
    await wait(
      "persisted compact rows",
      () => document.querySelector("[data-server-id]")?.getBoundingClientRect().height === 36,
    );
    await wait("restored favourite", () => document.querySelector('[aria-label="Remove from favourites"]'));
    if (document.querySelector(".signal-setup, .signal-tour")) throw new Error("Welcome repeated");
    if (document.body.innerText.includes("Keep 100%")) throw new Error("Interface size suggestion repeated");
    await wait("restored country display", () => {
      const region = document.querySelector('[data-server-id] [role="gridcell"]:nth-child(4)');
      return region?.textContent === "United Kingdom" && region.querySelector("img")?.naturalWidth > 0;
    });
    await wait("restored recent", () => document.querySelector('button[title="Recent (1)"]'));
    (
      await wait("quick join after reload", () =>
        Array.from(document.querySelectorAll('[role="grid"] button')).find(
          (button) => button.textContent.trim() === "Play",
        ),
      )
    ).click();
    await wait("slow launch stays visible", () => document.body.innerText.includes("DayZ hasn’t opened yet"));
    await pause();
  }
  const reloaded = sessionStorage.getItem("reloaded");
  window.addEventListener("DOMContentLoaded", () => {
    const finish = (error) => window.__TAURI_INTERNALS__.invoke("finish", { error });
    (reloaded ? afterReload() : scenario()).then(
      () => {
        if (reloaded) return finish(null);
        const saved = JSON.parse(localStorage.getItem("settings"));
        localStorage.setItem("settings", JSON.stringify({ ...saved, afterLaunch: "close" }));
        sessionStorage.setItem("reloaded", "true");
        location.reload();
      },
      (error) => finish(String(error)),
    );
  });
  // A 4K screen at 125% desktop scaling, independent of the test runner's monitor.
  Object.defineProperties(window.screen, { width: { value: 3072 }, height: { value: 1728 } });
  if (!reloaded) {
    localStorage.setItem("settings", JSON.stringify({ language: "en-GB" }));
    localStorage.setItem("setupDone", "false");
  }
})();
