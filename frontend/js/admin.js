import { ZeroAddress, getAddress } from "/vendor/ethers.min.js";
import { listElections } from "./blockchain.js";
import { STATUS } from "./config.js";
import { tablePagination } from "./pagination.js";
import { writableContract } from "./wallet.js";
import {
  addressText, byId, date, element, mountPage, notice, numericCell, renderRows,
  replaceQuery, selectElection, statusText, transact,
} from "./utils.js";

const select = byId("election-select");
const createForm = byId("create-election");
const createPanel = byId("create-panel");
const candidateForm = byId("add-candidate");
const voterForm = byId("authorize-voter");
const transactionStatus = byId("transaction-status");
let preferred = new URLSearchParams(location.search).get("id");
let context;
let selected;
let editable = false;
let pending = false;
let elections = [];
let roster = { candidates: [], voters: [] };
let editing;
const editDialog = byId('edit-dialog');
const editForm = byId('edit-form');
const electionPager = tablePagination("admin-elections", "Phân trang cuộc bầu cử", renderElections);
const rosterPagers = {
  candidate: tablePagination("admin-candidates", "Phân trang ứng cử viên", renderRoster),
  voter: tablePagination("authorized-voters", "Phân trang cử tri", renderRoster),
};

function openCreateFormFromLink() {
  if (location.hash === "#create-election") createPanel.open = true;
}

openCreateFormFromLink();
window.addEventListener("hashchange", openCreateFormFromLink);

function updateControls() {
  for (const control of createForm.elements) control.disabled = pending;
  for (const form of [candidateForm, voterForm]) {
    for (const control of form.elements) control.disabled = pending || !editable;
  }
  for (const button of byId("authorized-voters").querySelectorAll("button")) {
    button.disabled = pending || !editable;
  }
}

function changeSelection(id) {
  preferred = String(id);
  selected = null;
  editable = false;
  updateControls();
  byId("management-tools").hidden = true;
  replaceQuery("id", preferred);
  void refresh();
}

function action(label, run) {
  const button = element("button", { type: "button", class: "link-button" }, label);
  button.addEventListener("click", run);
  return button;
}

function localInput(seconds) {
  const time = new Date(Number(seconds) * 1000);
  return new Date(time.getTime() - time.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

function openEdit(election, candidate) {
  if (pending || !context) return;
  editing = { election, candidate, account: context.wallet.account };
  byId("edit-heading").textContent = candidate ? "Sửa ứng cử viên" : "Chỉnh sửa cuộc bầu cử";
  editForm.elements.name.value = (candidate ?? election).name;
  editForm.elements.description.value = (candidate ?? election).description;
  for (const field of editForm.querySelectorAll(".edit-dates")) field.hidden = Boolean(candidate);
  editForm.elements.start.value = localInput(election.startTime);
  editForm.elements.end.value = localInput(election.endTime);
  notice(byId("edit-error"));
  editDialog.showModal();
}

byId("edit-back").addEventListener("click", () => editDialog.close());
editForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!context || !editing || pending) return;
  const { election, candidate, account } = editing;
  const name = editForm.elements.name.value.trim();
  const description = editForm.elements.description.value.trim();
  const start = Math.floor(new Date(editForm.elements.start.value).getTime() / 1000);
  const end = Math.floor(new Date(editForm.elements.end.value).getTime() / 1000);
  let error = name ? "" : "Hãy nhập tên.";
  if (account !== context.wallet.account) error = "Ví đã thay đổi. Hãy mở lại biểu mẫu.";
  if (!candidate && !(start > context.block.timestamp && end > start)) {
    error ||= "Giờ bắt đầu phải ở tương lai và trước giờ kết thúc.";
  }
  if (error) return notice(byId("edit-error"), error, "error");
  editDialog.close();
  await submit((contract) => candidate
    ? contract.updateCandidate(election.id, candidate.id, name, description)
    : contract.updateElection(election.id, name, description, start, end),
  { anchor: candidate ? byId("candidate-heading") : byId("all-heading") });
});

