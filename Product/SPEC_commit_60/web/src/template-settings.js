export const DESIGN_TEMPLATE_KEY = "lecture.designTemplate";
export const DEFAULT_DESIGN_TEMPLATE = "classroom-dark";
export const DESIGN_TEMPLATES = Object.freeze([
  "classroom-dark",
  "reading-room",
  "warm-dark",
  "notebook",
]);

export function normalizeDesignTemplate(value) {
  return DESIGN_TEMPLATES.includes(value) ? value : DEFAULT_DESIGN_TEMPLATE;
}

export function applyDesignTemplate(root, storage, requested) {
  const selected = normalizeDesignTemplate(requested);
  root.dataset.template = selected;
  storage?.setItem?.(DESIGN_TEMPLATE_KEY, selected);
  return selected;
}

export function setupTemplateSettings({ root = document.documentElement, storage = localStorage } = {}) {
  let selected = applyDesignTemplate(root, storage, storage?.getItem?.(DESIGN_TEMPLATE_KEY));
  const cards = [...document.querySelectorAll("[data-template-choice]")];

  const render = () => cards.forEach((card) => {
    const active = card.dataset.templateChoice === selected;
    card.classList.toggle("selected", active);
    card.setAttribute("aria-pressed", String(active));
  });

  cards.forEach((card) => card.addEventListener("click", () => {
    selected = applyDesignTemplate(root, storage, card.dataset.templateChoice);
    render();
  }));
  render();
  return selected;
}
