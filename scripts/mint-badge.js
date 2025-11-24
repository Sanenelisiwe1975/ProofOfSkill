const hre = require("hardhat");

async function main() {
  // Configuration
  const BADGE_CONTRACT = process.env.BADGE_CONTRACT || "YOUR_DEPLOYED_BADGE_ADDRESS";
  const RECIPIENT = process.env.RECIPIENT || "RECIPIENT_ADDRESS";

  console.log("Minting badge...\n");

  const [issuer] = await ethers.getSigners();
  console.log("Issuer:", issuer.address);
  console.log("Recipient:", RECIPIENT);

  // Get contract
  const badge = await ethers.getContractAt("ProofOfSkillBadge", BADGE_CONTRACT);

  // Badge details
  const title = "Solidity Development: Advanced";
  const metadataURI = "ipfs://QmExampleMetadata123";
  const assessmentId = "WTC-SOL-ADV-001";

  console.log("\nBadge Details:");
  console.log("Title:", title);
  console.log("Metadata URI:", metadataURI);
  console.log("Assessment ID:", assessmentId);

  // Mint badge
  console.log("\nMinting...");
  const tx = await badge.mintBadge(RECIPIENT, title, metadataURI, assessmentId);
  console.log("Transaction hash:", tx.hash);

  const receipt = await tx.wait();
  console.log("✅ Badge minted successfully!");

  // Get token ID from event
  const event = receipt.logs.find((log) => {
    try {
      return badge.interface.parseLog(log).name === "BadgeMinted";
    } catch (e) {
      return false;
    }
  });

  if (event) {
    const parsedEvent = badge.interface.parseLog(event);
    const tokenId = parsedEvent.args.tokenId;
    console.log("Token ID:", tokenId.toString());

    // Verify ownership
    const owner = await badge.ownerOf(tokenId);
    console.log("Owner:", owner);

    // Get metadata
    const metadata = await badge.getBadgeMetadata(tokenId);
    console.log("\nBadge Metadata:");
    console.log("  Title:", metadata.title);
    console.log("  Issuer:", metadata.issuer);
    console.log("  Assessment ID:", metadata.assessmentId);
    console.log("  Issued At:", new Date(Number(metadata.issuedAt) * 1000).toISOString());
    console.log("  Revoked:", metadata.revoked);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });