# ⚡ Quick Start Guide - Proof-of-Skill Badge System

Get your EVM soulbound NFT system running in **under 10 minutes**!

## 📋 Prerequisites

```bash
# Required
node --version    # v16+ required
npm --version     # v8+ required

# Recommended
git --version
```

## 🚀 Setup (5 minutes)

### 1. Install Dependencies

```bash
cd proof-of-skill-evm
npm install
```

### 2. Configure Environment

```bash
# Copy template
cp .env.example .env

# Edit .env (optional for local testing)
# For local development, defaults work fine!
```

### 3. Compile Contracts

```bash
npm run compile
```

Expected output:
```
Compiled 21 Solidity files successfully
```

## ✅ Verify Installation (2 minutes)

### Run Tests

```bash
npm test
```

Expected output:
```
  34 passing (2s)
```

If you see this, **you're ready to go!** 🎉

## 🎮 Try It Out (3 minutes)

### Option 1: Local Blockchain

**Terminal 1** - Start local node:
```bash
npm run node
```

**Terminal 2** - Deploy contracts:
```bash
npm run deploy:local
```

You'll see:
```
✅ ProofOfSkillBadge deployed to: 0x5FbDB2315678afecb367f032d93F642f64180aa3
✅ CrossChainBadgeRelay deployed to: 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
```

### Option 2: Sepolia Testnet

```bash
# 1. Add to .env
SEPOLIA_RPC_URL=https://rpc.sepolia.org
PRIVATE_KEY=your_private_key_here

# 2. Get Sepolia ETH from faucet
# https://sepoliafaucet.com/

# 3. Deploy
npm run deploy:sepolia
```

## 🎯 Mint Your First Badge

### Using Hardhat Console

```bash
npx hardhat console --network localhost
```

```javascript
// In console
const ProofOfSkillBadge = await ethers.getContractFactory("ProofOfSkillBadge");
const badge = await ProofOfSkillBadge.attach("DEPLOYED_ADDRESS");

// Mint a badge
const [issuer] = await ethers.getSigners();
const tx = await badge.mintBadge(
  "0xStudentAddress",
  "Solidity: Advanced",
  "ipfs://QmExample123",
  "WTC-SOL-001"
);

console.log("Badge minted! TX:", tx.hash);
```

### Using Script

```bash
# Set recipient in environment
export BADGE_CONTRACT=0x5FbDB2315678afecb367f032d93F642f64180aa3
export RECIPIENT=0xYourStudentAddress

# Mint
npx hardhat run scripts/mint-badge.js --network localhost
```

## 🔍 View Your Badge

### Get Badge Info

```javascript
// In Hardhat console
const metadata = await badge.getBadgeMetadata(1);
console.log("Title:", metadata.title);
console.log("Issued at:", new Date(metadata.issuedAt * 1000));
console.log("Revoked:", metadata.revoked);
```

### Check Student Badges

```javascript
const badges = await badge.getBadgesForStudent("0xStudentAddress");
console.log("Student has", badges.length, "badges");
```

### Verify It's Soulbound

```javascript
// Try to transfer (should fail!)
try {
  await badge.connect(student).transferFrom(student.address, other.address, 1);
} catch (e) {
  console.log("✅ Transfer blocked:", e.message);
  // Expected: "Soulbound: Transfer not allowed"
}
```

## 🎨 Common Use Cases

### 1. Grant Issuer Role

```javascript
const ISSUER_ROLE = await badge.ISSUER_ROLE();
await badge.grantRole(ISSUER_ROLE, "0xNewIssuerAddress");
```

### 2. Mint Multiple Badges

```javascript
const students = [
  { address: "0x...", assessment: "RUST-001" },
  { address: "0x...", assessment: "RUST-002" },
];

for (const student of students) {
  await badge.mintBadge(
    student.address,
    "Rust: Advanced",
    "ipfs://QmMeta",
    student.assessment
  );
}
```

### 3. Revoke Badge

```javascript
await badge.revokeBadge(tokenId);
console.log("Badge revoked but token preserved for history");
```

### 4. Check Validity

```javascript
const isValid = await badge.isValidBadge(tokenId);
console.log("Valid:", isValid); // false if revoked
```

## 🌐 Next Steps

### Deploy to Real Testnet

1. **Get Testnet ETH**
   - Sepolia: https://sepoliafaucat.com
   - Arbitrum Sepolia: https://faucet.quicknode.com/arbitrum/sepolia
   - Optimism Sepolia: https://app.optimism.io/faucet

2. **Configure Network**
   ```bash
   # .env
   SEPOLIA_RPC_URL=https://rpc.sepolia.org
   PRIVATE_KEY=0x...
   ```

3. **Deploy**
   ```bash
   npm run deploy:sepolia
   ```

4. **Verify on Etherscan**
   ```bash
   npx hardhat verify --network sepolia BADGE_ADDRESS
   ```

### Build Frontend

Check out our frontend integration guide:
- React + ethers.js setup
- Wallet connection (MetaMask, WalletConnect)
- Badge viewer UI
- Admin dashboard

### Add ZK Privacy

Implement zero-knowledge proof minting:
1. Write Circom circuit
2. Set up attester service
3. Integrate `mintBadgeWithAttestation()`

### Enable Cross-Chain

Deploy to multiple chains:
```bash
npm run deploy:arbitrum
npm run deploy:optimism
npm run deploy:base
```

Configure bridge relayer to sync badges across chains.

## 📊 Test Coverage

```bash
# Run with gas reporting
REPORT_GAS=true npm test

# Generate coverage report
npm run coverage
```

## 🐛 Troubleshooting

### "Insufficient funds"
- Get testnet ETH from faucet
- Check wallet balance: `await ethers.provider.getBalance(address)`

### "Contract not deployed"
- Run deployment script first
- Check contract address in deployment output
- Verify network matches

### "Invalid signer"
- Check PRIVATE_KEY in .env
- Ensure private key has 0x prefix
- Verify account has ETH for gas

### Tests failing
```bash
# Clean and reinstall
rm -rf node_modules artifacts cache
npm install
npm run compile
npm test
```

## 📚 Documentation

- **Architecture**: `docs/ARCHITECTURE.md` - Deep technical dive
- **README**: `README.md` - Complete feature documentation
- **Tests**: `test/` - 34 test cases showing all functionality

## 🎓 Bootcamp Tips

1. **Start Simple**: Get basic minting working first
2. **Test Everything**: Run tests after each change
3. **Deploy Early**: Test on Sepolia before demo day
4. **Document**: Add comments explaining your customizations
5. **Ask Questions**: Understanding > copying

## ⚡ One-Liner Setup

```bash
git clone YOUR_REPO && cd proof-of-skill-evm && npm install && npm run compile && npm test && npm run node
```

Open a second terminal:
```bash
npm run deploy:local
```

**You're now running a production-ready soulbound NFT system! 🚀**

---

## 🎉 Success Indicators

✅ All 34 tests passing  
✅ Contracts deployed to network  
✅ First badge minted  
✅ Transfer blocked (soulbound works)  
✅ Badge revocation works  
✅ Ready for frontend integration  

## 🤝 Need Help?

- Check `docs/ARCHITECTURE.md` for technical details
- Review test files for usage examples
- Open an issue on GitHub
- Ask in bootcamp Discord/Slack

**Happy building! 🛠️**