const hre = require("hardhat");

async function main() {
  console.log("Deploying Proof-of-Skill Badge System...\n");

  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Account balance:", ethers.formatEther(balance), "ETH\n");

  // Deploy ProofOfSkillBadge
  console.log("Deploying ProofOfSkillBadge...");
  const ProofOfSkillBadge = await ethers.getContractFactory("ProofOfSkillBadge");
  const badge = await ProofOfSkillBadge.deploy();
  await badge.waitForDeployment();
  const badgeAddress = await badge.getAddress();

  console.log("✅ ProofOfSkillBadge deployed to:", badgeAddress);

  // Deploy CrossChainBadgeRelay
  console.log("\nDeploying CrossChainBadgeRelay...");
  const CrossChainBadgeRelay = await ethers.getContractFactory("CrossChainBadgeRelay");
  const relay = await CrossChainBadgeRelay.deploy(badgeAddress);
  await relay.waitForDeployment();
  const relayAddress = await relay.getAddress();

  console.log("✅ CrossChainBadgeRelay deployed to:", relayAddress);

  // Grant issuer role to relay contract
  console.log("\nGranting ISSUER_ROLE to relay contract...");
  const ISSUER_ROLE = await badge.ISSUER_ROLE();
  const tx = await badge.grantRole(ISSUER_ROLE, relayAddress);
  await tx.wait();
  console.log("✅ ISSUER_ROLE granted to relay contract");

  // Summary
  console.log("\n" + "=".repeat(60));
  console.log("DEPLOYMENT SUMMARY");
  console.log("=".repeat(60));
  console.log("Network:", hre.network.name);
  console.log("ProofOfSkillBadge:", badgeAddress);
  console.log("CrossChainBadgeRelay:", relayAddress);
  console.log("Deployer:", deployer.address);
  console.log("=".repeat(60));

  // Save deployment info
  const fs = require("fs");
  const deploymentInfo = {
    network: hre.network.name,
    chainId: (await ethers.provider.getNetwork()).chainId.toString(),
    contracts: {
      ProofOfSkillBadge: badgeAddress,
      CrossChainBadgeRelay: relayAddress,
    },
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
  };

  const deploymentPath = `deployments/${hre.network.name}.json`;
  fs.mkdirSync("deployments", { recursive: true });
  fs.writeFileSync(deploymentPath, JSON.stringify(deploymentInfo, null, 2));
  console.log(`\n📝 Deployment info saved to: ${deploymentPath}\n`);

  // Verification instructions
  if (hre.network.name !== "hardhat" && hre.network.name !== "localhost") {
    console.log("To verify contracts on Etherscan, run:");
    console.log(
      `npx hardhat verify --network ${hre.network.name} ${badgeAddress}`
    );
    console.log(
      `npx hardhat verify --network ${hre.network.name} ${relayAddress} ${badgeAddress}`
    );
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });