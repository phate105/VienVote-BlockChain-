import { byId, element } from "./utils.js";

export function renderPagination(nav, page, total, changePage) {
  nav.hidden = total <= 1;
  const key = `${page}:${total}`;
  if (nav.dataset.pages === key) return;
  nav.dataset.pages = key;

  const restoreFocus = nav.contains(document.activeElement);
  const start = Math.max(1, Math.min(page - 2, total - 4));
  const button = (label, target, disabled = false, current = false) => {
    const control = element("button", { type: "button" }, label);
    control.disabled = disabled;
    if (current) control.setAttribute("aria-current", "page");
    else control.addEventListener("click", () => changePage(target));
    return control;
  };
  nav.replaceChildren(
    button("« Trước", page - 1, page === 1),
    ...Array.from({ length: Math.min(5, total) }, (_, index) => {
      const target = start + index;
      return button(String(target), target, false, target === page);
    }),
    button("Sau »", page + 1, page === total),
  );
  if (restoreFocus && !nav.hidden) nav.querySelector('[aria-current="page"]')?.focus();
}

export function tablePagination(bodyId, label, onChange, { initialPage = 1, size = 10 } = {}) {
  const nav = element("nav", {
    class: "pagination table-pagination", "aria-label": label, hidden: "",
  });
  byId(bodyId).closest(".table-scroll").after(nav);
  let page = initialPage;
  return {
    get page() { return page; },
    reset() { page = 1; },
    slice(rows) {
      const total = Math.max(1, Math.ceil(rows.length / size));
      page = Math.min(page, total);
      renderPagination(nav, page, total, (target) => {
        page = target;
        onChange();
      });
      const offset = (page - 1) * size;
      return rows.slice(offset, offset + size);
    },
  };
}
