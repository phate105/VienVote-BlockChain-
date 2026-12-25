const paths = {
  overview: ["M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"],
  elections: ["M3 6h18v14H3zM7 3v5m10-5v5M3 10h18m-14 4h3m4 0h3m-10 3h3"],
  ballot: ["m8 4 6-2 3 7-6 2zM4 11h16l2 4v6H2v-6zM2 15h20m-12-3h4"],
  results: ["M3 3v18h18M8 17v-5m5 5V8m5 9V5"],
  settings: ["M4 7h16M4 12h16M4 17h16M8 4v6m8-1v6m-5-1v6"],
  history: ["M3 12a9 9 0 1 1 2.6 6.4M3 12V6m0 6h6m3-5v5l3 2"],
  wallet: ["M20 8V5H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h15v-4m-3-8h4v8h-4a4 4 0 0 1 0-8zm0 4h.01"],
  vote: ["M4 4h16v16H4zM7 12l3 3 7-7"],
  user: ["M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"],
  people: ["M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m19 0v-2a4 4 0 0 0-3-4m-6-8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zm4-3a3.5 3.5 0 0 1 0 7"],
  info: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zm-9 4v-4m0-4h.01"],
  clock: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zm-9-5v5l4 2"],
  active: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM10 8l6 4-6 4z"],
  ended: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM8 12l3 3 5-6"],
  menu: ["M4 6h16M4 12h16M4 18h16"],
  sun: ["M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M19 5l-1.4 1.4M6.4 17.6 5 19"],
  moon: ["M20.5 14a8.6 8.6 0 0 1-10.5-10.5A9 9 0 1 0 20.5 14z"],
};

export function icon(name) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "ui-icon");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const shape of paths[name] ?? []) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", shape);
    svg.append(path);
  }
  return svg;
}
