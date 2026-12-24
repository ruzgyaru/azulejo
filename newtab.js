"use strict";

const $ = (id) => document.getElementById(id);
const KEY = "karo-ayarlari";

/* Saat: WebGL açılmasa bile çalışsın diye önce kurulur */
const clock = $("clock");
let timer;
function tick() {
  clearTimeout(timer);
  const now = new Date();
  clock.textContent = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  timer = setTimeout(tick, 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 20);
}
tick();
document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });

/* Kayıtlı ayarlar */
const settings = { set: "azulejo", tile: 48, speed: 1, ink: "#0b2699" };
try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY))); } catch {}

/* Renk: desen, arayüz ve sekme ikonu aynı rengi kullanır */
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const pick = Math.random(); // her sekmeye rastgele bir karo ikonu
function colors() {
  const ink = rgb(settings.ink);
  // Açık bir renk seçilirse zemin koyulaşır, desen kaybolmaz
  const light = ink[0] * 0.3 + ink[1] * 0.59 + ink[2] * 0.11 > 0.55;
  const paper = light ? "#14161c" : "#e9eef3";
  document.documentElement.style.setProperty("--ink", settings.ink);
  document.documentElement.style.setProperty("--paper", paper);
  $("icon").href = TileField.icon({ set: settings.set, pick, ink: settings.ink, paper });
  return { ink, paper: rgb(paper) };
}

const field = new TileField($("field"), { ...settings, ...colors(), maxFps: 60 });

const sets = [...document.querySelectorAll("[data-set]")];
const swatches = [...document.querySelectorAll("[data-ink]")];
swatches.forEach((b) => b.style.setProperty("--c", b.dataset.ink));
function show() {
  sets.forEach((b) => b.setAttribute("aria-pressed", b.dataset.set === settings.set));
  let preset = false;
  swatches.forEach((b) => {
    const on = b.dataset.ink === settings.ink;
    preset ||= on;
    b.setAttribute("aria-pressed", on);
  });
  $("custom").value = settings.ink;
  $("custom").classList.toggle("on", !preset);
  $("tile").value = settings.tile;
  $("speed").value = settings.speed;
}
function change(next) {
  Object.assign(settings, next);
  field.set({ ...next, ...colors() });
  localStorage.setItem(KEY, JSON.stringify(settings));
  show();
}
show();
sets.forEach((b) => b.addEventListener("click", () => change({ set: b.dataset.set })));
swatches.forEach((b) => b.addEventListener("click", () => change({ ink: b.dataset.ink })));
$("custom").addEventListener("input", (e) => change({ ink: e.target.value }));
$("tile").addEventListener("input", (e) => change({ tile: +e.target.value }));
$("speed").addEventListener("input", (e) => change({ speed: +e.target.value }));

/* Ayar çubuğu: saate tıkla ya da H */
function toggle() {
  const bar = $("bar");
  bar.hidden = !bar.hidden;
  clock.setAttribute("aria-expanded", !bar.hidden);
}
clock.addEventListener("click", toggle);
addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() === "h" && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) toggle();
});
