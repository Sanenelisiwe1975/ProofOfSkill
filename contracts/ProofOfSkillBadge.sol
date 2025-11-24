// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Counters.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/**
 * @title ProofOfSkillBadge
 * @dev Soulbound NFT badges for verifiable skill credentials
 * @notice Badges are non-transferable after minting (soulbound)
 */
contract ProofOfSkillBadge is ERC721, AccessControl {
    using Counters for Counters.Counter;
    using ECDSA for bytes32;

    // Role definitions
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");
    bytes32 public constant ATTESTER_ROLE = keccak256("ATTESTER_ROLE");

    // Token ID counter
    Counters.Counter private _tokenIds;

    // Badge metadata structure
    struct BadgeMetadata {
        string title;           // e.g., "Rust: Intermediate"
        string metadataURI;     // IPFS CID or URL
        address issuer;         // Who issued the badge
        uint256 issuedAt;       // Timestamp
        string assessmentId;    // Reference to assessment
        bool revoked;           // Revocation status
    }

    // Token ID => Badge metadata
    mapping(uint256 => BadgeMetadata) public badges;

    // Student address => assessment ID => token ID (prevent duplicate badges)
    mapping(address => mapping(string => uint256)) public studentBadges;

    // Track if soulbound (true after first transfer to recipient)
    mapping(uint256 => bool) private _locked;

    // Events
    event BadgeMinted(
        uint256 indexed tokenId,
        address indexed recipient,
        string title,
        string assessmentId,
        address issuer
    );

    event BadgeRevoked(uint256 indexed tokenId, address indexed revoker);

    event BadgeMintedWithAttestation(
        uint256 indexed tokenId,
        address indexed recipient,
        bytes32 attestationHash
    );

    constructor() ERC721("ProofOfSkillBadge", "POSB") {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ISSUER_ROLE, msg.sender);
        _grantRole(ATTESTER_ROLE, msg.sender);
    }

    /**
     * @dev Mint a badge for a student (standard flow)
     * @param recipient Student wallet address
     * @param title Badge title
     * @param metadataURI IPFS CID or metadata URL
     * @param assessmentId Unique assessment identifier
     */
    function mintBadge(
        address recipient,
        string memory title,
        string memory metadataURI,
        string memory assessmentId
    ) external onlyRole(ISSUER_ROLE) returns (uint256) {
        require(recipient != address(0), "Invalid recipient");
        require(bytes(title).length > 0, "Title required");
        require(bytes(assessmentId).length > 0, "Assessment ID required");
        require(
            studentBadges[recipient][assessmentId] == 0,
            "Badge already exists for this assessment"
        );

        _tokenIds.increment();
        uint256 newTokenId = _tokenIds.current();

        // Store metadata
        badges[newTokenId] = BadgeMetadata({
            title: title,
            metadataURI: metadataURI,
            issuer: msg.sender,
            issuedAt: block.timestamp,
            assessmentId: assessmentId,
            revoked: false
        });

        // Track student badge
        studentBadges[recipient][assessmentId] = newTokenId;

        // Mint token
        _safeMint(recipient, newTokenId);

        // Lock immediately (soulbound)
        _locked[newTokenId] = true;

        emit BadgeMinted(newTokenId, recipient, title, assessmentId, msg.sender);

        return newTokenId;
    }

    /**
     * @dev Mint badge with ZK attestation (privacy-preserving)
     * @param recipient Student address
     * @param title Badge title
     * @param metadataURI Metadata URI
     * @param assessmentId Assessment ID
     * @param attestationHash Hash of the attestation data
     * @param signature Attester's signature
     */
    function mintBadgeWithAttestation(
        address recipient,
        string memory title,
        string memory metadataURI,
        string memory assessmentId,
        bytes32 attestationHash,
        bytes memory signature
    ) external returns (uint256) {
        // Verify attestation signature
        bytes32 messageHash = keccak256(
            abi.encodePacked(recipient, assessmentId, attestationHash, block.chainid)
        );
        bytes32 ethSignedMessageHash = messageHash.toEthSignedMessageHash();
        address signer = ethSignedMessageHash.recover(signature);

        require(hasRole(ATTESTER_ROLE, signer), "Invalid attester signature");
        require(
            studentBadges[recipient][assessmentId] == 0,
            "Badge already exists"
        );

        _tokenIds.increment();
        uint256 newTokenId = _tokenIds.current();

        badges[newTokenId] = BadgeMetadata({
            title: title,
            metadataURI: metadataURI,
            issuer: signer,
            issuedAt: block.timestamp,
            assessmentId: assessmentId,
            revoked: false
        });

        studentBadges[recipient][assessmentId] = newTokenId;

        _safeMint(recipient, newTokenId);
        _locked[newTokenId] = true;

        emit BadgeMintedWithAttestation(newTokenId, recipient, attestationHash);

        return newTokenId;
    }

    /**
     * @dev Revoke a badge (mark as revoked, don't burn)
     * @param tokenId Token ID to revoke
     */
    function revokeBadge(uint256 tokenId) external {
        require(_exists(tokenId), "Token does not exist");
        BadgeMetadata storage badge = badges[tokenId];
        require(
            hasRole(ISSUER_ROLE, msg.sender) || badge.issuer == msg.sender,
            "Not authorized to revoke"
        );
        require(!badge.revoked, "Already revoked");

        badge.revoked = true;

        emit BadgeRevoked(tokenId, msg.sender);
    }

    /**
     * @dev Get all badges for a student
     * @param student Student address
     */
    function getBadgesForStudent(address student)
        external
        view
        returns (uint256[] memory)
    {
        uint256 balance = balanceOf(student);
        uint256[] memory tokenIds = new uint256[](balance);

        uint256 index = 0;
        for (uint256 i = 1; i <= _tokenIds.current(); i++) {
            if (_exists(i) && ownerOf(i) == student) {
                tokenIds[index] = i;
                index++;
            }
        }

        return tokenIds;
    }

    /**
     * @dev Get badge metadata
     */
    function getBadgeMetadata(uint256 tokenId)
        external
        view
        returns (BadgeMetadata memory)
    {
        require(_exists(tokenId), "Token does not exist");
        return badges[tokenId];
    }

    /**
     * @dev Check if badge is valid (not revoked)
     */
    function isValidBadge(uint256 tokenId) external view returns (bool) {
        return _exists(tokenId) && !badges[tokenId].revoked;
    }

    /**
     * @dev Override tokenURI to return badge metadata
     */
    function tokenURI(uint256 tokenId)
        public
        view
        override
        returns (string memory)
    {
        require(_exists(tokenId), "Token does not exist");
        return badges[tokenId].metadataURI;
    }

    /**
     * @dev SOULBOUND: Block all transfers except minting
     */
    function _beforeTokenTransfer(
        address from,
        address to,
        uint256 tokenId,
        uint256 batchSize
    ) internal virtual override {
        super._beforeTokenTransfer(from, to, tokenId, batchSize);

        // Allow minting (from == address(0))
        // Block all other transfers
        require(
            from == address(0) || !_locked[tokenId],
            "Soulbound: Transfer not allowed"
        );
    }

    /**
     * @dev Disable approvals (soulbound tokens cannot be approved)
     */
    function approve(address, uint256) public virtual override {
        revert("Soulbound: Approval not allowed");
    }

    /**
     * @dev Disable setApprovalForAll
     */
    function setApprovalForAll(address, bool) public virtual override {
        revert("Soulbound: Approval not allowed");
    }

    /**
     * @dev Support interface detection
     */
    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, AccessControl)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}