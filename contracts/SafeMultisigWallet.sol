// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title SafeMultisigWallet
 * @notice 模拟 Safe (原 Gnosis Safe) 多签钱包合约
 *
 * 本合约模拟 Bybit 冷钱包使用的 Safe 3/5 多签架构。
 * 关键安全模型：
 *   - N/M 多签：需要 M 个 owner 中的 N 个签名才能执行交易
 *   - 可升级代理模式：通过 delegatecall 实现合约逻辑升级
 *   - 这是 Safe 的核心设计 —— 也是本次攻击的切入点
 *
 * 攻击切入点：
 *   黑客通过篡改前端 JS，将正常的 transfer 交易替换为
 *   upgradeTo(恶意合约地址) + 恶意合约的 drain() 调用，
 *   在获得 3 个签名后获得合约完全控制权。
 *
 * ⚠️ 教育用途：本代码仅用于安全研究和教学演示
 */
contract SafeMultisigWallet {
    // ============ 状态变量 ============

    /// @notice 多签 owner 地址列表
    address[] public owners;

    /// @notice 执行交易所需的最小签名数 (threshold)
    uint256 public threshold;

    /// @notice 防止签名重放的 nonce
    uint256 public nonce;

    /// @notice 合约实现地址 (代理模式)
    address public implementation;

    /// @notice 是否为有效的 owner
    mapping(address => bool) public isOwner;

    // ============ 事件 ============

    event Deposited(address indexed sender, uint256 amount);
    event ExecutionSuccess(bytes32 indexed txHash);
    event ExecutionFailure(bytes32 indexed txHash);
    event OwnerAdded(address indexed owner);
    event OwnerRemoved(address indexed owner);
    event ThresholdChanged(uint256 threshold);
    event Upgraded(address indexed newImplementation);

    // ============ 修饰器 ============

    modifier onlyWallet() {
        require(msg.sender == address(this), "Only wallet itself");
        _;
    }

    // ============ 构造函数 ============

    /**
     * @param _owners     初始 owner 地址列表
     * @param _threshold  多签阈值
     *
     * 模拟 Bybit 配置: 5 个 owner, threshold = 3
     * Bybit 实际使用 3/5 多签:
     *   - 3 个 Bybit 内部管理员
     *   - 2 个 Safe 外部合作方
     */
    constructor(address[] memory _owners, uint256 _threshold) {
        require(_owners.length > 0, "Need at least one owner");
        require(
            _threshold > 0 && _threshold <= _owners.length,
            "Threshold must be between 1 and owner count"
        );

        for (uint256 i = 0; i < _owners.length; i++) {
            require(_owners[i] != address(0), "Invalid owner address");
            require(!isOwner[_owners[i]], "Duplicate owner");
            isOwner[_owners[i]] = true;
            owners.push(_owners[i]);
        }
        threshold = _threshold;
    }

    // ============ 接收 ETH ============

    receive() external payable {
        emit Deposited(msg.sender, msg.value);
    }

    // ============ 核心多签逻辑 ============

    /**
     * @notice 计算交易哈希 (EIP-712 简化版)
     * @param to       目标地址
     * @param value    ETH 金额
     * @param data     调用数据
     * @param _nonce   防重放 nonce
     */
    function getTransactionHash(
        address to,
        uint256 value,
        bytes memory data,
        uint256 _nonce
    ) public view returns (bytes32) {
        return keccak256(
            abi.encodePacked(
                address(this),
                to,
                value,
                keccak256(data),
                _nonce,
                block.chainid
            )
        );
    }

    /**
     * @notice 执行交易 (需要足够签名)
     * @param to         目标地址
     * @param value      发送的 ETH 数量
     * @param data       调用数据
     * @param signatures 打包的签名数据
     *
     * 攻击流程:
     *   1. 管理员在前端输入: to=热钱包, data=transfer()
     *   2. 恶意 JS 静默替换: to=黑客合约, data=upgradeTo()+drain()
     *   3. 管理员看到的是正常数据，签名的却是被篡改的数据
     *   4. 3 个签名收集完成 → 交易执行 → 资产被盗
     */
    function execTransaction(
        address to,
        uint256 value,
        bytes memory data,
        bytes memory signatures
    ) external returns (bool success) {
        bytes32 txHash = getTransactionHash(to, value, data, nonce);

        // 验证签名数量达到阈值
        require(
            _countValidSignatures(txHash, signatures) >= threshold,
            "Not enough valid signatures"
        );

        nonce++;

        // ============ 关键: delegatecall 执行 ============
        // 这里执行的是被恶意 JS 篡改后的 data
        // 篡改后的 data = upgradeTo(恶意合约) + drain()
        // 一旦执行，合约就被黑客完全控制
        (success, ) = address(this).call{value: value}(
            abi.encodeWithSignature("execTransactionFromModule(address,uint256,bytes)", to, value, data)
        );

        if (success) {
            emit ExecutionSuccess(txHash);
        } else {
            emit ExecutionFailure(txHash);
        }
    }

    /**
     * @notice 从模块执行交易 (被 execTransaction 内部调用)
     */
    function execTransactionFromModule(
        address to,
        uint256 value,
        bytes memory data
    ) external onlyWallet returns (bool success) {
        // 通过 delegatecall 执行任意调用
        // 正常情况下: data = transfer(热钱包, 金额)
        // 被攻击时:   data = upgradeTo(恶意合约) + drain()
        (success, ) = to.call{value: value}(data);
    }

    /**
     * @notice 升级合约实现 (代理模式核心)
     * @param newImplementation 新实现地址
     *
     * 正常情况下，这个函数由多签治理调用。
     * 攻击中，黑客通过篡改 calldata 直接调用了这个函数。
     */
    function upgradeTo(address newImplementation) external onlyWallet {
        require(newImplementation != address(0), "Invalid implementation");
        address oldImplementation = implementation;
        implementation = newImplementation;
        emit Upgraded(newImplementation);
    }

    // ============ 签名验证 ============

    /**
     * @notice 统计有效签名数量
     */
    function _countValidSignatures(
        bytes32 txHash,
        bytes memory signatures
    ) internal view returns (uint256 count) {
        // 简化实现：每 65 字节为一个 ECDSA 签名 (r, s, v)
        require(signatures.length % 65 == 0, "Invalid signatures length");

        address lastOwner = address(0);
        for (uint256 i = 0; i < signatures.length; i += 65) {
            address signer = _recoverSigner(txHash, signatures, i);

            // 必须是 owner 且不能重复计数
            if (isOwner[signer] && signer > lastOwner) {
                lastOwner = signer;
                count++;
            }
        }
    }

    /**
     * @notice 从签名恢复签名者地址 (ECDSA)
     */
    function _recoverSigner(
        bytes32 txHash,
        bytes memory signatures,
        uint256 pos
    ) internal pure returns (address) {
        bytes32 r;
        bytes32 s;
        uint8 v;

        assembly {
            r := mload(add(add(signatures, 0x20), pos))
            s := mload(add(add(signatures, 0x40), pos))
            v := byte(0, mload(add(add(signatures, 0x60), pos)))
        }

        // EIP-2: v 必须是 27 或 28
        if (v < 27) v += 27;

        return ecrecover(
            keccak256(
                abi.encodePacked(
                    "\x19Ethereum Signed Message:\n32",
                    txHash
                )
            ),
            v, r, s
        );
    }

    // ============ 管理函数 ============

    function addOwner(address owner) external onlyWallet {
        require(owner != address(0), "Invalid owner");
        require(!isOwner[owner], "Already owner");
        isOwner[owner] = true;
        owners.push(owner);
        emit OwnerAdded(owner);
    }

    function removeOwner(address owner) external onlyWallet {
        require(isOwner[owner], "Not owner");
        require(owners.length > threshold, "Would violate threshold");
        isOwner[owner] = false;
        emit OwnerRemoved(owner);
    }

    function changeThreshold(uint256 _threshold) external onlyWallet {
        require(_threshold > 0 && _threshold <= owners.length, "Invalid");
        threshold = _threshold;
        emit ThresholdChanged(_threshold);
    }
}
