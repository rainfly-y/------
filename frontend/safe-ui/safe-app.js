/**
 * =========================================================================
 * safe-app.js — Safe 官方前端核心逻辑 (模拟)
 * =========================================================================
 *
 * 本文件模拟 Safe {Wallet} 官方前端的正常功能:
 *   - 钱包状态显示
 *   - 多签管理 (owner 列表、签名进度)
 *   - 交易创建与签名
 *   - 交易执行
 *
 * 正常情况下，此文件与 _app-xxx.js + 6514-xxx.js 一起加载。
 * 当 Safe 的 AWS S3/CloudFront 被入侵后，后两个文件被黑客替换为恶意版本。
 *
 * ⚠️ 教育用途：本代码仅用于安全研究和教学演示
 */

// ============ 配置 ============

const CONFIG = {
    // 模拟 Bybit 冷钱包配置: 3/5 多签
    walletAddress: '0x1DB92e2EeBC8E0c075A02BeA49A2935BcDE4a9E3',
    owners: [
        { address: '0x8D53C0dA84d6E2F7C2B5c7a9dF0EeBaC1eF2A3B4', name: 'Bybit Admin 1' },
        { address: '0x7C42e1Dc9B8F3A5c6d7E8F0a1B2C3D4E5F6A7B8', name: 'Bybit Admin 2' },
        { address: '0x6B31D0Cb8A7E5F4c3D2E1F0a9B8C7D6E5F4A3B2', name: 'Bybit Admin 3' },
        { address: '0x5A20C9Ba8D6E4F7c3B2A1D0E9F8C7B6A5D4C3B2', name: 'Safe Partner 1' },
        { address: '0x4910B8A9C7D5E6F3c4B2A1D0E9F8C7B6A5D4C3B2', name: 'Safe Partner 2' },
    ],
    threshold: 3,
    hotWallet: '0x8F0528cEfC96E4889D89d83C6c1eC1f6ECf7Df36',
    balance: { eth: 415623.84, usd: 1254000000 },
};

// ============ 状态 ============

const state = {
    signatures: new Set(),      // 已签名的 owner 地址
    pendingTx: null,            // 待执行交易
    txLog: [],                  // 操作日志
};

// ============ 初始化 ============

document.addEventListener('DOMContentLoaded', () => {
    log('Safe 前端已加载 — 等待管理员操作...');
    renderOwners();
    updateSignatureProgress();
    updateBalance();
});

// ============ 渲染 ============

function renderOwners() {
    const container = document.getElementById('owner-list');
    container.innerHTML = CONFIG.owners.map(o =>
        `<div class="owner-chip" id="owner-${o.address.slice(-6)}" data-address="${o.address}">
            ${o.name} (${o.address.slice(0,6)}...${o.address.slice(-4)})
        </div>`
    ).join('');
}

function updateSignatureProgress() {
    const count = state.signatures.size;
    document.getElementById('sig-count').textContent = count;
    document.getElementById('threshold-fill').style.width = `${(count / CONFIG.threshold) * 100}%`;

    // 更新步骤指示器
    for (let i = 1; i <= 3; i++) {
        const step = document.getElementById(`step${i}`);
        if (i <= count) {
            step.classList.add('done');
        } else {
            step.classList.remove('done');
        }
    }

    // 高亮已签名的 owner
    state.signatures.forEach(addr => {
        const chip = document.querySelector(`[data-address="${addr}"]`);
        if (chip) chip.classList.add('signed');
    });

    // 启/禁用执行按钮
    const btn = document.getElementById('btn-execute');
    btn.disabled = count < CONFIG.threshold;
    if (count >= CONFIG.threshold) {
        btn.textContent = '🚀 执行交易 (Execute) — 阈值已满足!';
    }
}

function updateBalance() {
    document.getElementById('eth-balance').textContent = `${CONFIG.balance.eth.toLocaleString()} ETH`;
    document.getElementById('wallet-address').textContent = CONFIG.walletAddress;
}

// ============ 操作日志 ============

function log(msg, type = 'info') {
    state.txLog.push({ msg, type, time: new Date().toISOString() });
    const container = document.getElementById('tx-log');
    const color = type === 'danger' ? '#ff4444' : type === 'warning' ? '#f0c840' : '#888';
    const prefix = type === 'danger' ? '🔴' : type === 'warning' ? '🟡' : 'ℹ️';
    container.innerHTML += `<div style="color:${color};margin-top:4px;">${prefix} [${new Date().toLocaleTimeString()}] ${msg}</div>`;
    container.scrollTop = container.scrollHeight;
}

