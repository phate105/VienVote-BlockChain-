import { activeCandidates, listElections } from "./blockchain.js";
import { STATUS, STATUS_LABEL } from "./config.js";
import { tablePagination } from "./pagination.js";
import {
  byId, element, mountPage, notice, number, numericCell, percent, renderRows, replaceQuery, selectElection,
} from "./utils.js";

const select = byId("election-select");
const official = byId("official-results");
const note = byId("results-note");
let preferred = new URLSearchParams(location.search).get("id");
let displayedElection;
let rows = [];
const pagination = tablePagination("result-candidates", "Phân trang kết quả ứng cử viên", renderCandidates);

function renderCandidates() {
  renderRows(byId("result-candidates"), pagination.slice(rows).map(({ id, name, votes, share }) => {
    const shareCell = element("td", { class: "vote-share" }, element("span", { class: "vote-share-content" },
      element("span", {}, `${number(share)}%`),
      element("span", { class: "share-track", "aria-hidden": "true" },
        element("span", { style: `width: ${share}%` }))));
    return [numericCell(id), name, numericCell(votes), shareCell];
  }), "Cuộc bầu cử không có ứng cử viên.");
}

const refresh = mountPage(async (state, current) => {
  const { at, contract } = state;
  const elections = await listElections(state);
  const election = preferred
    ? elections.find(({ id }) => String(id) === preferred)
    : elections.find(({ status }) => Number(status) === STATUS.ended) ?? elections[0];
  const ended = election && Number(election.status) === STATUS.ended;
  const data = ended ? await Promise.all([
    activeCandidates(state, election.id),
    contract.getResults(election.id, at),
    contract.getWinners(election.id, at),
  ]) : null;
  if (!current()) return;
  selectElection(select, elections, election ? String(election.id) : preferred);
  official.hidden = !data;
  if (!data) {
    if (election) {
      notice(note, Number(election.status) === STATUS.cancelled ? "Cuộc bầu cử đã hủy và không công bố kết quả."
        : `${STATUS_LABEL[Number(election.status)]}. Kết quả chính thức có sau giờ kết thúc.`);
    } else {
      notice(note, elections.length ? "Không tìm thấy cuộc bầu cử theo liên kết." : "Chưa có cuộc bầu cử.");
    }
    return;
  }

  notice(note);
  const { totalVotes, voterCount } = election;
  const [candidates, votes, winners] = data;
  const names = candidates.filter(({ id }) => winners.includes(id)).map(({ name }) => name).join(", ");
  const winnerLabel = winners.length > 1 ? "Đồng hạng" : "Người thắng";
  renderRows(byId("result-summary"), [
    ["Cuộc bầu cử", `#${election.id} · ${election.name}`],
    ["Tổng số cử tri được cấp quyền", number(voterCount)],
    ["Tổng số phiếu hợp lệ", number(totalVotes)],
    ["Tỷ lệ tham gia", `${number(percent(totalVotes, voterCount))}%`],
    [winnerLabel, names || "Không có người thắng (không có phiếu)."],
  ]);
  if (displayedElection !== election.id) pagination.reset();
  displayedElection = election.id;
  rows = candidates.map(({ id, name }, index) => ({
    id, name, votes: votes[index], share: percent(votes[index], totalVotes),
  }));
  renderCandidates();
});

select.addEventListener("change", () => {
  preferred = select.value;
  pagination.reset();
  replaceQuery("id", preferred);
  official.hidden = true;
  notice(note, "Đang tải kết quả…");
  void refresh();
});
