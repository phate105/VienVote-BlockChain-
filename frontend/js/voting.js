import { activeCandidates, listElections } from "./blockchain.js";
import { STATUS } from "./config.js";
import { tablePagination } from "./pagination.js";
import { onWalletChange, writableContract } from "./wallet.js";
import {
  addressText, byId, date, element, link, mountPage, notice, numericCell, pageUrl,
  renderRows, replaceQuery, selectElection, short, statusText, transact,
} from "./utils.js";

const select = byId("election-select");
const form = byId("vote-form");
const voteButton = byId("vote-button");
const transactionStatus = byId("transaction-status");
let preferred = new URLSearchParams(location.search).get("id");
let context;
let pending = false;
let lastSelection;
let candidateList;
let selectedCandidateId;
let reviewed;
const review = byId("vote-review");
const pagination = tablePagination("voting-candidates", "Phân trang ứng cử viên bỏ phiếu", renderCandidates);

function selectedCandidate() {
  return context?.candidates.find(({ id }) => String(id) === selectedCandidateId);
}

function updateControls() {
  const eligible = Boolean(context?.eligible && !pending);
  const picked = selectedCandidate();
  byId("vote-review-submit").disabled = pending;
  for (const radio of form.querySelectorAll("input[type=radio]")) radio.disabled = !eligible;
  voteButton.disabled = !eligible || !picked;
  notice(byId("vote-picked"), picked && eligible && !form.querySelector("input[name=candidate]:checked") ? `Đã chọn ${picked.name}` : "");
  select.disabled = pending || !select.querySelector("option[value]:not([disabled])");
}

function renderCandidates() {
  if (!context) return;
  renderRows(byId("voting-candidates"), pagination.slice(context.candidates).map(({ id, name, description }) => {
    const radio = element("input", {
      type: "radio", name: "candidate", value: id, id: `candidate-${id}`, "aria-label": name,
    });
    radio.checked = String(id) === selectedCandidateId;
    return [
      radio, numericCell(id), element("label", { for: radio.id }, name),
      element("span", { class: "long-text" }, description || "—"),
    ];
  }), "Chưa có ứng cử viên.");
  updateControls();
}

