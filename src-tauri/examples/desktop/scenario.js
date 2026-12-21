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
    const input = await wait("search", () => document.querySelector('input[type="search"]'));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "absent");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await wait("empty search", () => document.body.innerText.includes("No servers match"));
    await click("Clear search");
    await wait("server with missing mod", () => document.body.innerText.includes("Fixture Island"));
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
    await click("Settings");
    const profile = await wait("profile", () => document.querySelector("#profile-name"));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(profile, "Fixture Player");
    profile.dispatchEvent(new Event("input", { bubbles: true }));
    await wait("saved profile", () => JSON.parse(localStorage.getItem("settings")).profileName === "Fixture Player");
  }
  async function afterReload() {
    await wait("restored favourite", () => document.querySelector('[aria-label="Remove from favourites"]'));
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
  if (!reloaded) localStorage.setItem("settings", JSON.stringify({ language: "en-GB" }));
  localStorage.setItem("setupDone", "true");
})();
