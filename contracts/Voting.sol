// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

contract Voting {
    enum ElectionStatus { Upcoming, Active, Ended, Cancelled }

    struct Candidate {
        uint256 id;
        string name;
        string description;
    }

    struct Voter {
        uint256 index; // Vị trí trong danh sách + 1. Giá trị 0 nghĩa là chưa được cấp quyền.
        bool voted;
    }

    struct Election {
        string name;
        string description;
        uint256 startTime;
        uint256 endTime;
        Candidate[] candidates;
        address[] voterAddresses;
        mapping(address => Voter) voters;
        mapping(uint256 => uint256) voteCounts;
        uint256 totalVotes;
        bool cancelled;
        uint256 removedCount;
        mapping(uint256 => bool) removed;
        address[] knownVoters;
        mapping(address => bool) known;
    }

    struct ElectionInfo {
        uint256 id;
        string name;
        string description;
        uint256 startTime;
        uint256 endTime;
        ElectionStatus status;
        uint256 candidateCount;
        uint256 voterCount;
        uint256 totalVotes;
    }

    address public immutable admin;
    uint256 private electionCount;
    mapping(uint256 => Election) private elections;

    event ElectionCreated(uint256 indexed electionId, address indexed actor, string name);
    event ElectionUpdated(uint256 indexed electionId, address indexed actor, string name);
    event ElectionCancelled(uint256 indexed electionId, address indexed actor);
    event CandidateAdded(uint256 indexed electionId, address indexed actor, uint256 candidateId, string name);
    event CandidateUpdated(uint256 indexed electionId, address indexed actor, uint256 candidateId, string name);
    event CandidateRemoved(uint256 indexed electionId, address indexed actor, uint256 candidateId);
    event VoterAuthorized(uint256 indexed electionId, address indexed actor, address voter);
    event VoterRevoked(uint256 indexed electionId, address indexed actor, address voter);
    event VoteCast(uint256 indexed electionId, address indexed actor, uint256 candidateId);

    constructor() {
        admin = msg.sender;
    }

    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin");
        _;
    }

    function createElection(
        string calldata name,
        string calldata description,
        uint256 startTime,
        uint256 endTime
    ) external onlyAdmin returns (uint256 electionId) {
        electionId = ++electionCount;
        setElectionDetails(elections[electionId], name, description, startTime, endTime);
        emit ElectionCreated(electionId, msg.sender, name);
    }

    function updateElection(uint256 electionId, string calldata name, string calldata description,
        uint256 startTime, uint256 endTime) external onlyAdmin
    {
        Election storage election = getExistingElection(electionId);
        requireUpcoming(election);
        setElectionDetails(election, name, description, startTime, endTime);
        emit ElectionUpdated(electionId, msg.sender, name);
    }

    function cancelElection(uint256 electionId) external onlyAdmin {
        Election storage election = getExistingElection(electionId);
        requireUpcoming(election);
        election.cancelled = true;
        emit ElectionCancelled(electionId, msg.sender);
    }

    function setElectionDetails(Election storage election, string calldata name, string calldata description,
        uint256 startTime, uint256 endTime) private
    {
        require(bytes(name).length != 0, "Name required");
        require(startTime > block.timestamp, "Start must be in future");
        require(endTime > startTime, "End must be after start");
        election.name = name;
        election.description = description;
        election.startTime = startTime;
        election.endTime = endTime;
    }

    function getElectionCount() external view returns (uint256) {
        return electionCount;
    }

    function getElection(uint256 electionId) external view returns (ElectionInfo memory) {
        Election storage election = getExistingElection(electionId);
        return ElectionInfo(
            electionId,
            election.name,
            election.description,
            election.startTime,
            election.endTime,
            statusOf(election),
            election.candidates.length - election.removedCount,
            election.voterAddresses.length,
            election.totalVotes
        );
    }

    function getElectionStatus(uint256 electionId) external view returns (ElectionStatus) {
        return statusOf(getExistingElection(electionId));
    }

    function addCandidate(uint256 electionId, string calldata name, string calldata description)
        external onlyAdmin returns (uint256 candidateId)
    {
        Election storage election = getExistingElection(electionId);
        requireUpcoming(election);
        require(bytes(name).length != 0, "Name required");

        candidateId = election.candidates.length + 1;
        election.candidates.push(Candidate(candidateId, name, description));
        emit CandidateAdded(electionId, msg.sender, candidateId, name);
    }

    function updateCandidate(uint256 electionId, uint256 candidateId, string calldata name, string calldata description)
        external onlyAdmin
    {
        Election storage election = getExistingElection(electionId);
        requireUpcoming(election);
        requireActiveCandidate(election, candidateId);
        require(bytes(name).length != 0, "Name required");
        Candidate storage candidate = election.candidates[candidateId - 1];
        candidate.name = name;
        candidate.description = description;
        emit CandidateUpdated(electionId, msg.sender, candidateId, name);
    }

    function removeCandidate(uint256 electionId, uint256 candidateId) external onlyAdmin {
        Election storage election = getExistingElection(electionId);
        requireUpcoming(election);
        requireActiveCandidate(election, candidateId);
        election.removed[candidateId] = true;
        election.removedCount++;
        emit CandidateRemoved(electionId, msg.sender, candidateId);
    }

    function isCandidateRemoved(uint256 electionId, uint256 candidateId) external view returns (bool) {
        Election storage election = getExistingElection(electionId);
        requireCandidate(election, candidateId);
        return election.removed[candidateId];
    }

    function getActiveCandidates(uint256 electionId) external view returns (Candidate[] memory result) {
        Election storage election = getExistingElection(electionId);
        result = new Candidate[](election.candidates.length - election.removedCount);
        uint256 index;
        for (uint256 i = 0; i < election.candidates.length; i++) {
            if (!election.removed[i + 1]) result[index++] = election.candidates[i];
        }
    }

    function getCandidate(uint256 electionId, uint256 candidateId) external view returns (Candidate memory) {
        Election storage election = getExistingElection(electionId);
        requireCandidate(election, candidateId);
        return election.candidates[candidateId - 1];
    }

    function getCandidates(uint256 electionId) external view returns (Candidate[] memory) {
        return getExistingElection(electionId).candidates;
    }

    function authorizeVoter(uint256 electionId, address voter) external onlyAdmin {
        Election storage election = getExistingElection(electionId);
        requireUpcoming(election);
        require(voter != address(0), "Invalid voter address");
        require(election.voters[voter].index == 0, "Voter already authorized");

        election.voterAddresses.push(voter);
        if (!election.known[voter]) {
            election.known[voter] = true;
            election.knownVoters.push(voter);
        }
        election.voters[voter].index = election.voterAddresses.length;
        emit VoterAuthorized(electionId, msg.sender, voter);
    }

    function revokeVoter(uint256 electionId, address voter) external onlyAdmin {
        Election storage election = getExistingElection(electionId);
        requireUpcoming(election);
        uint256 index = election.voters[voter].index;
        require(index != 0, "Voter not authorized");

        // Chuyển địa chỉ cuối vào vị trí vừa bỏ để thu hồi quyền trong thời gian cố định.
        address lastVoter = election.voterAddresses[election.voterAddresses.length - 1];
        election.voterAddresses[index - 1] = lastVoter;
        election.voters[lastVoter].index = index;
        election.voterAddresses.pop();
        delete election.voters[voter];
        emit VoterRevoked(electionId, msg.sender, voter);
    }

    function getAuthorizedVoters(uint256 electionId) external view returns (address[] memory) {
        return getExistingElection(electionId).voterAddresses;
    }

    function getKnownVoters(uint256 electionId) external view returns (address[] memory) {
        return getExistingElection(electionId).knownVoters;
    }

    function isAuthorized(uint256 electionId, address voter) external view returns (bool) {
        return getExistingElection(electionId).voters[voter].index != 0;
    }

    function hasVoted(uint256 electionId, address voter) external view returns (bool) {
        return getExistingElection(electionId).voters[voter].voted;
    }

    function vote(uint256 electionId, uint256 candidateId) external {
        Election storage election = getExistingElection(electionId);
        require(statusOf(election) == ElectionStatus.Active, "Election is not active");
        Voter storage voter = election.voters[msg.sender];
        require(voter.index != 0, "Voter not authorized");
        require(!voter.voted, "Voter already voted");
        requireActiveCandidate(election, candidateId);

        // Cờ đã bỏ phiếu và hai bộ đếm được cập nhật trong cùng một giao dịch.
        voter.voted = true;
        election.voteCounts[candidateId]++;
        election.totalVotes++;
        emit VoteCast(electionId, msg.sender, candidateId);
    }

    function getResults(uint256 electionId) external view returns (uint256[] memory counts) {
        Election storage election = getExistingElection(electionId);
        require(statusOf(election) == ElectionStatus.Ended, "Results not available");
        counts = new uint256[](election.candidates.length - election.removedCount);
        uint256 index;
        for (uint256 i = 0; i < election.candidates.length; i++) {
            if (!election.removed[i + 1]) counts[index++] = election.voteCounts[i + 1];
        }
    }

    function getWinners(uint256 electionId) external view returns (uint256[] memory winnerIds) {
        Election storage election = getExistingElection(electionId);
        require(statusOf(election) == ElectionStatus.Ended, "Results not available");
        if (election.totalVotes == 0) return new uint256[](0);

        uint256 highestVotes;
        uint256 ties;
        uint256 count = election.candidates.length;
        for (uint256 id = 1; id <= count; id++) {
            if (election.removed[id]) continue;
            uint256 votes = election.voteCounts[id];
            if (votes > highestVotes) {
                highestVotes = votes;
                ties = 1;
            } else if (votes == highestVotes) {
                ties++;
            }
        }

        winnerIds = new uint256[](ties);
        uint256 index;
        for (uint256 id = 1; id <= count; id++) {
            if (!election.removed[id] && election.voteCounts[id] == highestVotes) winnerIds[index++] = id;
        }
    }

    function getTotalVotes(uint256 electionId) external view returns (uint256) {
        return getExistingElection(electionId).totalVotes;
    }

    function getVoterCount(uint256 electionId) external view returns (uint256) {
        return getExistingElection(electionId).voterAddresses.length;
    }

    function getExistingElection(uint256 electionId) private view returns (Election storage) {
        require(electionId > 0 && electionId <= electionCount, "Election does not exist");
        return elections[electionId];
    }

    function requireCandidate(Election storage election, uint256 candidateId) private view {
        require(candidateId > 0 && candidateId <= election.candidates.length, "Candidate does not exist");
    }

    function requireUpcoming(Election storage election) private view {
        require(!election.cancelled, "Election cancelled");
        require(statusOf(election) == ElectionStatus.Upcoming, "Election already started");
    }

    function requireActiveCandidate(Election storage election, uint256 candidateId) private view {
        requireCandidate(election, candidateId);
        require(!election.removed[candidateId], "Candidate removed");
    }

    function statusOf(Election storage election) private view returns (ElectionStatus) {
        if (election.cancelled) return ElectionStatus.Cancelled;
        // Khoảng bỏ phiếu bao gồm mốc bắt đầu và loại trừ mốc kết thúc.
        if (block.timestamp < election.startTime) return ElectionStatus.Upcoming;
        if (block.timestamp < election.endTime) return ElectionStatus.Active;
        return ElectionStatus.Ended;
    }
}
