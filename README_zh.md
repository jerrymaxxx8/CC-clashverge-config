<div align="center">

# CC-clashverge-config

**面向 Claude Code + IPEqual 的 Clash Verge Rev 配置版本归档：白名单直连、其余域名强制走单一静态住宅节点、防 DNS 泄露，并与 EasyConnect 校园网 VPN 共存。**

[![Clash Verge Rev · Mihomo](https://img.shields.io/badge/Clash%20Verge%20Rev-verge--mihomo-0969da)](#工作原理)
[![macOS · TUN](https://img.shields.io/badge/macOS-TUN%20%2B%20EasyConnect-1f2328?logo=apple&logoColor=white)](#工作原理)
[![许可证：MIT](https://img.shields.io/badge/license-MIT-2da44e)](LICENSE)

[English](README.md) · **简体中文**

[背景](#背景) · [工作原理](#工作原理) · [文件清单](#文件清单) · [恢复步骤](#恢复步骤) · [注意事项](#注意事项)

</div>

> [!NOTE]
> 本仓库是 macOS 上 **Clash Verge Rev + IPEqual + 西北工业大学 EasyConnect** 主力运行配置的版本快照，方便随时回退或复现。仓库**不包含**任何订阅链接、节点地址、UUID 或运行态导出文件。如果你使用其他校园网 VPN 或机场，请把其中的排除网段、`fake-ip-filter` 域名及策略组名称替换为自己的配置。

## 背景

在日常同时使用 Claude Code 和校园网 EasyConnect 时，常见配置容易遇到两类问题：

1. **分流不严或切错节点带来封号风险。** 常规规则模式按境外名单匹配代理，容易因漏网域名、CDN 返回国内 IP 触发 GeoIP 直连、本地 DNS 泄露，或误切到共享/赠送娱乐节点，导致出口 IP 漂移。
2. **TUN 模式与 EasyConnect 冲突。** Clash Verge Rev 开启 TUN 后会接管系统路由并对域名返回 Fake-IP（`198.18.0.0/16`），导致连接 EasyConnect 或访问校内资源时不得不先关梯子。

这套配置在不关闭梯子的前提下同时解决这两个问题：

| | 常规规则分流 | 本仓库配置 |
| :-- | :-- | :-- |
| 未收录域名的默认去向 | 依赖境外名单或 GeoIP 兜底 | **`DOMAIN-REGEX,^.+$,IPEqual` 一律走代理** |
| 直连范围 | 宽泛的国内规则 + GeoIP | 仅 **1,231 条白名单域名** + 私网（9,640 条中国 CIDR 仅作用于纯 IP 访问） |
| 节点出口 | 策略组含 `DIRECT` 与多条赠送节点 | 移除 `DIRECT` 与 5 条赠送 CN2 娱乐节点，锁定**唯一静态住宅节点** |
| DNS 解析 | 本地 DNS 或 fallback 过滤 | 白名单外全部走代理 DoH（`1.1.1.1` / `8.8.8.8` `#IPEqual`） |
| 校园网 EasyConnect | 与 TUN 路由 / Fake-IP 冲突 | TUN 排除网关与 `10.0.0.0/8`，全局脚本将 `nwpu.edu.cn` 加入 `fake-ip-filter` |

## 工作原理

<p align="center"><img src="docs/assets/routing-flow_zh.svg" alt="流量路由与 DNS 分流总览：校园网网关与 10.0.0.0/8 及 nwpu.edu.cn 绕过 TUN 与 Fake-IP 直通 EasyConnect；其余流量进入 Clash Verge TUN，私网与 1,231 条白名单域名直连，其余所有已知域名通过代理 DoH 并锁定 IPEqual 唯一静态住宅节点，纯 IP 访问命中 9,640 条中国 CIDR 直连，其余全部兜底走 IPEqual" width="100%"></p>

整套生效配置由叠加在 `IPEqual` 订阅之上的 5 个部分组成：

- **订阅级扩展脚本（[`config/profile-script-equal.js`](config/profile-script-equal.js)）：**
  - 校验存在 `IPEqual` 的 `select` 策略组，并移除其中的 `DIRECT`，防止误切直连。
  - 内联两份离线快照 `rule-providers`，避免规则拉取失败导致分流失效：
    - `pluwen-domains`：**1,231** 条白名单域名（基于 `pluwen/china-domain-allowlist` 快照，末尾补充了 `qianwen.com`、`lingguang.com`、`cn.bing.com`）。
    - `loyalsoldier-cncidr`：**9,640** 条中国 IPv4/IPv6 CIDR（基于 `Loyalsoldier/clash-rules` 快照）。
  - 规则按严格优先级生效：
    1. `GEOIP,PRIVATE,DIRECT,no-resolve`、`GEOSITE,private,DIRECT` 及常见私网 CIDR 直连。
    2. `RULE-SET,pluwen-domains,DIRECT`（白名单国内域名直连）。
    3. `DOMAIN-REGEX,^.+$,IPEqual`——**核心防线**：任何不在白名单内的已知域名，即使解析出国内 IP 也强制走 `IPEqual`。
    4. `RULE-SET,loyalsoldier-cncidr,DIRECT,no-resolve`（仅对无域名的纯 IP 连接生效）。
    5. `MATCH,IPEqual`（最终兜底）。
  - 覆写 DNS：默认 `nameserver` 走 `https://1.1.1.1/dns-query#IPEqual` 与 `https://8.8.8.8/dns-query#IPEqual`；`nameserver-policy` 仅让 `rule-set:pluwen-domains` 走 `https://223.5.5.5/dns-query#DIRECT`、`geosite:private` 走 `system`；`proxy-server-nameserver` 走 `223.5.5.5#DIRECT`，并删除 `fallback` 与 `fallback-filter`。
- **订阅级代理覆写（[`config/profile-proxies-equal.yaml`](config/profile-proxies-equal.yaml)）：** 删除订阅中附带的 5 个赠送娱乐节点（`(赠送)德国/日本/韩国/日本CN2-2/美国CN2-2专线娱乐节点`）。配合脚本移除 `DIRECT` 后，`IPEqual` 策略组中只剩下 `专属纯净静态住宅节点`。
- **全局扩展脚本（[`config/global-script.js`](config/global-script.js)）：** 向 `config.dns["fake-ip-filter"]` 追加 `+.nwpu.edu.cn` 和 `vpn.nwpu.edu.cn`，确保校园网与 EasyConnect 域名获得真实解析而非 Fake-IP。
- **TUN 排除网段与内核开关（[`config/tun-and-verge-settings.yaml`](config/tun-and-verge-settings.yaml)）：** 使用 `verge-mihomo` 内核与 `rule` 模式，开启 TUN（`utun1024`、`gvisor`、`strict-route: false`、`ipv6: true`）、关闭系统代理，并在 `route-exclude-address` 中排除 `202.117.80.11/32`、`2001:250:1004:805:202:117:80:11/128` 和 `10.0.0.0/8`。
- **全局扩展配置（[`config/global-merge.yaml`](config/global-merge.yaml)）：** 保持 `profile.store-selected: true`。

### 白名单域名分类核对

[`docs/equal-domain-audit.csv`](docs/equal-domain-audit.csv) 记录了对 `pluwen-domains` 中全部 **1,231** 条规则在本机 `geosite.dat` 基础分类中的核对结果：

| 本机 `geosite.dat` 基础域名分类 | 条数 |
| :-- | --: |
| 仅国内库 | 845 |
| 两库均未命中 | 293 |
| 仅境外库 | 64 |
| 两库均命中 | 27 |
| 跨后缀通配，未判定 | 2 |

## 文件清单

| 路径 | 作用 | Clash Verge Rev 对应位置 |
| :-- | :-- | :-- |
| [`config/profile-script-equal.js`](config/profile-script-equal.js) | 订阅级扩展脚本（分流规则 + DNS） | `订阅` → `IPEqual` → **编辑扩展脚本** |
| [`config/profile-proxies-equal.yaml`](config/profile-proxies-equal.yaml) | 订阅级代理覆写（删除 5 个赠送节点） | `订阅` → `IPEqual` → **编辑代理** |
| [`config/global-script.js`](config/global-script.js) | 全局扩展脚本（校园网 `fake-ip-filter`） | `订阅` → **全局扩展脚本** |
| [`config/global-merge.yaml`](config/global-merge.yaml) | 全局扩展配置 | `订阅` → **全局扩展配置** |
| [`config/tun-and-verge-settings.yaml`](config/tun-and-verge-settings.yaml) | TUN 排除网段与 GUI 关键开关清单 | `设置` → **虚拟网卡设置** / **Clash 设置** |
| [`docs/equal-domain-audit.csv`](docs/equal-domain-audit.csv) | 1,231 条白名单域名分类核对表 | 审计参考 |

## 恢复步骤

macOS 上 Clash Verge Rev 的配置目录位于：

```text
~/Library/Application Support/io.github.clash-verge-rev.clash-verge-rev/
```

以后重装、换机或改乱需要回退到当前版本时，按顺序核对以下 5 步即可：

1. **导入并选中 `IPEqual` 订阅。**
2. **还原订阅级覆写（`IPEqual`）：**
   - 右键 `IPEqual` → **编辑扩展脚本** → 完整替换为 [`config/profile-script-equal.js`](config/profile-script-equal.js)。
   - 右键 `IPEqual` → **编辑代理** → 完整替换为 [`config/profile-proxies-equal.yaml`](config/profile-proxies-equal.yaml)。
3. **还原全局扩展（`订阅` 页面右侧全局栏）：**
   - **全局扩展脚本** → 完整替换为 [`config/global-script.js`](config/global-script.js)。
   - **全局扩展配置** → 确认内容与 [`config/global-merge.yaml`](config/global-merge.yaml) 一致。
4. **核对 TUN 与开关设置（对照 [`config/tun-and-verge-settings.yaml`](config/tun-and-verge-settings.yaml)）：**
   - 开启 **虚拟网卡模式（TUN）**：设备名 `utun1024`、堆栈 `gvisor`、关闭严格路由（`strict-route: false`）、开启自动路由与自动检测接口、DNS 劫持 `any:53`。
   - 在 **排除自定义网段** 中填入以下 3 条 CIDR：
     ```text
     202.117.80.11/32
     2001:250:1004:805:202:117:80:11/128
     10.0.0.0/8
     ```
   - 关闭 **系统代理**，模式选 **规则**，开启 **IPv6** 与 **自动关闭连接**。
   - **不要**给 `IPEqual` 单独开启「覆写 DNS」（原因见下方[注意事项](#注意事项)）。
5. **生效验证：**
   - **代理**页中 `IPEqual` 策略组下只剩 `专属纯净静态住宅节点` 1 个选项（没有 `DIRECT` 和赠送娱乐节点）。
   - **连接**页中访问 Claude / Anthropic 域名应命中 `DOMAIN-REGEX,^.+$,IPEqual` 并走 `IPEqual` 出口。
   - `vpn.nwpu.edu.cn` 应解析为真实 IP（`202.117.80.11`）而非 `198.18.x.x`，开启 Clash 的同时可正常连上 EasyConnect。

## 注意事项

- **`IPEqual` 订阅需保持「关闭独立 DNS 覆写」。** 本机 `verge.yaml` 中全局 `enable_dns_settings` 为 `true`，但 `profile_dns_settings` 里 `IPEqual` 为 `false`。这样运行时会保留订阅自带的完整 `fake-ip-filter` 基线，再叠加 `profile-script-equal.js` 和 `global-script.js`；如果误开单订阅 DNS 覆写，基线会被换成精简版 `dns_config.yaml`。
- **离线快照设计。** `pluwen-domains` 和 `loyalsoldier-cncidr` 内联保存在 `profile-script-equal.js` 中，目的是断网或上游 GitHub Raw 访问波动时不丢规则。后续需要增删白名单域名时直接改该文件并提交新的 Git 版本即可。
- **未入库内容。** 含订阅地址与凭据的 `profiles.yaml`、原始订阅文件及运行态合并出的 `clash-verge.yaml` 均已加入 `.gitignore`，不会提交到仓库。
- **其他环境复用。** 如果迁移到其他学校/公司的 VPN，替换 `202.117.80.11/32`、`2001:250:1004:805:202:117:80:11/128`、`+.nwpu.edu.cn`、`vpn.nwpu.edu.cn` 为对应的 VPN 网关和内网域名即可；如更换机场，需同步修改 `profile-script-equal.js` 中的策略组名 `IPEqual`。
