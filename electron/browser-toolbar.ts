import { ipcRenderer } from "electron";
import { leisureText, type BrowserState } from "../shared/leisure";

// Runs only in the local toolbar. Never expose a bridge to the page below it.
window.addEventListener("DOMContentLoaded", () => {
  const form = document.querySelector("form")!;
  const address = document.querySelector("input")!;
  const audit = document.querySelector("select")!;
  const [back, forward, refresh, go] = document.querySelectorAll("button");
  let current = "";
  let loading = false;
  const command = (what: string, value?: string) =>
    ipcRenderer.send("leisure:toolbar", what, value);
  back.onclick = () => command("back");
  forward.onclick = () => command("forward");
  refresh.onclick = () => command(loading ? "stop" : "reload");
  form.onsubmit = (e) => {
    e.preventDefault();
    const value = address.value.trim();
    command("go", value.includes("://") ? value : "https://" + value);
    address.blur();
  };
  address.onkeydown = (e) => {
    if (e.key === "Escape") {
      address.value = current;
      address.blur();
    }
  };
  address.onfocus = () => address.select();
  ipcRenderer.on("leisure:state", (_, s: BrowserState) => {
    const t = (key: Parameters<typeof leisureText>[1]) =>
      leisureText(s.locale, key);
    document.documentElement.lang = s.locale;
    document.title = `LeenFlow · ${t("browse")}`;
    address.setAttribute("aria-label", "HTTPS");
    current = s.url;
    if (document.activeElement !== address) address.value = current;
    back.disabled = !s.back;
    forward.disabled = !s.forward;
    back.title = t("back");
    forward.title = t("forward");
    loading = s.busy;
    refresh.textContent = loading ? "×" : "↻";
    refresh.title = t(loading ? "stop" : "reload");
    go.textContent = t("open");
    document.querySelector("strong")!.textContent = current
      ? new URL(current).origin
      : "LeenFlow";
    document.querySelector("span")!.textContent = s.error ? t("blocked") : "";
    audit.setAttribute("aria-label", t("audit"));
    audit.replaceChildren(
      new Option(`${t("audit")} · ${s.visits.length}`),
      ...s.visits.map((v) => new Option(v)),
    );
  });
  command("ready");
});