const refresh = mountPage(async (state, current) => {
  const elections = await listElections(state);
  const election = preferred
    ? elections.find(({ id }) => String(id) === preferred)
    : elections.find(({ status }) => Number(status) === STATUS.active) ?? elections[0];
  const { account, ready } = state.wallet;
  let candidates = [];
  let authorized = false;
  let voted = false;
  if (election) {
    [candidates, authorized, voted] = await Promise.all([
      activeCandidates(state, election.id),
      ready && state.contract.isAuthorized(election.id, account, state.at),
      ready && state.contract.hasVoted(election.id, account, state.at),
    ]);
  }
  if (!current()) return;

  selectElection(select, elections, election ? String(election.id) : preferred);
  byId("voting-details").hidden = !election;
  if (!election) {
    context = null;
    notice(byId("voting-selection-note"), elections.length
      ? "Không tìm thấy cuộc bầu cử theo liên kết. Hãy chọn một cuộc bầu cử trong danh sách."
      : "Chưa có cuộc bầu cử.");
    return;
  }
  notice(byId("voting-selection-note"));
  const status = Number(election.status);
  const eligible = status === STATUS.active && authorized && !voted && candidates.length > 0;
  const selectionKey = `${state.deployment.blockHash}:${election.id}:${account}:${ready}`;
  const selectionChanged = lastSelection !== selectionKey;
  if (lastSelection && lastSelection !== selectionKey && !pending) notice(transactionStatus);
  lastSelection = selectionKey;
  context = { ...state, election, candidates, eligible };
  if (selectionChanged) {
    pagination.reset();
    selectedCandidateId = undefined;
  }
  if (review.open && (!eligible || reviewed.key !== selectionKey)) {
    review.close();
    notice(transactionStatus, "Điều kiện bỏ phiếu hoặc ví đã thay đổi. Hãy kiểm tra lại.", "error");
  }

  renderRows(byId("voting-info"), [
    ["Cuộc bầu cử", `#${election.id} · ${election.name}`],
    ["Mô tả", element("span", { class: "long-text" }, election.description || "—")],
    ["Thời gian bắt đầu", date(election.startTime)],
    ["Thời gian kết thúc", date(election.endTime)],
    ["Trạng thái", statusText(election.status)],
    ["Địa chỉ ví", account ? addressText(account) : "Chưa kết nối"],
    ["Quyền bỏ phiếu", ready ? (authorized ? "Đã được cấp quyền" : "Chưa được cấp quyền") : "Chưa xác định"],
    ["Đã bỏ phiếu", ready ? (voted ? "Đã bỏ phiếu" : "Chưa bỏ phiếu") : "Chưa xác định"],
  ]);
  const listKey = JSON.stringify(candidates.map(({ id, name, description }) => [String(id), name, description]));
  if (selectionChanged || candidateList !== listKey) {
    candidateList = listKey;
    renderCandidates();
  }

  const note = byId("voting-note");
  if (status === STATUS.ended) {
    note.replaceChildren("Cuộc bầu cử đã kết thúc. ", link("Xem kết quả chính thức", pageUrl("results", election.id)));
  } else if (status === STATUS.upcoming) note.textContent = "Chưa đến giờ bỏ phiếu.";
  else if (status === STATUS.cancelled) note.textContent = "Cuộc bầu cử đã hủy.";
  else if (!ready) note.textContent = "Kết nối ví để kiểm tra quyền bỏ phiếu.";
  else if (voted) note.textContent = "Ví này đã bỏ phiếu. Bạn có thể xem lại trong lịch sử giao dịch.";
  else if (!authorized) note.textContent = "Ví này chưa được cấp quyền bỏ phiếu.";
  else if (!candidates.length) note.textContent = "Cuộc bầu cử chưa có ứng cử viên.";
  else note.textContent = "Mỗi ví được cấp quyền có một lượt bỏ phiếu.";
  updateControls();
});

select.addEventListener("change", () => {
  preferred = select.value;
  replaceQuery("id", preferred);
  context = null;
  byId("voting-details").hidden = true;
  void refresh();
});
form.addEventListener("change", (event) => {
  if (event.target.name !== "candidate") return;
  selectedCandidateId = event.target.value;
  updateControls();
});
onWalletChange(() => {
  context = null;
  // Xóa lựa chọn cả khi ví phát sự kiện nhưng giữ nguyên địa chỉ.
  candidateList = undefined;
  selectedCandidateId = undefined;
  updateControls();
  if (review.open) {
    review.close();
    notice(transactionStatus, "Ví hoặc mạng đã thay đổi. Hãy kiểm tra lại lựa chọn.", "error");
  }
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!context?.eligible || pending) return;
  const candidate = selectedCandidate();
  if (!candidate || review.open) return;
  reviewed = { key: lastSelection, candidate, ...context };
  byId("vote-review-election").textContent = `Cuộc bầu cử: ${context.election.name}`;
  byId("vote-review-candidate").textContent = `Ứng cử viên: ${candidate.name}`;
  byId("vote-review-wallet").textContent = `Ví: ${short(context.wallet.account)}`;
  review.showModal();
});

byId("vote-review-back").addEventListener("click", () => review.close());
byId("vote-review-submit").addEventListener("click", async () => {
  if (!review.open || pending || !reviewed) return;
  const { contract, election, wallet, candidate } = reviewed;
  pending = true;
  review.close();
  updateControls();
  try {
    await transact(transactionStatus, async () => {
      const writer = await writableContract(contract, wallet.account);
      await writer.vote.staticCall(election.id, candidate.id);
      return writer.vote(election.id, candidate.id);
    });
    await refresh();
  } finally {
    pending = false;
    updateControls();
  }
});
