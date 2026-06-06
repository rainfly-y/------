# Bybit 被盗案 — 技术复现项目

> ⚠️ **仅供教学使用** — 本项目仅用于信息安全教学、学术研究及安全防护学习目的。严禁将本项目中的技术用于任何非法活动。使用者应遵守当地法律法规，自行承担所有使用风险。

模拟 Safe 前端供应链攻击完整链路：云密钥泄露 → JS 篡改 → 多签劫持 → 资产被盗。

## 快速开始

```bash
# 1. 进入项目目录
cd 项目文件夹

# 2. 运行攻击模拟（7步交互式演示，按 Enter 逐步推进）
node demo/attack-simulation.js

# 3. 运行取证分析（还原攻击证据链）
node demo/forensic-analysis.js
```

## 项目结构

```
任务/
├── README.md                           
├── contracts/
│   ├── SafeMultisigWallet.sol           ← Safe 3/5 多签钱包合约
│   └── MaliciousUpgrade.sol             ← 黑客恶意升级合约
├── frontend/
│   ├── safe-ui/
│   │   ├── index.html                   ← Safe 前端页面（浏览器打开）
│   │   └── safe-app.js                  ← 前端核心逻辑
│   └── malicious-payload/
│       ├── _app-xxx.js                  ← 被替换的恶意核心 JS
│       └── 6514-xxx.js                  ← 被替换的恶意交易 JS
└── demo/
    ├── attack-simulation.js             ← 7步攻击链路演示脚本
    └── forensic-analysis.js             ← 取证分析演示脚本
```

## 环境要求

- **Node.js** ≥ 16.x（运行演示脚本）
- **浏览器**（查看前端模拟页面）
- 无需安装任何 npm 依赖，纯标准库运行

## 运行方式

### 方式一：终端演示（推荐）

直接运行 Node.js 脚本，在终端中查看完整的攻击链路：

```bash
node demo/attack-simulation.js
```

按 **Enter** 逐步推进 7 个攻击步骤，每一步都有详细说明和控制台输出。

### 方式二：浏览器查看前端

用浏览器打开前端页面，查看 Safe UI 在正常状态和被攻击状态下的对比：

```bash
# Windows 下直接双击或在浏览器地址栏输入：
xxx/frontend/safe-ui/index.html
```

页面底部红色指示器显示"恶意 JS 已激活"状态。

### 方式三：查看合约代码

用任意 Solidity IDE（Remix / Hardhat / Foundry）打开合约文件查看：

- `contracts/SafeMultisigWallet.sol` — 正常的多签钱包实现
- `contracts/MaliciousUpgrade.sol` — 攻击者部署的恶意合约