function renderRoster() {
  const query = (type) => byId(type + "-search").value.trim().toLowerCase();
  const candidateFilter = byId("candidate-filter").value;
  const voterFilter = byId("voter-filter").value;
  const candidateQuery = query("candidate");
  const voterQuery = query("voter");
  const candidates = roster.candidates.filter(({ id, name, removed }) =>
    (String(id).includes(candidateQuery) || name.toLowerCase().includes(candidateQuery)) &&
    (!candidateFilter || (candidateFilter === "removed") === removed));
  const voters = roster.voters.filter(({ address, authorized, voted }) => address.toLowerCase().includes(voterQuery) &&
    (!voterFilter || { authorized, revoked: !authorized, voted, unvoted: !voted }[voterFilter]));
  byId("candidate-count").textContent = candidates.length + " kết quả";
  byId("voter-count").textContent = voters.length + " kết quả";
  renderRows(byId("admin-candidates"), rosterPagers.candidate.slice(candidates).map((candidate) => {
    const { id, name, description, removed } = candidate;
    const election = selected;
    const available = editable && !removed && context.contract.interface.hasFunction("updateCandidate");
    return [numericCell(id), name, element("span", { class: "long-text" }, description || "—"),
      removed ? "Đã loại bỏ" : "Đang hoạt động", available
        ? element("span", {}, action("Sửa", () => openEdit(election, candidate)), " ",
          action("Loại bỏ", () => {
            if (!pending && window.confirm("Loại bỏ ứng cử viên " + name + "?")) {
              void submit((contract) => contract.removeCandidate(election.id, id), { anchor: byId("candidate-heading") });
            }
          })) : "—"];
  }), "Không có ứng cử viên phù hợp.");
  renderRows(byId("authorized-voters"), rosterPagers.voter.slice(voters).map(({ address, authorized, voted }) => {
    const electionId = selected?.id;
    return [addressText(address), authorized ? "Được cấp quyền" : "Đã thu hồi quyền", voted ? "Đã bỏ phiếu" : "Chưa bỏ phiếu",
      editable && authorized ? action("Thu hồi quyền", () => {
        if (!pending && window.confirm("Thu hồi quyền của ví " + address + "?")) {
          void submit((contract) => contract.revokeVoter(electionId, address));
        }
      }) : "—"];
  }), "Không có cử tri phù hợp.");
  updateControls();
}

for (const type of ["candidate", "voter"]) {
  function applyFilter() {
    rosterPagers[type].reset();
    renderRoster();
  }
  byId(type + "-search").addEventListener("input", applyFilter);
  byId(type + "-filter").addEventListener("change", applyFilter);
  byId(type + "-clear").addEventListener("click", () => {
    byId(type + "-search").value = "";
    byId(type + "-filter").value = "";
    applyFilter();
  });
}

function renderElections() {
  const upgraded = context.contract.interface.hasFunction("updateElection");
  renderRows(byId("admin-elections"), electionPager.slice(elections).map((item) => {
    const manage = element("button", { type: "button", class: "link-button", "aria-label": `Quản lý cuộc bầu cử ${item.name}` }, "Quản lý");
    manage.addEventListener("click", () => {
      changeSelection(item.id);
      select.focus();
    });
    return [
      numericCell(item.id), item.name, date(item.startTime), date(item.endTime), statusText(item.status),
      numericCell(item.candidateCount), numericCell(item.voterCount), numericCell(item.totalVotes), upgraded && Number(item.status) === STATUS.upcoming
        ? element("span", {}, manage, " ", action("Chỉnh sửa", () => openEdit(item)), " ",
          action("Hủy", () => {
            if (!pending && window.confirm("Hủy cuộc bầu cử này? Thao tác không thể hoàn tác.")) {
              void submit((contract) => contract.cancelElection(item.id), { anchor: byId("all-heading") });
            }
          })) : manage,
    ];
  }), "Chưa có cuộc bầu cử.");
}

