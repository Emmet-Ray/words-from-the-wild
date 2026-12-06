import "./key-settings.js";
import "./lookup-settings.js";

const pages = [document.querySelector("#words"), document.querySelector("#settings")];
const links = document.querySelectorAll(".navigation a");
const optionsOnly = new URLSearchParams(location.search).has("options");

document.querySelector(".app-shell").classList.toggle("options-only", optionsOnly);

function showPage() {
  const id = !optionsOnly && location.hash === "#words" ? "words" : "settings";
  for (const page of pages) page.hidden = page.id !== id;
  for (const link of links) {
    if (link.hash === `#${id}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  const heading = document.getElementById(`${id}-title`);
  document.title = `${heading.textContent} · Words from the Wild`;
  return heading;
}

window.addEventListener("hashchange", () => {
  const heading = showPage();
  window.scrollTo(0, 0);
  heading.focus({ preventScroll: true });
});

showPage();
