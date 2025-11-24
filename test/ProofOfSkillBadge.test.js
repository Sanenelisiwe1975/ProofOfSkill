const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

describe("ProofOfSkillBadge", function () {
  async function deployBadgeFixture() {
    const [owner, issuer, attester, student1, student2, unauthorized] =
      await ethers.getSigners();

    const ProofOfSkillBadge = await ethers.getContractFactory("ProofOfSkillBadge");
    const badge = await ProofOfSkillBadge.deploy();
    await badge.waitForDeployment();

    // Grant roles
    const ISSUER_ROLE = await badge.ISSUER_ROLE();
    const ATTESTER_ROLE = await badge.ATTESTER_ROLE();

    await badge.grantRole(ISSUER_ROLE, issuer.address);
    await badge.grantRole(ATTESTER_ROLE, attester.address);

    return { badge, owner, issuer, attester, student1, student2, unauthorized };
  }

  describe("Deployment", function () {
    it("Should deploy with correct name and symbol", async function () {
      const { badge } = await loadFixture(deployBadgeFixture);
      expect(await badge.name()).to.equal("ProofOfSkillBadge");
      expect(await badge.symbol()).to.equal("POSB");
    });

    it("Should grant admin role to deployer", async function () {
      const { badge, owner } = await loadFixture(deployBadgeFixture);
      const DEFAULT_ADMIN_ROLE = await badge.DEFAULT_ADMIN_ROLE();
      expect(await badge.hasRole(DEFAULT_ADMIN_ROLE, owner.address)).to.be.true;
    });

    it("Should grant issuer and attester roles", async function () {
      const { badge, issuer, attester } = await loadFixture(deployBadgeFixture);
      const ISSUER_ROLE = await badge.ISSUER_ROLE();
      const ATTESTER_ROLE = await badge.ATTESTER_ROLE();

      expect(await badge.hasRole(ISSUER_ROLE, issuer.address)).to.be.true;
      expect(await badge.hasRole(ATTESTER_ROLE, attester.address)).to.be.true;
    });
  });

  describe("Badge Minting", function () {
    it("Should mint a badge successfully", async function () {
      const { badge, issuer, student1 } = await loadFixture(deployBadgeFixture);

      const title = "Rust: Intermediate";
      const metadataURI = "ipfs://QmTest123";
      const assessmentId = "WTC-RUST-001";

      await expect(
        badge.connect(issuer).mintBadge(student1.address, title, metadataURI, assessmentId)
      )
        .to.emit(badge, "BadgeMinted")
        .withArgs(1, student1.address, title, assessmentId, issuer.address);

      expect(await badge.ownerOf(1)).to.equal(student1.address);
      expect(await badge.balanceOf(student1.address)).to.equal(1);
    });

    it("Should prevent non-issuers from minting", async function () {
      const { badge, unauthorized, student1 } = await loadFixture(deployBadgeFixture);

      await expect(
        badge
          .connect(unauthorized)
          .mintBadge(student1.address, "Test", "ipfs://test", "TEST-001")
      ).to.be.reverted;
    });

    it("Should prevent duplicate badges for same assessment", async function () {
      const { badge, issuer, student1 } = await loadFixture(deployBadgeFixture);

      const title = "Rust: Intermediate";
      const metadataURI = "ipfs://QmTest123";
      const assessmentId = "WTC-RUST-001";

      await badge.connect(issuer).mintBadge(student1.address, title, metadataURI, assessmentId);

      await expect(
        badge.connect(issuer).mintBadge(student1.address, title, metadataURI, assessmentId)
      ).to.be.revertedWith("Badge already exists for this assessment");
    });

    it("Should store badge metadata correctly", async function () {
      const { badge, issuer, student1 } = await loadFixture(deployBadgeFixture);

      const title = "Rust: Intermediate";
      const metadataURI = "ipfs://QmTest123";
      const assessmentId = "WTC-RUST-001";

      await badge.connect(issuer).mintBadge(student1.address, title, metadataURI, assessmentId);

      const metadata = await badge.getBadgeMetadata(1);
      expect(metadata.title).to.equal(title);
      expect(metadata.metadataURI).to.equal(metadataURI);
      expect(metadata.issuer).to.equal(issuer.address);
      expect(metadata.assessmentId).to.equal(assessmentId);
      expect(metadata.revoked).to.be.false;
    });

    it("Should return correct tokenURI", async function () {
      const { badge, issuer, student1 } = await loadFixture(deployBadgeFixture);

      const metadataURI = "ipfs://QmTest123";
      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Test", metadataURI, "TEST-001");

      expect(await badge.tokenURI(1)).to.equal(metadataURI);
    });
  });

  describe("Soulbound Functionality", function () {
    it("Should prevent transfers", async function () {
      const { badge, issuer, student1, student2 } = await loadFixture(deployBadgeFixture);

      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Test", "ipfs://test", "TEST-001");

      await expect(
        badge.connect(student1).transferFrom(student1.address, student2.address, 1)
      ).to.be.revertedWith("Soulbound: Transfer not allowed");
    });

    it("Should prevent approvals", async function () {
      const { badge, issuer, student1, student2 } = await loadFixture(deployBadgeFixture);

      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Test", "ipfs://test", "TEST-001");

      await expect(badge.connect(student1).approve(student2.address, 1)).to.be.revertedWith(
        "Soulbound: Approval not allowed"
      );
    });

    it("Should prevent setApprovalForAll", async function () {
      const { badge, issuer, student1, student2 } = await loadFixture(deployBadgeFixture);

      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Test", "ipfs://test", "TEST-001");

      await expect(
        badge.connect(student1).setApprovalForAll(student2.address, true)
      ).to.be.revertedWith("Soulbound: Approval not allowed");
    });
  });

  describe("Badge Revocation", function () {
    it("Should allow issuer to revoke badge", async function () {
      const { badge, issuer, student1 } = await loadFixture(deployBadgeFixture);

      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Test", "ipfs://test", "TEST-001");

      await expect(badge.connect(issuer).revokeBadge(1))
        .to.emit(badge, "BadgeRevoked")
        .withArgs(1, issuer.address);

      const metadata = await badge.getBadgeMetadata(1);
      expect(metadata.revoked).to.be.true;
      expect(await badge.isValidBadge(1)).to.be.false;
    });

    it("Should prevent unauthorized revocation", async function () {
      const { badge, issuer, student1, unauthorized } = await loadFixture(deployBadgeFixture);

      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Test", "ipfs://test", "TEST-001");

      await expect(badge.connect(unauthorized).revokeBadge(1)).to.be.revertedWith(
        "Not authorized to revoke"
      );
    });

    it("Should prevent double revocation", async function () {
      const { badge, issuer, student1 } = await loadFixture(deployBadgeFixture);

      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Test", "ipfs://test", "TEST-001");

      await badge.connect(issuer).revokeBadge(1);

      await expect(badge.connect(issuer).revokeBadge(1)).to.be.revertedWith("Already revoked");
    });
  });

  describe("ZK Attestation Minting", function () {
    it("Should mint badge with valid attestation", async function () {
      const { badge, attester, student1 } = await loadFixture(deployBadgeFixture);

      const title = "ZK Assessment Pass";
      const metadataURI = "ipfs://QmZKTest";
      const assessmentId = "ZK-001";
      const attestationHash = ethers.keccak256(ethers.toUtf8Bytes("proof-data"));

      const chainId = (await ethers.provider.getNetwork()).chainId;

      // Create message hash
      const messageHash = ethers.solidityPackedKeccak256(
        ["address", "string", "bytes32", "uint256"],
        [student1.address, assessmentId, attestationHash, chainId]
      );

      // Sign with attester
      const signature = await attester.signMessage(ethers.getBytes(messageHash));

      await expect(
        badge.mintBadgeWithAttestation(
          student1.address,
          title,
          metadataURI,
          assessmentId,
          attestationHash,
          signature
        )
      )
        .to.emit(badge, "BadgeMintedWithAttestation")
        .withArgs(1, student1.address, attestationHash);

      expect(await badge.ownerOf(1)).to.equal(student1.address);
    });

    it("Should reject invalid attestation signature", async function () {
      const { badge, unauthorized, student1 } = await loadFixture(deployBadgeFixture);

      const attestationHash = ethers.keccak256(ethers.toUtf8Bytes("proof-data"));
      const chainId = (await ethers.provider.getNetwork()).chainId;

      const messageHash = ethers.solidityPackedKeccak256(
        ["address", "string", "bytes32", "uint256"],
        [student1.address, "ZK-001", attestationHash, chainId]
      );

      // Sign with unauthorized account
      const signature = await unauthorized.signMessage(ethers.getBytes(messageHash));

      await expect(
        badge.mintBadgeWithAttestation(
          student1.address,
          "Test",
          "ipfs://test",
          "ZK-001",
          attestationHash,
          signature
        )
      ).to.be.revertedWith("Invalid attester signature");
    });
  });

  describe("Query Functions", function () {
    it("Should return all badges for a student", async function () {
      const { badge, issuer, student1 } = await loadFixture(deployBadgeFixture);

      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Badge 1", "ipfs://1", "TEST-001");
      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Badge 2", "ipfs://2", "TEST-002");
      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Badge 3", "ipfs://3", "TEST-003");

      const badges = await badge.getBadgesForStudent(student1.address);
      expect(badges.length).to.equal(3);
      expect(badges[0]).to.equal(1);
      expect(badges[1]).to.equal(2);
      expect(badges[2]).to.equal(3);
    });

    it("Should check badge validity correctly", async function () {
      const { badge, issuer, student1 } = await loadFixture(deployBadgeFixture);

      await badge
        .connect(issuer)
        .mintBadge(student1.address, "Test", "ipfs://test", "TEST-001");

      expect(await badge.isValidBadge(1)).to.be.true;

      await badge.connect(issuer).revokeBadge(1);

      expect(await badge.isValidBadge(1)).to.be.false;
    });
  });

  describe("Edge Cases", function () {
    it("Should revert on invalid recipient address", async function () {
      const { badge, issuer } = await loadFixture(deployBadgeFixture);

      await expect(
        badge
          .connect(issuer)
          .mintBadge(ethers.ZeroAddress, "Test", "ipfs://test", "TEST-001")
      ).to.be.revertedWith("Invalid recipient");
    });

    it("Should revert on empty title", async function () {
      const { badge, issuer, student1 } = await loadFixture(deployBadgeFixture);

      await expect(
        badge.connect(issuer).mintBadge(student1.address, "", "ipfs://test", "TEST-001")
      ).to.be.revertedWith("Title required");
    });

    it("Should revert on empty assessment ID", async function () {
      const { badge, issuer, student1 } = await loadFixture(deployBadgeFixture);

      await expect(
        badge.connect(issuer).mintBadge(student1.address, "Test", "ipfs://test", "")
      ).to.be.revertedWith("Assessment ID required");
    });
  });
});