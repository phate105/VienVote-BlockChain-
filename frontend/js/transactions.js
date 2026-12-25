import { formatEther } from "/vendor/ethers.min.js";
import { ADMIN_EVENTS, readHistory, rpc } from "./blockchain.js";
import { electionDisplayName } from "./election-names.js";
import { renderPagination } from "./pagination.js";
import {
  byId, element, mountPage, notice, number, numericCell, renderRows, short,
} from "./utils.js";

const activities = {
  ElectionCreated: "Tạo cuộc bầu cử",
  ElectionUpdated: "Chỉnh sửa cuộc bầu cử",
  ElectionCancelled: "Hủy cuộc bầu cử",
  CandidateUpdated: "Chỉnh sửa ứng cử viên",
  CandidateRemoved: "Loại bỏ ứng cử viên",
  CandidateAdded: "Thêm ứng cử viên",
  VoterAuthorized: "Cấp quyền cử tri",
  VoterRevoked: "Thu hồi quyền cử tri",
  VoteCast: "Bỏ phiếu",
};

const form = byId("history-form");
const pageSize = byId("history-size");
const note = byId("history-note");
const details = byId("transaction-details");
const copyStatus = byId("copy-status");
const url = new URL(location.href);
const chosenHash = url.searchParams.get("hash")?.toLowerCase();
const filterNames = ["type", "election", "wallet", "from", "to", "tx"];
let filters = Object.fromEntries(filterNames.map((name) => [name, url.searchParams.get(name) ?? ""]));
let page = Math.max(1, Number.parseInt(url.searchParams.get("page"), 10) || 1);
let dataByHash = new Map();
let historyKey;
let displayedRows;
let displayedDetails;

for (const name of filterNames) form.elements.namedItem(name).value = filters[name];
if (filters.wallet || filters.from || filters.to) byId("history-more").open = true;
pageSize.value = ["10", "25", "50"].includes(url.searchParams.get("size")) ? url.searchParams.get("size") : "10";

const clock = new Intl.DateTimeFormat("sv-SE", {
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
});
const date = (timestamp) => clock.format(timestamp * 1000);
const activity = (event) => `${activities[event.name]} (${event.name})`;

function historyUrl(hash = "") {
  const target = new URL(location.pathname, location.origin);
  for (const name of filterNames) {
    if (filters[name]) target.searchParams.set(name, filters[name]);
  }
  if (page > 1) target.searchParams.set("page", page);
  if (pageSize.value !== "10") target.searchParams.set("size", pageSize.value);
  if (hash) target.searchParams.set("hash", hash);
  return target.pathname + target.search;
}

function receiptData(log) {
  if (!dataByHash.has(log.transactionHash)) {
    const read = Promise.all([rpc.getTransactionReceipt(log.transactionHash), rpc.getBlock(log.blockHash)])
      .then(([receipt, block]) => {
        if (!receipt || !block) throw new Error("Không tìm thấy receipt hoặc block của giao dịch.");
        return { receipt, block };
      })
      .catch((error) => {
        dataByHash.delete(log.transactionHash);
        throw error;
      });
    dataByHash.set(log.transactionHash, read);
  }
  return dataByHash.get(log.transactionHash);
}

function copyField(value, field, className) {
  const button = element("button", {
    type: "button", class: "copy-button", "aria-label": `Sao chép ${field}`, title: `Sao chép ${field}`,
  }, element("span", { class: "icon icon-copy", "aria-hidden": "true" }));
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(value);
      notice(copyStatus, `Đã sao chép ${field}.`, "success");
    } catch {
      notice(copyStatus, "Không thể truy cập bộ nhớ tạm. Bạn có thể chọn và sao chép giá trị trực tiếp.", "error");
    }
  });
  return element("span", { class: "copy-field" }, element("span", { class: className }, value), button);
}

function closeDetails() {
  details.hidden = true;
  displayedDetails = undefined;
  notice(copyStatus);
}

async function showDetails(hash, entry, contract) {
  const key = `${historyKey}:${hash}`;
  if (key === displayedDetails) return;

  displayedDetails = key;
  const { receipt, block, log, event } = entry;
  const eventFields = [];
  if (event.args.name !== undefined) {
    const name = event.args.candidateId === undefined ? electionDisplayName(event.args.name) : event.args.name;
    eventFields.push(["Tên", name]);
  }
  if (event.args.voter !== undefined) eventFields.push(["Ví cử tri", copyField(event.args.voter, "ví cử tri", "address")]);
  if (event.args.candidateId !== undefined) eventFields.push(["ID ứng cử viên", String(event.args.candidateId)]);

  const method = element("span", {}, "Đang tải…");
  const gasLimit = element("span", {}, "Đang tải…");
  renderRows(byId("transaction-fields"), [
    ["Transaction Hash", copyField(receipt.hash, "Transaction Hash", "hash")],
    ["Loại hoạt động", activity(event)],
    ["Election ID", String(event.args.electionId)],
    ["From (Người gửi)", copyField(receipt.from, "địa chỉ người gửi", "address")],
    ["To (Hợp đồng)", copyField(log.address, "địa chỉ hợp đồng", "address")],
    ["Method", method],
    ...eventFields,
  ]);
  renderRows(byId("transaction-block"), [
    ["Block Number", number(receipt.blockNumber)],
    ["Block Hash", copyField(receipt.blockHash, "Block Hash", "hash")],
    ["Gas Used", number(receipt.gasUsed)],
    ["Gas Limit", gasLimit],
    ["Phí giao dịch", `${formatEther(receipt.fee)} ETH`],
    ["Timestamp", date(block.timestamp)],
    ["Transaction Status", transactionStatus(receipt)],
  ]);
  notice(copyStatus);
  details.hidden = false;
  for (const link of document.querySelectorAll(".history-back")) link.href = historyUrl();

  try {
    const transaction = await rpc.getTransaction(hash);
    const parsed = transaction && contract.interface.parseTransaction(transaction);
    method.textContent = parsed?.fragment.format("full").replace(/^function /, "") ?? "—";
    gasLimit.textContent = transaction ? number(transaction.gasLimit) : "—";
  } catch {
    method.textContent = "—";
    gasLimit.textContent = "—";
  }
}

function transactionStatus(receipt) {
  if (receipt.status === 1) return element("span", { class: "tx-success" }, "Thành công");
  if (receipt.status === 0) return element("span", { class: "tx-error" }, "Thất bại");
  return "—";
}

function setActivityOptions(eventNames) {
  const select = byId("history-type");
  if (select.options.length === eventNames.length + 1) return;
  select.replaceChildren(element("option", { value: "" }, "Tất cả"), ...eventNames.map((name) =>
    element("option", { value: name }, activities[name])));
  select.value = filters.type;
}

function historyRow({ event, receipt, block }, index) {
  const href = historyUrl(receipt.hash);
  return [
    numericCell(index),
    element("a", { href, title: receipt.hash, class: "hash nowrap" }, short(receipt.hash)),
    activity(event), numericCell(event.args.electionId),
    element("span", { class: "address nowrap", title: receipt.from }, short(receipt.from)),
    numericCell(receipt.blockNumber), numericCell(receipt.gasUsed), date(block.timestamp),
    transactionStatus(receipt),
    element("a", { href, "aria-label": `Chi tiết giao dịch ${receipt.hash}` }, "Chi tiết"),
  ];
}

function changePage(next) {
  page = next;
  history.replaceState(null, "", historyUrl());
  void refresh();
}

const refresh = mountPage(async (state, current) => {
  const area = byId("history-body");
  const eventNames = [...ADMIN_EVENTS, "VoteCast"].filter((name) => state.contract.interface.hasEvent(name));
  if (filters.type && !eventNames.includes(filters.type)) filters = { ...filters, type: "" };
  const logs = await readHistory(state, null, eventNames);
  if (!current()) return;
  const key = state.deployment.blockHash;
  if (historyKey !== key) {
    dataByHash = new Map();
    historyKey = key;
  }
  setActivityOptions(eventNames);

  if (chosenHash) {
    const selected = logs.find(({ log }) => log.transactionHash === chosenHash);
    const entry = selected && { ...selected, ...await receiptData(selected.log) };
    if (!current()) return;
    area.hidden = true;
    byId("history-heading").hidden = Boolean(entry);
    document.title = entry ? "Chi tiết giao dịch" : "Lịch sử giao dịch";
    if (entry) {
      notice(note);
      void showDetails(chosenHash, entry, state.contract);
    } else {
      closeDetails();
      notice(note, "Không tìm thấy giao dịch trong nhật ký công khai.");
      note.append(" ", element("a", { href: historyUrl() }, "Quay lại danh sách"));
    }
    return;
  }

  const { type, election, wallet, from, to, tx } = filters;
  let visible = logs.filter(({ event, log }) =>
    (!tx || log.transactionHash.toLowerCase().includes(tx.toLowerCase())) &&
    (!type || event.name === type) &&
    (!election || String(event.args.electionId).includes(election)) &&
    (!wallet || [event.args.actor, event.args.voter].some((address) =>
      address?.toLowerCase().includes(wallet.toLowerCase()))));
  if (from || to) {
    const dated = await Promise.all(visible.map(async (entry) => ({
      entry,
      day: date((await receiptData(entry.log)).block.timestamp).slice(0, 10),
    })));
    visible = dated.filter(({ day }) => (!from || day >= from) && (!to || day <= to)).map(({ entry }) => entry);
  }
  if (!current()) return;

  const size = Number(pageSize.value);
  const totalPages = Math.max(1, Math.ceil(visible.length / size));
  page = Math.min(page, totalPages);
  const offset = (page - 1) * size;
  const entries = await Promise.all(visible.slice(offset, offset + size).map(async ({ log, event }) => ({
    event, ...await receiptData(log),
  })));
  if (!current()) return;

  area.hidden = false;
  notice(note);
  byId("history-count").textContent = `Tổng số giao dịch: ${number(visible.length)}`;
  const rowKey = JSON.stringify([historyKey, offset, totalPages, historyUrl(), entries.map(({ receipt }) => receipt.hash)]);
  if (rowKey !== displayedRows) {
    renderRows(byId("history-list"), entries.map((entry, index) => historyRow(entry, offset + index + 1)),
      "Không có giao dịch phù hợp với bộ lọc.");
    renderPagination(byId("history-pagination"), page, totalPages, changePage);
    displayedRows = rowKey;
  }
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const submitted = new FormData(form);
  const next = Object.fromEntries(filterNames.map((name) => [name, submitted.get(name).trim()]));
  if (next.from && next.to && next.from > next.to) {
    notice(byId("filter-notice"), "Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.", "error");
    return;
  }
  if (next.election) next.election = BigInt(next.election).toString();
  filters = next;
  notice(byId("filter-notice"));
  changePage(1);
});

form.addEventListener("reset", (event) => {
  event.preventDefault();
  for (const name of filterNames) form.elements.namedItem(name).value = "";
  form.requestSubmit();
});
pageSize.addEventListener("change", () => changePage(1));
