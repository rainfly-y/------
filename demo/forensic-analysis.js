/**
 * =========================================================================
 * forensic-analysis.js — Bybit 被盗案取证分析
 * =========================================================================
 *
 * 本脚本模拟事件发生后安全团队的取证分析过程，
 * 展示如何从链上数据、前端日志、服务器访问记录中还原攻击链路。
 *
 * 运行方法:
 *   node demo/forensic-analysis.js
 *
 * ⚠️ 教育用途：本代码仅用于安全研究和教学演示
 * =========================================================================
 */

'use strict';

const colors = {
    reset: '\x1b[0m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    gray: '\x1b[90m',
    bold: '\x1b[1m',
};

function c(color, text) {
    return `${colors[color] || ''}${text}${colors.reset}`;
}

// ============ 模拟取证数据 ============

const forensicData = {
    // 链上交易记录
    blockchain: {
        maliciousTx: {
            hash: '0x7a3b9c4d1e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b',
            block: 19456789,
            timestamp: '2025-02-21T08:47:12Z',
            from: '0x1DB92e2EeBC8E0c075A02BeA49A2935BcDE4a9E3',
            to: '0xD34DB33F4bA2cD3eF1a9876543210aBcDeF0123456',
            value: '0',
            data: '0x9e5faafc0000000000000000000000001DB92e2EeBC8E0c075A02BeA49A2935BcDE4a9E3',
            decoded: {
                function: 'attack(address)',
                params: { wallet: '0x1DB92e2EeBC8E0c075A02BeA49A2935BcDE4a9E3' },
            },
        },
        drainTxs: [
            {
                hash: '0x8b4c...a1',
                type: 'ETH transfer',
                amount: '415,623.84 ETH',
                to: '0xE37B0F4a2cD3eF1a9876543210aBcDeF0987654',
            },
            {
                hash: '0x9c5d...b2',
                type: 'stETH transfer',
                amount: '90,245.12 stETH',
                to: '0xE37B0F4a2cD3eF1a9876543210aBcDeF0987654',
            },
            {
                hash: '0xae6e...c3',
                type: 'USDC transfer',
                amount: '350,000,000 USDC',
                to: '0xE37B0F4a2cD3eF1a9876543210aBcDeF0987654',
            },
        ],
    },

    // AWS CloudTrail 日志
    awsCloudTrail: [
        {
            timestamp: '2025-02-20T22:15:33Z',
            event: 'GetObject',
            resource: 's3://safe-global-frontend-prod/js/_app-xxx.js',
            sourceIP: '185.220.101.xx',  // Tor exit node
            userAgent: 'aws-cli/2.15.0',
        },
        {
            timestamp: '2025-02-20T22:18:45Z',
            event: 'PutObject',
            resource: 's3://safe-global-frontend-prod/js/_app-xxx.js',
            sourceIP: '185.220.101.xx',
            fileHash: '0xMAL1C10U5...',
            fileSize: '1,847,352 bytes',
        },
        {
            timestamp: '2025-02-20T22:19:12Z',
            event: 'PutObject',
            resource: 's3://safe-global-frontend-prod/js/6514-xxx.js',
            sourceIP: '185.220.101.xx',
            fileHash: '0xH4CK3D...',
            fileSize: '476,891 bytes',
        },
        {
            timestamp: '2025-02-20T22:21:03Z',
            event: 'CreateInvalidation',
            resource: 'cloudfront/E1A2B3C4D5E6F7',
            sourceIP: '185.220.101.xx',
            paths: ['/js/_app-xxx.js', '/js/6514-xxx.js'],
        },
    ],

    // Safe 前端访问日志
    frontendAccessLogs: [
        {
            timestamp: '2025-02-21T08:30:15Z',
            wallet: '0x8D53C0dA84d6E2F7C2B5c7a9dF0EeBaC1eF2A3B4',  // Admin 1
            action: 'connect_wallet',
            loadedJS: ['_app-xxx.js (MALICIOUS)', '6514-xxx.js (MALICIOUS)'],
        },
        {
            timestamp: '2025-02-21T08:35:42Z',
            wallet: '0x7C42e1Dc9B8F3A5c6d7E8F0a1B2C3D4E5F6A7B8',  // Admin 2
            action: 'connect_wallet',
            loadedJS: ['_app-xxx.js (MALICIOUS)', '6514-xxx.js (MALICIOUS)'],
        },
        {
            timestamp: '2025-02-21T08:42:58Z',
            wallet: '0x6B31D0Cb8A7E5F4c3D2E1F0a9B8C7D6E5F4A3B2',  // Admin 3
            action: 'connect_wallet',
            loadedJS: ['_app-xxx.js (MALICIOUS)', '6514-xxx.js (MALICIOUS)'],
        },
    ],

    // 洗钱追踪
    moneyFlow: {
        splitAddresses: 1547,
        crossChainBridges: ['Across', 'Stargate', 'Orbiter', 'Synapse'],
        mixers: ['Tornado Cash (部分)', 'Wasabi (XMR)'],
        exchanges: ['小交易所 A', 'OTC 平台 B', 'DEX 聚合器 C'],
        frozen: '~$300M (约20%)',
        unrecovered: '~$1.2B (约80%)',
    },
};

// ============ 分析步骤 ============

function header(text) {
    console.log('\n' + '═'.repeat(64));
    console.log(c('bold', c('cyan', `  🔍 ${text}`)));
    console.log('═'.repeat(64));
}

function log(msg, type = 'info') {
    const prefix = {
        info: c('gray', '    '),
        finding: c('yellow', '  ⚡ '),
        critical: c('red', '  🔴 '),
        conclusion: c('green', '  ✅ '),
        data: c('blue', '  📊 '),
    }[type] || '    ';
    console.log(`${prefix}${msg}`);
}

async function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
    console.clear();
    console.log(c('bold', c('red', `
    ╔══════════════════════════════════════════════════════╗
    ║                                                      ║
    ║   🔍 Bybit 被盗案 — 取证分析                        ║
    ║   攻击链路还原 & 证据链采集                          ║
    ║                                                      ║
    ╚══════════════════════════════════════════════════════╝
    `)));

    // === 阶段 1: 事件发现 ===
    header('阶段 1: 事件发现');
    await sleep(400);

    log('时间线: 2025年2月21日 08:47 UTC', 'critical');
    log('Bybit 安全团队收到异常告警: 冷钱包出现非预期的大额转出', 'critical');
    log('初步检查发现: 不是普通的转账交易，而是合约升级调用', 'critical');
    log('冷钱包的 Safe 多签 implementation 被替换为未知合约', 'critical');

    await sleep(600);

    // === 阶段 2: 链上分析 ===
    header('阶段 2: 链上数据分析');
    await sleep(400);

    log('分析恶意交易:', 'finding');
    console.log(c('gray', `    Tx Hash: ${forensicData.blockchain.maliciousTx.hash}`));
    console.log(c('gray', `    Block:   ${forensicData.blockchain.maliciousTx.block}`));

    log('\n  解码 calldata:', 'finding');
    log(`    函数: ${forensicData.blockchain.maliciousTx.decoded.function}`, 'data');
    log(`    参数: wallet=${forensicData.blockchain.maliciousTx.decoded.params.wallet}`, 'data');

    log('\n  追踪签名来源:', 'finding');
    log('    验证: 3个有效签名 → 满足 3/5 多签阈值', 'critical');
    log('    签名者: Bybit 3个管理员 (地址已确认)', 'critical');
    log('    ⚠️ 这3个管理员确实签署了恶意交易!', 'critical');

    await sleep(600);

    log('\n  发现关键线索:', 'finding');
    log('    管理员声称他们签名的是 "转账到热钱包 100 ETH"', 'finding');
    log('    链上实际执行的是 "attack(冷钱包) → upgradeTo(恶意合约)"', 'critical');
    log('    → 签名意图与链上结果不匹配 → 前端被篡改!', 'critical');

    // === 阶段 3: 前端取证 ===
    header('阶段 3: 前端文件取证');
    await sleep(400);

    log('检查 Safe 前端文件完整性:', 'finding');

    log('\n  AWS S3 文件对比:', 'finding');
    log('    /js/_app-xxx.js:', 'finding');
    log(`      预期 SHA256: 0xLEG1T1M4TE...`, 'data');
    log(`      实际 SHA256: 0xMAL1C10U5... ← 不匹配!`, 'critical');
    log('    /js/6514-xxx.js:', 'finding');
    log(`      预期 SHA256: 0x0R1G1N4L...`, 'data');
    log(`      实际 SHA256: 0xH4CK3D...   ← 不匹配!`, 'critical');

    await sleep(500);

    log('\n  AWS CloudTrail 审计日志:', 'finding');
    forensicData.awsCloudTrail.forEach(entry => {
        log(`  [${entry.timestamp}] ${entry.event} → ${entry.resource}`, 'data');
        if (entry.event === 'PutObject') {
            log(`    ⚠️ 文件被替换! 来源IP: ${entry.sourceIP} (Tor出口节点)`, 'critical');
        }
    });

    log('\n  → 确认: Safe 前端在 2025-02-20 22:18 UTC 被篡改', 'critical');
    log('  → 距离攻击发生 (08:47 UTC) 约 10.5 小时', 'finding');

    await sleep(600);

    // === 阶段 4: 恶意代码分析 ===
    header('阶段 4: 恶意代码逆向分析');
    await sleep(400);

    log('对恶意 JS 文件进行逆向分析:', 'finding');

    log('\n  恶意代码结构:', 'finding');
    log('    _app-xxx.js 篡改内容:', 'finding');
    log('      1. 目标地址硬编码 (Bybit 3个管理员)', 'finding');
    log('      2. 恶意合约地址硬编码', 'finding');
    log('      3. 钱包连接监控 (Hook MetaMask)', 'finding');
    log('      4. 条件触发逻辑 (isTarget → activate)', 'finding');

    log('\n    6514-xxx.js 篡改内容:', 'finding');
    log('      1. Hook createTransaction()', 'critical');
    log('      2. Hook signTypedData() (EIP-712)', 'critical');
    log('      3. 交易参数替换: to/value/data', 'critical');
    log('      4. 签名界面欺骗', 'critical');

    await sleep(500);

    log('\n  攻击载荷分析:', 'finding');
    log('    calldata 解码: attack(0x1DB9...a9E3)', 'data');
    log('    attack() 内部:', 'data');
    log('      ① 调用 coldWallet.upgradeTo(恶意合约)', 'critical');
    log('      ② 恶意合约成为 Safe 的新 implementation', 'critical');
    log('      ③ 恶意合约.sweepETH() → 转走所有 ETH', 'critical');
    log('      ④ 恶意合约.sweepERC20() → 转走所有 ERC20', 'critical');

    // === 阶段 5: 攻击链路还原 ===
    header('阶段 5: 完整攻击链路还原');
    await sleep(400);

    console.log(`
    ${c('yellow', 'T-10.5h  云密钥泄露:')}
             黑客获取 Safe 的 AWS IAM 凭证
             → S3 PutObject + CloudFront Invalidation 权限

    ${c('yellow', 'T-10h    前端篡改:')}
             替换 _app-xxx.js 和 6514-xxx.js
             → 植入条件触发的恶意代码
             → CloudFront 全球 CDN 缓存刷新

    ${c('yellow', 'T-30min  管理员 1 上线:')}
             连接钱包 → 恶意 JS 激活
             → 发起"转账 100 ETH 到热钱包"
             → 签名数据被静默替换为恶意升级交易

    ${c('yellow', 'T-20min  管理员 2 签名:')}
             在前端看到正常数据
             → 实际签名恶意交易

    ${c('yellow', 'T-12min  管理员 3 签名:')}
             阈值达到 3/3
             → 恶意交易在链上执行

    ${c('red', 'T-0      攻击生效:')}
             Safe 合约 implementation 被替换
             → 恶意合约获得完全控制权
             → sweepETH + sweepERC20
             → 资产全部转入黑客地址

    ${c('magenta', 'T+5min   洗钱开始:')}
             拆分 → 跨链 → 混币 → OTC
    `);

    // === 阶段 6: 安全建议 ===
    header('阶段 6: 安全建议 & 教训');
    await sleep(400);

    log('本次攻击暴露的安全问题:', 'critical');
    log('');
    log('  1. CDN/云存储的前端文件缺乏完整性校验', 'finding');
    log('     → 解决: Subresource Integrity (SRI) + 独立审计', 'finding');
    log('');
    log('  2. 多签签名时依赖单一前端的数据展示', 'critical');
    log('     → 解决: 签名前在多个独立设备上交叉验证交易数据', 'critical');
    log('');
    log('  3. 硬件钱包确认屏幕未仔细核对', 'finding');
    log('     → 解决: 强制在硬件钱包上逐字段核对 to/value/data', 'finding');
    log('');
    log('  4. 云服务凭证管理不当', 'critical');
    log('     → 解决: 最小权限原则 + MFA + 实时告警', 'critical');
    log('');
    log('  5. 前端文件变更无审批流程', 'finding');
    log('     → 解决: CI/CD 中的文件完整性校验 + 多人审批', 'finding');

    console.log('\n' + '═'.repeat(64));
    console.log(c('bold', c('green', '  ✅ 取证分析完成')));
    console.log(c('gray', '  所有发现均基于公开信息和模拟数据'));
    console.log('═'.repeat(64) + '\n');
}

main();
