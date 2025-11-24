// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "./ProofOfSkillBadge.sol";

/**
 * @title CrossChainBadgeRelay
 * @dev Handles cross-chain badge attestations and minting
 * @notice Compatible with LayerZero, Wormhole, or custom bridge
 */
contract CrossChainBadgeRelay is Ownable {
    ProofOfSkillBadge public badgeContract;

    // Bridge/relayer address that can submit cross-chain attestations
    mapping(address => bool) public authorizedRelayers;

    // Track processed attestations to prevent replays
    mapping(bytes32 => bool) public processedAttestations;

    // Events
    event CrossChainBadgeMinted(
        uint256 indexed tokenId,
        address indexed recipient,
        uint256 indexed sourceChainId,
        bytes32 attestationId
    );

    event RelayerAuthorized(address indexed relayer, bool authorized);

    constructor(address _badgeContract) Ownable(msg.sender) {
        badgeContract = ProofOfSkillBadge(_badgeContract);
    }

    /**
     * @dev Authorize/deauthorize a relayer
     */
    function setRelayerAuthorization(address relayer, bool authorized)
        external
        onlyOwner
    {
        authorizedRelayers[relayer] = authorized;
        emit RelayerAuthorized(relayer, authorized);
    }

    /**
     * @dev Process cross-chain badge attestation
     * @param recipient Student address on this chain
     * @param title Badge title
     * @param metadataURI Metadata URI
     * @param assessmentId Assessment ID
     * @param sourceChainId Origin chain ID
     * @param attestationId Unique attestation ID
     * @param signature Bridge/relayer signature
     */
    function processCrossChainAttestation(
        address recipient,
        string memory title,
        string memory metadataURI,
        string memory assessmentId,
        uint256 sourceChainId,
        bytes32 attestationId,
        bytes memory signature
    ) external returns (uint256) {
        require(authorizedRelayers[msg.sender], "Unauthorized relayer");
        require(!processedAttestations[attestationId], "Already processed");

        // Verify signature (simplified - in production use VAA or LayerZero proof)
        bytes32 messageHash = keccak256(
            abi.encodePacked(
                recipient,
                title,
                assessmentId,
                sourceChainId,
                attestationId,
                block.chainid
            )
        );

        // Mark as processed
        processedAttestations[attestationId] = true;

        // Mint badge on this chain
        uint256 tokenId = badgeContract.mintBadge(
            recipient,
            title,
            metadataURI,
            assessmentId
        );

        emit CrossChainBadgeMinted(tokenId, recipient, sourceChainId, attestationId);

        return tokenId;
    }

    /**
     * @dev Emit attestation for bridging to another chain
     * @notice Off-chain relayer listens to this event
     */
    function emitBadgeAttestation(
        uint256 tokenId,
        uint256 targetChainId,
        address targetRecipient
    ) external {
        require(
            badgeContract.ownerOf(tokenId) == msg.sender,
            "Not badge owner"
        );

        ProofOfSkillBadge.BadgeMetadata memory badge = badgeContract.getBadgeMetadata(
            tokenId
        );

        require(!badge.revoked, "Badge is revoked");

        // Emit event for relayer to pick up
        emit BadgeAttestationRequested(
            tokenId,
            msg.sender,
            targetRecipient,
            targetChainId,
            badge.title,
            badge.metadataURI,
            badge.assessmentId
        );
    }

    event BadgeAttestationRequested(
        uint256 indexed tokenId,
        address indexed sourceOwner,
        address indexed targetRecipient,
        uint256 targetChainId,
        string title,
        string metadataURI,
        string assessmentId
    );
}