import { listElections } from "./blockchain.js";
import { STATUS } from "./config.js";
import { tablePagination } from "./pagination.js";
import { byId, electionRow, mountPage, number, renderRows } from "./utils.js";

let elections = [];
const pagination = tablePagination("recent-elections", "Phân trang cuộc bầu cử gần đây", renderElections);

function renderElections() {
  renderRows(byId("recent-elections"), pagination.slice(elections).map(electionRow), "Chưa có cuộc bầu cử.");
}

mountPage(async (state, current) => {
  const updated = await listElections(state);
  if (!current()) return;
  elections = updated;
  byId("dashboard-create-link").hidden = !state.isAdmin;
  byId("metric-all").textContent = number(elections.length);
  for (const [label, status] of Object.entries(STATUS)) {
    const metric = byId(`metric-${label}`);
    metric.textContent = number(elections.filter((election) => Number(election.status) === status).length);
  }
  renderElections();
});