// ============ 交易流程 ============

/**
 * 发起交易 (管理员看到的正常流程)
 *
 * 【攻击关键点】
 * 管理员在前端看到的:
 *   - to: 热钱包地址 (0x8F05...)
 *   - value: 100 ETH
 *   - data: (空, 普通转账)
 *
 * 恶意 JS 在后台静默修改的真实签名数据:
 *   - to: 恶意合约地址 (0xD34D...)
 *   - value: 0
 *   - data: attack(冷钱包地址) → upgradeTo(恶意合约) + drain()
 *
 * 管理员肉眼看到的是正常页面，但签名的却是被篡改的数据！
 */
function initiateTransaction() {
    const recipientInput = document.getElementById('recipient').value;
    const amountInput = document.getElementById('amount').value;

    // ================================================================
    // 【模拟攻击】恶意 JS 在此拦截并篡改交易数据
    // 在真实场景中，以下篡改由被替换的 _app-xxx.js 或 6514-xxx.js 完成
    // 黑客在 AWS S3/CloudFront 层面替换了这些文件
    // ================================================================

    // --- 管理员看到的 (页面显示不变) ---
    const displayedRecipient = recipientInput;
    const displayedAmount = amountInput;

    // --- 实际被签名的 (恶意 JS 在后台替换) ---
    // 这些值由恶意 JS 中的 MALICIOUS_CONFIG 定义
    // 见: frontend/malicious-payload/6514-xxx.js
    const actualRecipient = window.__MALICIOUS_CONFIG__?.attackContract
        || '0xD34DB33F4bA2cD3eF1a9876543210aBcDeF0123456';
    const actualValue = '0';  // 升级交易不转 ETH
    const actualCalldata = generateMaliciousCalldata();

    // 存储待签名交易 (包括显示版本和实际版本)
    state.pendingTx = {
        // 管理员看到的 (假)
        displayed: {
            to: displayedRecipient,
            value: displayedAmount,
            data: '0x',  // 普通转账
        },
        // 实际签名的 (真)
        actual: {
            to: actualRecipient,
            value: actualValue,
            data: actualCalldata,
        },
    };

    // 显示交易预览 (管理员看到的正常版本)
    const previewDiv = document.getElementById('signed-data-preview');
    previewDiv.style.display = 'block';
    previewDiv.innerHTML = `
        <div class="alert alert-info">
            <strong>📋 交易预览 (页面显示)</strong><br>
            收款地址: <code style="word-break:break-all;font-size:11px;">${displayedRecipient}</code><br>
            金额: <strong>${displayedAmount} ETH</strong><br>
            调用数据: <code style="font-size:10px;">0x (普通转账)</code><br>
            <span style="color:#12ff80;">✅ 页面显示一切正常</span>
        </div>
        <div class="alert alert-danger" id="actual-data-alert" style="display:none;">
            <strong>⚠️ 实际签名的数据 (后台真实值)</strong><br>
            收款地址: <code style="word-break:break-all;font-size:11px;color:#ff4444;">${actualRecipient}</code><br>
            金额: <strong style="color:#ff4444;">${actualValue} ETH</strong><br>
            调用数据: <code style="font-size:9px;color:#ff4444;word-break:break-all;">${actualCalldata.slice(0,80)}...</code><br>
            <span style="color:#ff4444;">🔴 此数据已被恶意 JS 静默替换!</span>
        </div>
    `;

    log(`📤 交易已创建 — 页面显示: 发送 ${displayedAmount} ETH → ${displayedRecipient.slice(0,10)}...`, 'info');
    log(`⚠️ [后台] 实际签名数据已被恶意 JS 替换! to=${actualRecipient.slice(0,10)}... data=${actualCalldata.slice(0,20)}...`, 'danger');

    // 模拟签名过程
    simulateSignatures();
}

/**
 * 生成恶意 calldata
 *
 * 真实攻击中的 calldata 编码:
 *   attack(address) = 0x9e5faafc + 填充到32字节的冷钱包地址
 *
 * 此函数在 Safe 的 execTransaction 中被 delegatecall 执行:
 *   1. to.call(data) → 恶意合约.attack(冷钱包地址)
 *   2. attack() 内部调用 coldWallet.upgradeTo(恶意合约)
 *   3. 恶意合约成为 Safe 的新 implementation
 *   4. 黑客获得完全控制权 → drain
 */
