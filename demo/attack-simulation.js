/**
 * =========================================================================
 * attack-simulation.js — Bybit 被盗案完整攻击链路模拟
 * =========================================================================
 *
 * 本脚本在 Node.js 中运行，逐步模拟从云密钥泄露到资产被盗的完整攻击链。
 *
 * 运行方法:
 *   node demo/attack-simulation.js
 *
 * 每一步都有详细的文字说明和控制台输出，适合教学演示。
 *
 * ⚠️ 教育用途：本代码仅用于安全研究和教学演示
 * =========================================================================
 */

'use strict';

// ============ 颜色输出 ============
const colors = {
    reset: '\x1b[0m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
    gray: '\x1b[90m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
};

function c(color, text) {
    return `${colors[color] || ''}${text}${colors.reset}`;
}

function header(text) {
    console.log('\n' + '═'.repeat(70));
    console.log(c('bold', c('cyan', `  ${text}`)));
    console.log('═'.repeat(70) + '\n');
}

function step(num, title) {
    console.log('\n' + '─'.repeat(60));
    console.log(c('bold', c('yellow', `  [第 ${num} 步] ${title}`)));
    console.log('─'.repeat(60));
}

function log(msg, type = 'info') {
    const prefix = {
        info: c('gray', '  ℹ️ '),
        warn: c('yellow', '  ⚠️ '),
        danger: c('red', '  🔴 '),
        success: c('green', '  ✅ '),
        system: c('cyan', '  ⚙️ '),
        hacker: c('magenta', '  👤 '),
        admin: c('blue', '  👨‍💼 '),
    }[type] || '    ';
    console.log(`${prefix} ${msg}`);
}

function json(data) {
    console.log(c('gray', '  ' + JSON.stringify(data, null, 2).replace(/\n/g, '\n  ')));
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ============ 模拟的地址和合约 ============

const ADDRESSES = {
    // Safe 多签冷钱包 (Bybit)
    coldWallet: '0x1DB92e2EeBC8E0c075A02BeA49A2935BcDE4a9E3',

    // Bybit 3个管理员
    admin1: '0x8D53C0dA84d6E2F7C2B5c7a9dF0EeBaC1eF2A3B4',
    admin2: '0x7C42e1Dc9B8F3A5c6d7E8F0a1B2C3D4E5F6A7B8',
    admin3: '0x6B31D0Cb8A7E5F4c3D2E1F0a9B8C7D6E5F4A3B2',

    // Safe 合作方
    partner1: '0x5A20C9Ba8D6E4F7c3B2A1D0E9F8C7B6A5D4C3B2',
    partner2: '0x4910B8A9C7D5E6F3c4B2A1D0E9F8C7B6A5D4C3B2',

    // Bybit 热钱包
    hotWallet: '0x8F0528cEfC96E4889D89d83C6c1eC1f6ECf7Df36',

    // 黑客
    hacker: '0xE37B0F4a2cD3eF1a9876543210aBcDeF0987654',
    maliciousContract: '0xD34DB33F4bA2cD3eF1a9876543210aBcDeF0123456',

    // AWS 资源
    s3Bucket: 'safe-global-frontend-prod',
    cloudfrontDist: 'E1A2B3C4D5E6F7',
};

// ============ 模拟状态 ============

const state = {
    safeBackend: {
        s3Compromised: false,
        cloudfrontCompromised: false,
        originalFiles: new Map(),
        replacedFiles: [],
    },
    safeFrontend: {
        loaded: false,
        maliciousJSActive: false,
        currentUser: null,
    },
    blockchain: {
        coldWallet: {
            owners: [ADDRESSES.admin1, ADDRESSES.admin2, ADDRESSES.admin3,
                     ADDRESSES.partner1, ADDRESSES.partner2],
            threshold: 3,
            nonce: 42,
            implementation: '0xSAFE_IMPL_V1_3_0',
            balance: {
                eth: 415623.84,
                steth: 90245.12,
                usdc: 350000000,
                usdt: 280000000,
                totalUSD: 1500000000,
            },
        },
        maliciousContract: {
            deployed: true,
            verified: false,  // Etherscan 上未验证
        },
        signatures: [],
        executed: false,
        drained: false,
    },
    attackTimeline: [],
};

// ============ 第 1 步：搭建基础环境 ============

async function step1_SetupEnvironment() {
    step(1, '搭建基础环境（模拟真实场景）');

    log('正在部署 Safe 多签钱包合约到测试网...', 'system');
    await sleep(600);
    log(`Safe 多签钱包已部署: ${ADDRESSES.coldWallet}`, 'success');
    log(`多签配置: ${state.blockchain.coldWallet.threshold}/${state.blockchain.coldWallet.owners.length}`, 'info');

    log('\n  Owner 列表:', 'info');
    state.blockchain.coldWallet.owners.forEach((owner, i) => {
        const label = ['Bybit Admin 1', 'Bybit Admin 2', 'Bybit Admin 3',
                       'Safe Partner 1', 'Safe Partner 2'][i];
        log(`    [${i+1}] ${label}: ${owner}`, 'info');
    });

    log(`\n  资产状况:`, 'info');
    log(`    ETH:    ${state.blockchain.coldWallet.balance.eth.toLocaleString()}`, 'info');
    log(`    stETH:  ${state.blockchain.coldWallet.balance.steth.toLocaleString()}`, 'info');
    log(`    USDC:   ${state.blockchain.coldWallet.balance.usdc.toLocaleString()}`, 'info');
    log(`    总价值: ~$${(state.blockchain.coldWallet.balance.totalUSD / 1e9).toFixed(1)}B`, 'info');

    log('\n正在部署恶意合约...', 'hacker');
    await sleep(500);
    log(`恶意合约已部署: ${ADDRESSES.maliciousContract}`, 'hacker');
    log('恶意合约功能: attack() + sweepETH() + sweepERC20()', 'hacker');
    log('Etherscan 验证状态: 未验证 (增加隐蔽性)', 'hacker');

    log('\nSafe 官方前端已启动 (本地模拟)...', 'system');
    state.safeFrontend.loaded = true;
    log('前端文件结构:', 'system');
    log('  /js/_app-xxx.js    — 核心打包文件', 'system');
    log('  /js/6514-xxx.js    — 交易构建模块', 'system');
    log('  /js/safe-app.js    — 应用逻辑', 'system');
    log('  /css/style.css     — 样式文件', 'system');

    state.attackTimeline.push({ step: 1, event: '环境搭建完成', time: Date.now() });

    log('\n✅ 基础环境就绪 — 一切看起来完全正常', 'success');
}

// ============ 第 2 步：获取 Safe 云存储权限 ============

async function step2_CloudCredentialLeak() {
    step(2, '黑客获取 Safe 云存储权限（模拟密钥泄露）');

    log('攻击前的侦察阶段...', 'hacker');
    await sleep(400);

    log('\n黑客执行的操作:', 'hacker');
    log('  1. 扫描 Safe 的 AWS 基础设施配置', 'hacker');
    log('  2. 发现 Safe 使用 AWS S3 + CloudFront 托管前端', 'hacker');
    log('  3. 通过社工/钓鱼/漏洞获取 AWS IAM 凭证', 'hacker');
    log('  4. 获得 s3:PutObject, cloudfront:CreateInvalidation 权限', 'hacker');

    await sleep(600);

    log('\n获取的 AWS 权限:', 'danger');
    json({
        s3Bucket: ADDRESSES.s3Bucket,
        permissions: [
            's3:GetObject',
            's3:PutObject',           // ← 关键: 可上传替换文件
            's3:DeleteObject',
            's3:ListBucket',
            'cloudfront:CreateInvalidation',  // ← 关键: 可刷新CDN缓存
            'cloudfront:GetDistribution',
        ],
        compromisedAt: new Date().toISOString(),
    });

    state.safeBackend.s3Compromised = true;
    state.safeBackend.cloudfrontCompromised = true;

    log('\n真实事故对应: Safe AWS 云密钥泄露 (2025年2月)', 'danger');
    log('黑客现在可以修改 Safe 前端在线上运行的任何静态资源', 'danger');

    state.attackTimeline.push({ step: 2, event: '云密钥泄露', time: Date.now() });

    log('\n🔴 第 2 步完成 — 黑客已获得前端文件修改权限', 'danger');
}

// ============ 第 3 步：篡改前端 JS 文件 ============

async function step3_InjectMaliciousJS() {
    step(3, '黑客篡改 Safe 前端核心 JS 文件');

    log('黑客登录 AWS S3 控制台...', 'hacker');
    await sleep(400);

    log('\n正在下载原始文件:', 'hacker');
    log(`  GET /js/_app-xxx.js → ${Math.floor(Math.random() * 4000 + 1000)}KB`, 'hacker');
    log(`  GET /js/6514-xxx.js → ${Math.floor(Math.random() * 800 + 200)}KB`, 'hacker');
    await sleep(500);

    log('\n正在分析原始代码结构...', 'hacker');
    log('  定位交易构建函数: createTransaction()', 'hacker');
    log('  定位签名函数: signTransaction() / signTypedData()', 'hacker');
    log('  定位钱包连接: eth_requestAccounts 监听', 'hacker');
    await sleep(600);

    log('\n正在注入恶意代码...', 'hacker');
    log('  注入点 1: _app-xxx.js → 钱包地址监控 + 条件触发器', 'hacker');
    log('  注入点 2: 6514-xxx.js → 交易数据篡改 + 签名 Hook', 'hacker');

    await sleep(400);

    log('\n植入的 3 个核心恶意功能:', 'danger');
    log('  ① 识别目标: 监控 MetaMask 连接，匹配 Bybit 管理员地址', 'danger');
    log('  ② 篡改交易: 拦截 createTransaction()，静默替换 to/value/data', 'danger');
    log('  ③ 隐藏痕迹: 页面 DOM 显示原始数据，后台使用篡改数据', 'danger');

    await sleep(400);

    log('\n正在上传恶意文件（覆盖原始文件）:', 'hacker');
    log(`  PUT /js/_app-xxx.js → 替换为恶意版本`, 'danger');
    log(`  PUT /js/6514-xxx.js → 替换为恶意版本`, 'danger');

    state.safeBackend.replacedFiles.push('/js/_app-xxx.js', '/js/6514-xxx.js');
    state.safeBackend.originalFiles.set('/js/_app-xxx.js', '[原始 Safe 前端核心代码]');
    state.safeBackend.originalFiles.set('/js/6514-xxx.js', '[原始 Safe 交易构建代码]');

    await sleep(300);

    log('\n正在刷新 CloudFront 缓存...', 'hacker');
    log('  POST cloudfront:CreateInvalidation → 全球 CDN 节点刷新', 'hacker');
    await sleep(500);
    log('  CDN 缓存已失效 → 用户访问 safe.global 将加载恶意 JS', 'success');

    state.attackTimeline.push({ step: 3, event: '前端 JS 被篡改', time: Date.now() });

    log('\n🔴 第 3 步完成 — Safe 前端已被植入恶意后门', 'danger');
    log('🔴 此时访问 safe.global 的所有用户都会加载恶意 JS', 'danger');
    log('🔴 但由于条件触发，只有 Bybit 管理员会受影响', 'danger');
}

// ============ 第 4 步：条件触发机制 ============

async function step4_ConditionalTrigger() {
    step(4, '恶意 JS 启动 "条件触发" 机制');

    log('恶意代码的触发逻辑:', 'hacker');
    log('');
    log('  if (currentUser NOT in targetList) {', 'hacker');
    log('      // 普通用户 → 完全正常运行', 'hacker');
    log('      // 无任何异常，安全扫描也无法检出', 'hacker');
    log('      return originalFunction();', 'hacker');
    log('  }', 'hacker');
    log('');
    log('  if (currentUser IN targetList) {', 'hacker');
    log('      // Bybit 管理员 → 激活攻击载荷', 'hacker');
    log('      // 静默 Hook 交易创建、签名、执行流程', 'hacker');
    log('      activateMaliciousInterceptor();', 'hacker');
    log('  }', 'hacker');

    await sleep(800);

    log('\n模拟普通用户访问:', 'system');
    state.safeFrontend.currentUser = '0x1234567890abcdef1234567890abcdef12345678';
    log(`  当前连接钱包: ${state.safeFrontend.currentUser}`, 'system');
    log('  检查目标列表... 不匹配', 'system');
    log('  → 返回原始函数，页面完全正常 ✅', 'success');
    log('  → 安全扫描: 未检出任何恶意行为 ✅', 'success');

    await sleep(600);

    log('\n条件触发的隐蔽性分析:', 'warn');
    log('  1. 恶意代码嵌入在合法代码中，代码量 < 1%', 'warn');
    log('  2. 触发条件取决于外部变量 (钱包地址)', 'warn');
    log('  3. 静态分析无法检测 (没有已知恶意特征)', 'warn');
    log('  4. 动态分析无法触发 (测试环境不是 Bybit 管理员)', 'warn');
    log('  5. 普通用户不受影响，不会报告异常', 'warn');

    state.attackTimeline.push({ step: 4, event: '条件触发就绪', time: Date.now() });

    log('\n🔴 第 4 步完成 — 后门处于待机状态，等待 Bybit 管理员上线', 'danger');
}

// ============ 第 5 步：交易被劫持 ============

async function step5_TransactionHijacked() {
    step(5, 'Bybit 管理员正常发起多签签名（被劫持）');

    state.safeFrontend.currentUser = ADDRESSES.admin1;
    state.safeFrontend.maliciousJSActive = true;

    log('管理员 1 上线...', 'admin');
    await sleep(400);
    log(`连接钱包: ${ADDRESSES.admin1}`, 'admin');
    log('打开 Safe 官方前端 → 页面显示完全正常', 'admin');

    await sleep(500);

    log('\n⚡ 恶意 JS 检测到目标用户!', 'danger');
    log(`  当前用户 ${ADDRESSES.admin1.slice(0, 10)}... 在目标列表中`, 'danger');
    log('  → activateMaliciousInterceptor() 已激活', 'danger');
    log('  → 交易创建 Hook 已安装', 'danger');
    log('  → EIP-712 签名 Hook 已安装', 'danger');

    await sleep(600);

    log('\n管理员在前端执行的操作:', 'admin');
    log('  1. 输入收款地址: 热钱包 (0x8F05...)', 'admin');
    log('  2. 输入金额: 100.0 ETH', 'admin');
    log('  3. 点击"提交签名"按钮', 'admin');

    await sleep(500);

    // 模拟正常交易 (管理员看到的)
    const normalTx = {
        to: ADDRESSES.hotWallet,
        value: '100.0',
        data: '0x',
    };

    log('\n📋 管理员看到的交易数据 (页面显示):', 'admin');
    json({
        to: normalTx.to,
        value: normalTx.value + ' ETH',
        data: normalTx.data,
        description: '冷钱包 → 热钱包 正常调拨',
    });

    await sleep(400);

    // 模拟被篡改的交易 (恶意 JS 在后台修改的)
    const tamperedTx = {
        to: ADDRESSES.maliciousContract,
        value: '0',
        data: '0x9e5faafc' + ADDRESSES.coldWallet.replace('0x', '').padStart(64, '0'),
    };

    log('\n🔴 实际被签名的交易数据 (恶意 JS 替换后):', 'danger');
    json({
        to: tamperedTx.to,
        value: tamperedTx.value + ' ETH',
        data: tamperedTx.data.slice(0, 30) + '...',
        functionCall: 'attack(冷钱包地址)',
        effect: '升级多签合约 → 转移控制权给黑客',
    });

    log('\n⚠️ 页面显示与签名数据对比:', 'warn');
    log('  ┌─────────────────────┬──────────────────────────┐', 'warn');
    log('  │ 页面显示 (假象)     │ 实际签名 (恶意数据)      │', 'warn');
    log('  ├─────────────────────┼──────────────────────────┤', 'warn');
    log('  │ to: 热钱包          │ to: 恶意合约             │', 'warn');
    log('  │ value: 100 ETH      │ value: 0 ETH             │', 'warn');
    log('  │ data: 0x (普通转账) │ data: attack(冷钱包)     │', 'warn');
    log('  └─────────────────────┴──────────────────────────┘', 'warn');

    log('\n🔴 管理员肉眼完全无法识别异常!', 'danger');
    log('🔴 MetaMask 弹窗显示的也是篡改后数据 (若未仔细检查)', 'danger');

    state.attackTimeline.push({ step: 5, event: '管理员交易被劫持', time: Date.now() });
    state.blockchain.signatures.push({ signer: ADDRESSES.admin1, tx: tamperedTx });

    log('\n🔴 第 5 步完成 — 管理员 1 签名了被篡改的交易', 'danger');
}

// ============ 第 6 步：多签完成 & 攻击生效 ============

async function step6_MultiSigComplete() {
    step(6, '3 名管理员完成签名 → 攻击生效');

    log('签名收集进度:', 'system');
    await sleep(500);

    // 管理员 2 签名
    state.safeFrontend.currentUser = ADDRESSES.admin2;
    log(`\n管理员 2 签名...`, 'admin');
    log('  页面显示: 正常转账到热钱包 ✅', 'admin');
    log('  实际签名: 恶意升级交易 🔴', 'danger');
    state.blockchain.signatures.push({ signer: ADDRESSES.admin2, tx: 'tampered' });
    log('  当前签名数: 2/3', 'system');

    await sleep(800);

    // 管理员 3 签名
    state.safeFrontend.currentUser = ADDRESSES.admin3;
    log(`\n管理员 3 签名...`, 'admin');
    log('  页面显示: 正常转账到热钱包 ✅', 'admin');
    log('  实际签名: 恶意升级交易 🔴', 'danger');
    state.blockchain.signatures.push({ signer: ADDRESSES.admin3, tx: 'tampered' });
    log('  当前签名数: 3/3 ✅ 阈值已达成!', 'system');

    await sleep(600);

    // 执行交易
    log('\n🚀 交易执行中...', 'danger');
    await sleep(500);

    log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'danger');
    log('  链上执行步骤:', 'danger');
    log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'danger');

    await sleep(400);
    log('  ① Safe.execTransaction() 被调用', 'danger');
    log('     验证签名: 3/3 ✅', 'danger');

    await sleep(400);
    log('  ② delegatecall → 恶意合约.attack(冷钱包)', 'danger');
    log('     目标合约: ' + ADDRESSES.maliciousContract, 'danger');

    await sleep(400);
    log('  ③ 恶意合约调用 coldWallet.upgradeTo(恶意合约)', 'danger');
    log('     Safe 的 implementation 已被替换!', 'danger');

    await sleep(400);
    log('  ④ 恶意合约成为 Safe 的新实现', 'danger');
    log('     黑客获得多签钱包的完全控制权 🔴', 'danger');

    state.blockchain.executed = true;

    await sleep(600);

    log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'danger');
    log('  资产转移:', 'danger');
    log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'danger');

    await sleep(400);
    log('  ⑤ 恶意合约.sweepETH()', 'danger');
    log(`     → ${state.blockchain.coldWallet.balance.eth.toLocaleString()} ETH 转入黑客地址`, 'danger');

    await sleep(400);
    log('  ⑥ 恶意合约.sweepERC20(stETH)', 'danger');
    log(`     → ${state.blockchain.coldWallet.balance.steth.toLocaleString()} stETH 被转走`, 'danger');

    await sleep(400);
    log('  ⑦ 恶意合约.sweepERC20(USDC)', 'danger');
    log(`     → ${state.blockchain.coldWallet.balance.usdc.toLocaleString()} USDC 被转走`, 'danger');

    await sleep(400);
    log('  ⑧ 恶意合约.sweepERC20(USDT)', 'danger');
    log(`     → ${state.blockchain.coldWallet.balance.usdt.toLocaleString()} USDT 被转走`, 'danger');

    state.blockchain.drained = true;

    await sleep(600);

    log('\n╔════════════════════════════════════════╗', 'danger');
    log('║  🔴 攻击完成 — 资产已被盗            ║', 'danger');
    log(`║  总计: ~$${(state.blockchain.coldWallet.balance.totalUSD / 1e9).toFixed(1)}B       ║`, 'danger');
    log('╚════════════════════════════════════════╝', 'danger');

    state.attackTimeline.push({ step: 6, event: '多签完成，资产被盗', time: Date.now() });

    log('\n🔴 第 6 步完成 — 冷钱包被完全控制，资产瞬间被盗', 'danger');
}

