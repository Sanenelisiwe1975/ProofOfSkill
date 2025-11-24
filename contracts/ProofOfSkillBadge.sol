// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/**
 * @title ProofOfSkillBadge
 * @dev Soulbound NFT badges for verifiable skill credentials (EVM)
 */
contract ProofOfSkillBadge is ERC721, AccessControl {
    using ECDSA for bytes32;

    // Roles
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");
    bytes32 public constant ATTESTER_ROLE = keccak256("ATTESTER_ROLE");

    // Token ID counter (replaces Counters)
    uint256 private _tokenIds;

    // Badge metadata structure
    struct BadgeMetadata {
        string title;
        string metadataURI;
        address issuer;
        uint256 issuedAt;
        string assessmentId;
        bool revoked;
    }

    // Token ID => metadata
    mapping(uint256 => BadgeMetadata) public badges;

    // Student => assessment ID => token ID
    mapping(address => mapping(string => uint256)) public studentBadges;

    // Soulbound flag
    mapping(uint256 => bool) private _locked;

    // Events
    event BadgeMinted(
        uint256 indexed tokenId,
        address indexed recipient,
        string title,
        string assessmentId,
        address issuer
    );

    event BadgeMintedWithAttestation(
        uint256 indexed tokenId,
        address indexed recipient,
        bytes32 attestationHash
    );

    event BadgeRevoked(uint256 indexed tokenId, address indexed revoker);

    constructor() ERC721("ProofOfSkillBadge", "POSB") {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ISSUER_ROLE, msg.sender);
        _grantRole(ATTESTER_ROLE, msg.sender);
    }

    /**
     * @dev Mint a standard badge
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
        require(studentBadges[recipient][assessmentId] == 0, "Badge exists");

        _tokenIds++;
        uint256 newTokenId = _tokenIds;

        badges[newTokenId] = BadgeMetadata({
            title: title,
            metadataURI: metadataURI,
            issuer: msg.sender,
            issuedAt: block.timestamp,
            assessmentId: assessmentId,
            revoked: false
        });

        studentBadges[recipient][assessmentId] = newTokenId;

        _safeMint(recipient, newTokenId);
        _locked[newTokenId] = true;

        emit BadgeMinted(newTokenId, recipient, title, assessmentId, msg.sender);

        return newTokenId;
    }

    /**
     * @dev Mint badge using a signed attestation
     */
    function mintBadgeWithAttestation(
        address recipient,
        string memory title,
        string memory metadataURI,
        string memory assessmentId,
        bytes32 attestationHash,
        bytes memory signature
    ) external returns (uint256) {
        // Verify attestation
        bytes32 messageHash = keccak256(
            abi.encodePacked(recipient, assessmentId, attestationHash, block.chainid)
        );

        address signer = messageHash.toEthSignedMessageHash().recover(signature);
        require(hasRole(ATTESTER_ROLE, signer), "Invalid attester");

        require(studentBadges[recipient][assessmentId] == 0, "Badge exists");

        _tokenIds++;
        uint256 newTokenId = _tokenIds;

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
     * @dev Revoke a badge
     */
    function revokeBadge(uint256 tokenId) external {
        require(_exists(tokenId), "Token missing");

        BadgeMetadata storage badge = badges[tokenId];
        require(
            hasRole(ISSUER_ROLE, msg.sender) || badge.issuer == msg.sender,
            "Not authorized"
        );
        require(!badge.revoked, "Already revoked");

        badge.revoked = true;
        emit BadgeRevoked(tokenId, msg.sender);
    }

    /**
     * @dev Return all badge IDs owned by a student
     */
    function getBadgesForStudent(address student)
        external
        view
        returns (uint256[] memory)
    {
        uint256 balance = balanceOf(student);
        uint256[] memory tokenIds = new uint256[](balance);

        uint256 index = 0;
        for (uint256 i = 1; i <= _tokenIds; i++) {
            if (_exists(i) && ownerOf(i) == student) {
                tokenIds[index] = i;
                index++;
            }
        }

        return tokenIds;
    }

    /**
     * @dev Soulbound transfer lock
     */
    function _beforeTokenTransfer(
        address from,
        address to,
        uint256 tokenId,
        uint256 batchSize
    ) internal virtual override {
        super._beforeTokenTransfer(from, to, tokenId, batchSize);
        require(from == address(0) || !_locked[tokenId], "Soulbound: No transfer");
    }

    function approve(address, uint256) public pure override {
        revert("Soulbound: Approval disabled");
    }

    function setApprovalForAll(address, bool) public pure override {
        revert("Soulbound: Approval disabled");
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, AccessControl)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