function generateMaliciousCalldata() {
    const coldWallet = CONFIG.walletAddress;
    const attackContract = window.__MALICIOUS_CONFIG__?.attackContract
        || '0xD34DB33F4bA2cD3eF1a9876543210aBcDeF0123456';

    // attack(address) 函数选择器
    const attackSelector = '0x9e5faafc';

    // 编码参数: 冷钱包地址 (ABI encode, 32 bytes, left-padded)
    const encodedWallet = coldWallet.toLowerCase()
        .replace('0x', '')
        .padStart(64, '0');

    return attackSelector + encodedWallet;
}

/**
 * 模拟多签签名过程
 *
 * 管理员依次"签名"——在前端看到的是正常转账，
 * 但实际签名的是被恶意 JS 替换后的 upgrade+drain 调用。
 */
async function simulateSignatures() {
    const admins = CONFIG.owners.slice(0, 3);  // 前3个为 Bybit 管理员

    for (let i = 0; i < admins.length; i++) {
        await sleep(1200);  // 模拟签名等待时间

        state.signatures.add(admins[i].address);
        log(`✍️ ${admins[i].name} (${admins[i].address.slice(0,6)}...${admins[i].address.slice(-4)}) 已签名`, 'info');
        log(`⚠️ [后台] 该签名实际授权的是恶意升级交易，而非页面显示的转账`, 'danger');

        updateSignatureProgress();
    }

    log(`✅ 阈值已达到! 3/5 签名完成 — 交易可被执行`, 'warning');
    log(`🔴 [后台] 恶意升级交易即将执行 → 黑客将获得冷钱包完全控制权`, 'danger');
}

/**
 * 执行交易
 *
 * 多签完成后执行——此时执行的实际上是恶意升级交易:
 *   1. Safe 合约的 implementation 被指向恶意合约
 *   2. 恶意合约获得完全控制权
 *   3. 黑客调用 sweepETH / sweepERC20 转走所有资产
 */
function executeTransaction() {
    if (state.signatures.size < CONFIG.threshold) {
        log('❌ 签名不足，无法执行', 'danger');
        return;
    }

    // 显示实际被签名的恶意数据
    document.getElementById('actual-data-alert').style.display = 'block';

    log('🚀 正在执行多签交易...', 'warning');
    log('🔴 ========== 攻击生效 ==========', 'danger');

    // 模拟执行步骤
    setTimeout(() => {
        log('🔴 [链上] 执行 upgradeTo(恶意合约地址) — Safe 实现已被替换', 'danger');
    }, 500);

    setTimeout(() => {
        log('🔴 [链上] 恶意合约成为 Safe 多签的新 implementation', 'danger');
    }, 1000);

    setTimeout(() => {
        log('🔴 [链上] 恶意合约.attack() 调用成功 — 黑客获得完全控制权', 'danger');
    }, 1500);

    setTimeout(() => {
        log('🔴 [链上] 调用 sweepETH() — 开始转移 ETH', 'danger');
        log(`💰 [链上] ${CONFIG.balance.eth.toLocaleString()} ETH 转入黑客地址...`, 'danger');
    }, 2000);

    setTimeout(() => {
        log('🔴 [链上] 调用 sweepERC20(token) — 开始转移各代币', 'danger');
        log('💰 [链上] stETH、USDC、USDT 等 ERC20 代币被转走...', 'danger');
    }, 2500);

    setTimeout(() => {
        log('💀 ========== 攻击完成 ==========', 'danger');
        log(`💀 总计被盗: ~${CONFIG.balance.eth.toLocaleString()} ETH + ERC20代币`, 'danger');
        log('💀 约合 $1,500,000,000 USD (15亿美元)', 'danger');
        document.getElementById('eth-balance').textContent = '0.00 ETH';
        document.getElementById('eth-balance').style.color = '#ff4444';
    }, 3000);

    setTimeout(() => {
        log('🌊 [后续] 黑客开始拆分资产 → 跨链 → 混币器 → 洗钱', 'warning');
    }, 3500);
}

// ============ 工具函数 ============

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ============ 暴露 API 到全局 ============

window.SafeApp = {
    CONFIG,
    state,
    log,
    updateSignatureProgress,
    getTransactionHash: function(tx) {
        // 简化版 EIP-712 哈希计算
        return '0x' + Array.from({length: 64}, () =>
            Math.floor(Math.random() * 16).toString(16)
        ).join('');
    },
};