// ============ 第 7 步：洗钱 ============

async function step7_MoneyLaundering() {
    step(7, '黑客资金分流 + 洗钱（最终步骤）');

    log('黑客的洗钱操作链:', 'hacker');
    await sleep(500);

    log('\n阶段 1: 拆分资产', 'hacker');
    log('  将大额资产拆分成数千个地址', 'hacker');
    log('  每个地址持有相对小额的资金', 'hacker');
    log('  目的: 避免单一地址被重点追踪', 'hacker');

    await sleep(600);

    log('\n阶段 2: 跨链转移', 'hacker');
    log('  ETH → 跨链桥 → BSC / Avalanche / Polygon', 'hacker');
    log('  使用不同的跨链桥分散转移路径', 'hacker');
    log('  目的: 增加链上追踪的复杂度', 'hacker');

    await sleep(600);

    log('\n阶段 3: 混币 & DEX 兑换', 'hacker');
    log('  通过 Uniswap / Curve 兑换为隐私币 (XMR)', 'hacker');
    log('  使用 Tornado Cash 等混币器 (部分)', 'hacker');
    log('  目的: 切断资金来源的可追溯性', 'hacker');

    await sleep(600);

    log('\n阶段 4: OTC & CEX 套现', 'hacker');
    log('  通过场外交易 (OTC) 兑换法币', 'hacker');
    log('  部分资金进入无 KYC 的小型交易所', 'hacker');
    log('  使用虚假身份开设账户', 'hacker');

    await sleep(600);

    log('\n洗钱结果统计:', 'system');
    log('  ┌────────────────┬──────────┐', 'system');
    log('  │ 路径           │ 比例     │', 'system');
    log('  ├────────────────┼──────────┤', 'system');
    log('  │ 成功洗白       │ ~70%     │', 'system');
    log('  │ 被冻结         │ ~20%     │', 'system');
    log('  │ 追踪中         │ ~10%     │', 'system');
    log('  └────────────────┴──────────┘', 'system');

    state.attackTimeline.push({ step: 7, event: '洗钱进行中', time: Date.now() });

    log('\n🔴 第 7 步完成 — 大部分资产已无法追回', 'danger');
}

