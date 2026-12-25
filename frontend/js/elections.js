import { listElections } from "./blockchain.js";
import { tablePagination } from "./pagination.js";
import { byId, electionRow, mountPage, number, renderRows, replaceQuery } from "./utils.js";

const filter = byId("status-filter");
const search = byId("election-search");
const params = new URLSearchParams(location.search);
const requestedStatus = params.get("status");
if (Array.from(filter.options).some(({ value }) => value === requestedStatus)) filter.value = requestedStatus;
search.value = params.get("q") ?? "";
let elections = [];
const initialPage = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
const pagination = tablePagination("election-list", "Phân trang cuộc bầu cử", showElections, { initialPage });

function showElections() {
  const query = search.value.trim().toLowerCase();
  const visible = elections.filter(({ status, id, name }) =>
    (!filter.value || filter.value === String(status)) && (String(id).includes(query) || name.toLowerCase().includes(query)));
  const count = byId("election-count");
  const label = `${number(visible.length)} cuộc bầu cử`;
  if (count.textContent !== label) count.textContent = label;
  const rows = pagination.slice(visible);
  const page = pagination.page > 1 ? String(pagination.page) : "";
  if ((new URLSearchParams(location.search).get("page") ?? "") !== page) replaceQuery("page", page);
  renderRows(byId("election-list"), rows.map(electionRow), "Không có cuộc bầu cử phù hợp.");
}

function applyFilter() {
  pagination.reset();
  showElections();
}

filter.addEventListener("change", () => {
  replaceQuery("status", filter.value);
  applyFilter();
});
search.addEventListener("input", () => {
  replaceQuery("q", search.value.trim());
  applyFilter();
});
byId("election-clear").addEventListener("click", () => {
  search.value = "";
  filter.value = "";
  replaceQuery("status", "");
  replaceQuery("q", "");
  applyFilter();
});
mountPage(async (state, current) => {
  const updated = await listElections(state);
  if (!current()) return;
  byId("create-election-link").hidden = !state.isAdmin;
  elections = updated;
  showElections();
});
