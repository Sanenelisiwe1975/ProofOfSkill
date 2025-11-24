const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");

describe("CrossChainBadgeRelay", function () {
  async function deployRelayFixture() {
    const [owner, issuer, relayer, student1, student2, unauthorized] =
      await ethers.getSigners();

    // Deploy badge contract
    const ProofOfSkillBadge = await ethers.getContractFactory("ProofOfSkillBadge");
    const badge = await ProofOfSkillBadge.deploy();
    await badge.waitForDeployment();

    const badgeAddress = await badge.getAddress();

    // Deploy relay contract
    const CrossChainBadgeRelay = await ethers.getContractFactory("CrossChainBadgeRelay");
    const relay = await CrossChainBadgeRelay.deploy(badgeAddress);
    await relay.waitForDeployment();

    // Grant issuer role to relay contract
    const ISSUER_ROLE = await badge.ISSUER_ROLE();
    await badge.grantRole(ISSUER_ROLE, await relay.getAddress());
    await badge.grantRole(ISSUER_ROLE, issuer.address);

    // Authorize relayer
    await relay.setRelayerAuthorization(relayer.address, true);

    return { badge, relay, owner, issuer, relayer, student1, student2, unauthorized };
  }

  describe("Deployment", function () {
    it("Should deploy with correct badge contract address", async function () {
      const { badge, relay } = await loadFixture(deployRelayFixture);
      expect(await relay.badgeContract()).to.equal(await badge.getAddress());
    });

    it("Should set owner correctly", async function () {
      const { relay, owner } = await loadFixture(deployRelayFixture);
      expect(await relay.owner()).to.equal(owner.address);
    });
  });

  describe("Relayer Authorization", function () {
    it("Should authorize relayer", async function () {
      const { relay, relayer } = await loadFixture(deployRelayFixture);
      expect(await relay.authorizedRelayers(relayer.address)).to.be.true;
    });

    it("Should allow owner to authorize new relayers", async function () {
      const { relay, owner, unauthorized } = await loadFixture(deployRelayFixture);

      await expect(relay.connect(owner).setRelayerAuthorization(unauthorized.address, true))
        .to.emit(relay, "RelayerAuthorized")
        .withArgs(unauthorized.address, true);

      expect(await relay.authorizedRelayers(unauthorized.address)).to.be.true;
    });

    it("Should allow owner to deauthorize relayers", async function () {
      const { relay, owner, relayer } = await loadFixture(deployRelayFixture);

      await expect(relay.connect(owner).setRelayerAuthorization(relayer.address, false))
        .to.emit(relay, "RelayerAuthorized")
        .withArgs(relayer.address, false);

      expect(await relay.authorizedRelayers(relayer.address)).to.be.false;
    });

    it("Should prevent non-owner from authorizing relayers", async function () {
      const { relay, unauthorized } = await loadFixture(deployRelayFixture);

      await expect(
        relay.connect(unauthorized).setRelayerAuthorization(unauthorized.address, true)
      ).to.be.reverted;
    });
  });

  describe("Cross-Chain Attestation Processing", function () {
    it("Should process valid cross-chain attestation", async function () {
      const { badge, relay, relayer, student1 } = await loadFixture(deployRelayFixture);

      const title = "Cross-Chain Badge";
      const metadataURI = "ipfs://QmCrossChain";
      const assessmentId = "CC-001";
      const sourceChainId = 137; // Polygon
      const attestationId = ethers.keccak256(ethers.toUtf8Bytes("unique-attestation-1"));
      const signature = "0x"; // Simplified for testing

      await expect(
        relay
          .connect(relayer)
          .processCrossChainAttestation(
            student1.address,
            title,
            metadataURI,
            assessmentId,
            sourceChainId,
            attestationId,
            signature
          )
      )
        .to.emit(relay, "CrossChainBadgeMinted")
        .withArgs(1, student1.address, sourceChainId, attestationId);

      // Verify badge was minted
      expect(await badge.ownerOf(1)).to.equal(student1.address);
      expect(await relay.processedAttestations(attestationId)).to.be.true;
    });

    it("Should prevent unauthorized relayer from processing", async function () {
      const { relay, unauthorized, student1 } = await loadFixture(deployRelayFixture);

      const attestationId = ethers.keccak256(ethers.toUtf8Bytes("unique-attestation-2"));

      await expect(
        relay
          .connect(unauthorized)
          .processCrossChainAttestation(
            student1.address,
            "Test",
            "ipfs://test",
            "TEST-001",
            137,
            attestationId,
            "0x"
          )
      ).to.be.revertedWith("Unauthorized relayer");
    });

    it("Should prevent replay attacks", async function () {
      const { relay, relayer, student1 } = await loadFixture(deployRelayFixture);

      const attestationId = ethers.keccak256(ethers.toUtf8Bytes("unique-attestation-3"));

      // First attestation succeeds
      await relay
        .connect(relayer)
        .processCrossChainAttestation(
          student1.address,
          "Test",
          "ipfs://test",
          "TEST-001",
          137,
          attestationId,
          "0x"
        );

      // Second attempt should fail
      await expect(
        relay
          .connect(relayer)
          .processCrossChainAttestation(
            student1.address,
            "Test",
            "ipfs://test",
            "TEST-002",
            137,
            attestationId,
            "0x"
          )
      ).to.be.revertedWith("Already processed");
    });
  });

  describe("Badge Attestation Emission", function () {
    it("Should emit attestation request for valid badge owner", async function () {
      const { badge, relay, issuer, student1 } = await loadFixture(deployRelayFixture);

      // Mint badge first
      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Test Badge", "ipfs://test", "TEST-001");

      const targetChainId = 42161; // Arbitrum
      const targetRecipient = student1.address;

      await expect(relay.connect(student1).emitBadgeAttestation(1, targetChainId, targetRecipient))
        .to.emit(relay, "BadgeAttestationRequested")
        .withArgs(1, student1.address, targetRecipient, targetChainId, "Test Badge", "ipfs://test", "TEST-001");
    });

    it("Should prevent non-owner from emitting attestation", async function () {
      const { badge, relay, issuer, student1, unauthorized } = await loadFixture(
        deployRelayFixture
      );

      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Test Badge", "ipfs://test", "TEST-001");

      await expect(
        relay.connect(unauthorized).emitBadgeAttestation(1, 42161, unauthorized.address)
      ).to.be.revertedWith("Not badge owner");
    });

    it("Should prevent attestation for revoked badge", async function () {
      const { badge, relay, issuer, student1 } = await loadFixture(deployRelayFixture);

      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Test Badge", "ipfs://test", "TEST-001");

      // Revoke badge
      await badge.connect(issuer).revokeBadge(1);

      await expect(
        relay.connect(student1).emitBadgeAttestation(1, 42161, student1.address)
      ).to.be.revertedWith("Badge is revoked");
    });
  });

  describe("Integration Tests", function () {
    it("Should handle multiple cross-chain attestations", async function () {
      const { badge, relay, relayer, student1, student2 } = await loadFixture(
        deployRelayFixture
      );

      const attestations = [
        {
          recipient: student1.address,
          title: "Badge 1",
          assessmentId: "TEST-001",
          attestationId: ethers.keccak256(ethers.toUtf8Bytes("att-1")),
        },
        {
          recipient: student2.address,
          title: "Badge 2",
          assessmentId: "TEST-002",
          attestationId: ethers.keccak256(ethers.toUtf8Bytes("att-2")),
        },
        {
          recipient: student1.address,
          title: "Badge 3",
          assessmentId: "TEST-003",
          attestationId: ethers.keccak256(ethers.toUtf8Bytes("att-3")),
        },
      ];

      for (let i = 0; i < attestations.length; i++) {
        const att = attestations[i];
        await relay
          .connect(relayer)
          .processCrossChainAttestation(
            att.recipient,
            att.title,
            "ipfs://test",
            att.assessmentId,
            137,
            att.attestationId,
            "0x"
          );
      }

      expect(await badge.balanceOf(student1.address)).to.equal(2);
      expect(await badge.balanceOf(student2.address)).to.equal(1);
    });
  });
});