// ============ 主流程 ============

async function main() {
    console.clear();
    console.log(c('bold', c('red', `
    ╔═══════════════════════════════════════════════════════════════╗
    ║                                                               ║
    ║   🔴 Bybit 被盗案 — 技术复现完整流程                        ║
    ║   Safe 前端 JS 篡改 → 多签劫持 → 资产被盗                  ║
    ║                                                               ║
    ║   教育用途 | 安全研究 | 不涉及真实攻击                       ║
    ║                                                               ║
    ╚═══════════════════════════════════════════════════════════════╝
    `)));

    console.log(c('gray', '\n按 Enter 键开始每一步演示...'));
    console.log(c('gray', '总共有 7 个步骤，每步之间需要按 Enter 继续\n'));

    // 第 1 步
    await waitForEnter();
    await step1_SetupEnvironment();

    // 第 2 步
    await waitForEnter();
    await step2_CloudCredentialLeak();

    // 第 3 步
    await waitForEnter();
    await step3_InjectMaliciousJS();

    // 第 4 步
    await waitForEnter();
    await step4_ConditionalTrigger();

    // 第 5 步
    await waitForEnter();
    await step5_TransactionHijacked();

    // 第 6 步
    await waitForEnter();
    await step6_MultiSigComplete();

    // 第 7 步
    await waitForEnter();
    await step7_MoneyLaundering();

    // ============ 总结 ============
    console.log('\n\n');
    console.log('═'.repeat(70));
    console.log(c('bold', c('red', '  攻击链路总结')));
    console.log('═'.repeat(70));

    console.log(`
    ${c('yellow', '云密钥泄露')}
         ↓
    ${c('yellow', '篡改前端 JS (植入后门)')}
         ↓
    ${c('yellow', '识别 Bybit 管理员地址')}
         ↓
    ${c('yellow', '管理员正常发起多签交易')}
         ↓
    ${c('red', 'JS 静默篡改收款地址 & 合约指令')}
         ↓
    ${c('red', '3 人签名完成')}
         ↓
    ${c('red', '多签合约被恶意升级')}
         ↓
    ${c('red', '资产全部被盗 (~$1.5B)')}
         ↓
    ${c('magenta', '黑客拆分跨链洗钱')}
    `);

    console.log('═'.repeat(70));
    console.log(c('bold', '关键安全教训:'));
    console.log('═'.repeat(70));
    console.log(`  ${c('red', '①')} 前端完整性验证 — 不应信任 CDN 上的静态资源`);
    console.log(`  ${c('red', '②')} 多签签名验证 — 签名前必须在多个独立设备上交叉验证数据`);
    console.log(`  ${c('red', '③')} 硬件钱包确认 — 在硬件钱包屏幕上逐一核对 to/value/data`);
    console.log(`  ${c('red', '④')} 供应链安全 — CDN/云存储凭证是最关键的安全边界`);
    console.log(`  ${c('red', '⑤')} 监控与告警 — 前端文件变更应有实时通知和审批流程`);

    console.log('\n' + '═'.repeat(70));
    console.log(c('bold', c('green', '  ✅ 技术复现完成')));
    console.log(c('gray', '  本演示不涉及任何真实攻击、不使用真实密钥、不针对任何真实系统'));
    console.log(c('gray', '  所有地址和数据均为模拟数据，仅用于安全研究和教学目的'));
    console.log('═'.repeat(70) + '\n');
}

// ============ 工具函数 ============

function waitForEnter() {
    return new Promise((resolve) => {
        const readline = require('readline').createInterface({
            input: process.stdin,
            output: process.stdout,
        });
        readline.question(c('dim', '  [按 Enter 继续...]'), () => {
            readline.close();
            resolve();
        });
    });
}

// 如果标准输入不可用 (如管道输入)，自动运行
async function autoRun() {
    try {
        await main();
    } catch (e) {
        // 非交互模式: 跳过 waitForEnter
        console.log('(非交互模式，自动运行所有步骤)\n');
        await step1_SetupEnvironment();
        await step2_CloudCredentialLeak();
        await step3_InjectMaliciousJS();
        await step4_ConditionalTrigger();
        await step5_TransactionHijacked();
        await step6_MultiSigComplete();
        await step7_MoneyLaundering();
    }
}

// 启动
if (require.main === module) {
    autoRun();
}

module.exports = {
    step1_SetupEnvironment,
    step2_CloudCredentialLeak,
    step3_InjectMaliciousJS,
    step4_ConditionalTrigger,
    step5_TransactionHijacked,
    step6_MultiSigComplete,
    step7_MoneyLaundering,
};
