import { useSyncExternalStore } from "react";
const key = "knowvia.theme";
const media = window.matchMedia("(prefers-color-scheme: dark)");
const read = () => localStorage.getItem(key) || "system";
function apply() {
  const mode = read();
  document.documentElement.dataset.theme =
    mode === "system" ? (media.matches ? "dark" : "light") : mode;
}
media.addEventListener("change", apply);
window.addEventListener("storage", apply);
apply();
function subscribe(fn: () => void) {
  window.addEventListener("themechange", fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener("themechange", fn);
    window.removeEventListener("storage", fn);
  };
}
export function Theme() {
  const mode = useSyncExternalStore(subscribe, read);
  return (
    <label>
      外观主题
      <select
        value={mode}
        onChange={(e) => {
          localStorage.setItem(key, e.target.value);
          apply();
          window.dispatchEvent(new Event("themechange"));
        }}
      >
        <option value="system">跟随系统</option>
        <option value="light">浅色</option>
        <option value="dark">深色</option>
      </select>
    </label>
  );
}