const refresh = mountPage(async (state, current) => {
  const access = byId("admin-access");
  const tools = byId("admin-tools");
  if (!state.isAdmin) {
    context = null;
    editDialog.close();
    tools.hidden = true;
    transactionStatus.hidden = true;
    notice(access, state.wallet.ready
      ? `Trang quản trị dành cho ví triển khai contract: ${state.admin}.`
      : "Kết nối ví quản trị viên để mở trang này.");
    return;
  }

  const nextElections = await listElections(state);
  const election = nextElections.find(({ id }) => String(id) === preferred) ?? nextElections[0];
  const { contract, at } = state;
  const upgraded = contract.interface.hasFunction("updateElection");
  const [candidates, voters, authorized] = election ? await Promise.all([
    contract.getCandidates(election.id, at),
    upgraded ? contract.getKnownVoters(election.id, at) : contract.getAuthorizedVoters(election.id, at),
    contract.getAuthorizedVoters(election.id, at),
  ]) : [[], [], []];
  const rights = new Set(authorized);
  const [candidateRows, voterRows] = await Promise.all([
    Promise.all(candidates.map(async (candidate) => ({
      id: candidate.id, name: candidate.name, description: candidate.description,
      removed: upgraded && await contract.isCandidateRemoved(election.id, candidate.id, at),
    }))),
    Promise.all(voters.map(async (address) => ({
      address, authorized: rights.has(address), voted: await contract.hasVoted(election.id, address, at),
    }))),
  ]);
  if (!current()) return;
  elections = nextElections;
  if (selected?.id !== election?.id) {
    rosterPagers.candidate.reset();
    rosterPagers.voter.reset();
  }
  roster = { candidates: candidateRows, voters: voterRows };

  context = state;
  selected = selectElection(select, elections, election ? String(election.id) : null);
  editable = Boolean(selected && Number(selected.status) === STATUS.upcoming);
  byId("candidate-controls").hidden = !editable;
  byId("voter-controls").hidden = !editable;
  tools.hidden = false;
  byId("chain-clock").textContent = `Mốc giờ hệ thống: ${date(state.block.timestamp)} (theo múi giờ của bạn).`;
  notice(access);
  if (transactionStatus.textContent) transactionStatus.hidden = false;
  renderElections();

  byId("management-tools").hidden = !selected;
  notice(byId("management-note"), selected
    ? (editable ? "" : Number(selected.status) === STATUS.cancelled
      ? "Danh sách đã khóa vì cuộc bầu cử đã hủy." : "Danh sách đã khóa từ thời điểm cuộc bầu cử bắt đầu.")
    : "Tạo một cuộc bầu cử để quản lý ứng cử viên và cử tri.");
  renderRoster();
});

select.addEventListener("change", () => changeSelection(select.value));

function positionStatus(form) {
  const section = form?.closest(".manage-form, .disclosure") ?? form ?? byId("authorized-voters").closest(".table-scroll");
  section.after(transactionStatus);
}

async function submit(operation, { form, anchor = form } = {}) {
  if (pending || !context) return;
  const { contract, wallet } = context;
  pending = true;
  positionStatus(anchor);
  updateControls();
  try {
    const receipt = await transact(transactionStatus, async () => {
      const writer = await writableContract(contract, wallet.account);
      return operation(writer);
    });
    if (receipt) {
      form?.reset();
      const created = receipt.logs.map((log) => contract.interface.parseLog(log))
        .find((event) => event?.name === "ElectionCreated");
      if (created) {
        electionPager.reset();
        preferred = String(created.args.electionId);
        replaceQuery("id", preferred);
      }
    }
    await refresh();
  } finally {
    pending = false;
    updateControls();
  }
}

createForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!context || pending) return;
  positionStatus(createForm);
  const data = new FormData(createForm);
  const name = data.get("name").trim();
  const description = data.get("description").trim();
  const start = Math.floor(new Date(data.get("start")).getTime() / 1000);
  const end = Math.floor(new Date(data.get("end")).getTime() / 1000);
  if (!name || !Number.isFinite(start) || !Number.isFinite(end)) {
    return notice(transactionStatus, "Nhập tên, thời điểm bắt đầu và thời điểm kết thúc.", "error");
  }
  if (end <= start) return notice(transactionStatus, "Thời điểm kết thúc phải sau thời điểm bắt đầu.", "error");
  if (start <= context.block.timestamp) {
    const chainTime = date(context.block.timestamp);
    return notice(transactionStatus, `Giờ bắt đầu phải sau ${chainTime}.`, "error");
  }
  await submit((contract) => contract.createElection(name, description, start, end), { form: createForm });
});

candidateForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!selected || !editable || pending) return;
  positionStatus(candidateForm);
  const data = new FormData(candidateForm);
  const name = data.get("name").trim();
  const description = data.get("description").trim();
  if (!name) return notice(transactionStatus, "Nhập tên ứng cử viên.", "error");
  const electionId = selected.id;
  await submit((contract) => contract.addCandidate(electionId, name, description), { form: candidateForm });
});

voterForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!selected || !editable || pending) return;
  positionStatus(voterForm);
  let address;
  try {
    address = getAddress(new FormData(voterForm).get("address").trim());
    if (address === ZeroAddress) throw new Error();
  } catch {
    return notice(transactionStatus, "Nhập địa chỉ Ethereum hợp lệ và khác địa chỉ 0.", "error");
  }
  const electionId = selected.id;
  await submit((contract) => contract.authorizeVoter(electionId, address), { form: voterForm });
});
