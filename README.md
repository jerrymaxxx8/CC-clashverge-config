<div align="center">

# CC-clashverge-config

**A Clash Verge Rev configuration snapshot for Claude Code on IPEqual: allowlist-only direct routing, proxy-first DNS, single static residential exit, and EasyConnect coexistence.**

[![Clash Verge Rev · Mihomo](https://img.shields.io/badge/Clash%20Verge%20Rev-verge--mihomo-0969da)](#how-it-works)
[![macOS · TUN](https://img.shields.io/badge/macOS-TUN%20%2B%20EasyConnect-1f2328?logo=apple&logoColor=white)](#how-it-works)
[![License: MIT](https://img.shields.io/badge/license-MIT-2da44e)](LICENSE)

**English** · [简体中文](README_zh.md)

[Why](#why) · [How it works](#how-it-works) · [Files](#files) · [Restore](#restore) · [Notes](#notes)

</div>

> [!NOTE]
> This repository is a versioned backup of a working macOS Clash Verge Rev setup for **IPEqual** + **NWPU EasyConnect**. It contains **no** subscription URLs, proxy server addresses, UUIDs, or runtime dumps. If you use another campus VPN or provider, replace the excluded CIDRs, `fake-ip-filter` domains, and proxy group/node names with your own.

## Why

Using Claude Code from a restricted network while staying connected to a campus VPN (EasyConnect) hits two problems at once:

1. **Account risk from mixed routing or node drift.** Standard rule lists try to match overseas domains and send the rest direct, or let GeoIP fall back to `DIRECT` when a CDN returns a domestic IP. A missed domain, a DNS leak, or accidentally switching to a shared/entertainment node can expose inconsistent egress IPs to Anthropic.
2. **TUN vs. EasyConnect conflicts.** Clash Verge Rev's TUN mode hijacks system routes and returns Fake-IPs (`198.18.0.0/16`) for DNS queries, breaking EasyConnect login and campus intranet access unless you turn Clash off.

This setup solves both without toggling the proxy on and off:

| | Typical rule setup | This configuration |
| :-- | :-- | :-- |
| Default for unknown domains | Often depends on GeoIP or overseas lists | **Always proxied** via `DOMAIN-REGEX,^.+$,IPEqual` |
| Direct traffic | Broad domestic rules + GeoIP fallback | Explicit **1,231-domain allowlist** + private ranges (+ 9,640 CN CIDRs for bare IPs only) |
| Node selection | Selector includes `DIRECT` and bonus nodes | Strips `DIRECT` and 5 bonus CN2 nodes; locks `IPEqual` to **1 static residential node** |
| DNS resolution | Local resolver or fallback filter | Proxy DoH (`1.1.1.1` / `8.8.8.8` via `#IPEqual`) for everything outside the allowlist |
| Campus VPN (EasyConnect) | Conflicts with TUN / Fake-IP | Gateway & `10.0.0.0/8` excluded from TUN; `nwpu.edu.cn` excluded from Fake-IP |

## How it works

<p align="center"><img src="docs/assets/routing-flow.svg" alt="Traffic and DNS routing flow: campus VPN CIDRs and nwpu.edu.cn bypass TUN and Fake-IP to EasyConnect; all other traffic enters Clash Verge TUN where private and 1,231 allowlist domains go DIRECT, all other hostnames go to IPEqual's single static residential node with proxy DoH, and bare CN IPs go DIRECT with final fallback to IPEqual" width="100%"></p>

The active configuration is composed of five small pieces layered on top of the `IPEqual` subscription:

- **Profile extension script ([`config/profile-script-equal.js`](config/profile-script-equal.js)).**
  - Verifies the `IPEqual` selector group exists and removes `DIRECT` from it.
  - Embeds two offline inline `rule-providers` snapshots so routing never depends on remote rule downloads:
    - `pluwen-domains`: **1,231** domain rules based on `pluwen/china-domain-allowlist` (plus `qianwen.com`, `lingguang.com`, and `cn.bing.com` appended at the end).
    - `loyalsoldier-cncidr`: **9,640** China IPv4/IPv6 CIDR ranges based on `Loyalsoldier/clash-rules`.
  - Applies rules in strict order:
    1. `GEOIP,PRIVATE,DIRECT,no-resolve`, `GEOSITE,private,DIRECT`, and RFC1918/loopback/CGNAT local CIDRs.
    2. `RULE-SET,pluwen-domains,DIRECT`.
    3. `DOMAIN-REGEX,^.+$,IPEqual` — any known hostname not in the allowlist goes to `IPEqual`, even if DNS resolves to a domestic IP.
    4. `RULE-SET,loyalsoldier-cncidr,DIRECT,no-resolve` — applies only to bare-IP connections.
    5. `MATCH,IPEqual`.
  - Replaces DNS so default `nameserver` uses `https://1.1.1.1/dns-query#IPEqual` and `https://8.8.8.8/dns-query#IPEqual`, `nameserver-policy` routes only `rule-set:pluwen-domains` to `https://223.5.5.5/dns-query#DIRECT` and `geosite:private` to `system`, `proxy-server-nameserver` uses `223.5.5.5#DIRECT`, and `fallback` / `fallback-filter` are removed.
- **Profile proxy override ([`config/profile-proxies-equal.yaml`](config/profile-proxies-equal.yaml)).** Deletes the 5 bundled bonus entertainment nodes (`(赠送)德国/日本/韩国/日本CN2-2/美国CN2-2专线娱乐节点`). Combined with removing `DIRECT`, the `IPEqual` group contains only `专属纯净静态住宅节点`.
- **Global extension script ([`config/global-script.js`](config/global-script.js)).** Appends `+.nwpu.edu.cn` and `vpn.nwpu.edu.cn` to `config.dns["fake-ip-filter"]` so campus domains resolve to real IPs instead of Fake-IPs.
- **TUN & Clash Verge settings ([`config/tun-and-verge-settings.yaml`](config/tun-and-verge-settings.yaml)).** Runs `verge-mihomo` in `rule` mode with TUN enabled (`utun1024`, `gvisor`, `strict-route: false`, `ipv6: true`), system proxy disabled, and `route-exclude-address` set to `202.117.80.11/32`, `2001:250:1004:805:202:117:80:11/128`, and `10.0.0.0/8`.
- **Global merge ([`config/global-merge.yaml`](config/global-merge.yaml)).** Sets `profile.store-selected: true`.

### Domain allowlist audit

[`docs/equal-domain-audit.csv`](docs/equal-domain-audit.csv) records a cross-check of all **1,231** domain rules in `pluwen-domains` against the local `geosite.dat` classification:

| Classification in local `geosite.dat` | Count |
| :-- | --: |
| Domestic list only (`仅国内库`) | 845 |
| Unmatched in both (`两库均未命中`) | 293 |
| Non-CN list only (`仅境外库`) | 64 |
| Matched in both (`两库均命中`) | 27 |
| Cross-TLD wildcard, unclassified (`跨后缀通配，未判定`) | 2 |

## Files

| Path | Role | Where it maps in Clash Verge Rev |
| :-- | :-- | :-- |
| [`config/profile-script-equal.js`](config/profile-script-equal.js) | Profile extension script (rules + DNS) | `Profiles` → `IPEqual` → **Edit Script** |
| [`config/profile-proxies-equal.yaml`](config/profile-proxies-equal.yaml) | Profile proxy deletion list | `Profiles` → `IPEqual` → **Edit Proxies** |
| [`config/global-script.js`](config/global-script.js) | Global extension script (`fake-ip-filter`) | `Profiles` → **Global Extend Script** |
| [`config/global-merge.yaml`](config/global-merge.yaml) | Global merge config | `Profiles` → **Global Extend Config** |
| [`config/tun-and-verge-settings.yaml`](config/tun-and-verge-settings.yaml) | Reference for TUN CIDRs & GUI switches | `Settings` → **TUN Settings** / **Clash Settings** |
| [`docs/equal-domain-audit.csv`](docs/equal-domain-audit.csv) | 1,231-domain `geosite.dat` audit table | Reference only |

## Restore

On macOS, Clash Verge Rev stores its configuration in:

```text
~/Library/Application Support/io.github.clash-verge-rev.clash-verge-rev/
```

To restore this exact version from scratch (or roll back after experimenting):

1. **Import the `IPEqual` subscription** in Clash Verge Rev and select it as active.
2. **Apply the profile-level overrides** on `IPEqual`:
   - Right-click `IPEqual` → **Edit Script** → replace the full contents with [`config/profile-script-equal.js`](config/profile-script-equal.js).
   - Right-click `IPEqual` → **Edit Proxies** → replace the full contents with [`config/profile-proxies-equal.yaml`](config/profile-proxies-equal.yaml).
3. **Apply the global extensions** in `Profiles`:
   - **Global Extend Script** → replace with [`config/global-script.js`](config/global-script.js).
   - **Global Extend Config** → confirm it matches [`config/global-merge.yaml`](config/global-merge.yaml).
4. **Apply TUN & Clash settings** per [`config/tun-and-verge-settings.yaml`](config/tun-and-verge-settings.yaml):
   - Enable **TUN Mode** (`utun1024`, stack `gvisor`, `strict-route: false`, `auto-route: true`, `auto-detect-interface: true`, `dns-hijack: any:53`).
   - Add the three excluded CIDRs under **TUN → Exclude Custom Address** (`排除自定义网段`):
     ```text
     202.117.80.11/32
     2001:250:1004:805:202:117:80:11/128
     10.0.0.0/8
     ```
   - Keep **System Proxy** off, **Mode** on `Rule`, **IPv6** on, and **Auto Close Connection** on.
   - Keep **per-profile DNS override OFF** for `IPEqual` (see [Notes](#notes)).
5. **Verify after reload**:
   - In **Proxies**, the `IPEqual` group should list only `专属纯净静态住宅节点` (no `DIRECT`, no bonus CN2 nodes).
   - In **Connections**, requests to Anthropic / Claude domains should match `DOMAIN-REGEX,^.+$,IPEqual` and exit via `IPEqual`.
   - `vpn.nwpu.edu.cn` should resolve to its real IP (`202.117.80.11`) rather than `198.18.x.x`, and EasyConnect should connect without disabling Clash Verge.

## Notes

- **Keep per-profile DNS override OFF for `IPEqual`.** In `verge.yaml`, global `enable_dns_settings` is `true`, while `profile_dns_settings` for `IPEqual` is `false`. That preserves the subscription's full baseline `fake-ip-filter` list before `profile-script-equal.js` and `global-script.js` modify `config.dns`. Turning on per-profile DNS override would swap in the shorter `dns_config.yaml` baseline.
- **Frozen offline rule snapshots.** `pluwen-domains` and `loyalsoldier-cncidr` are embedded inline inside `profile-script-equal.js` intentionally so Clash Verge never breaks if an upstream rule URL fails to download. Update them manually only when needed, and commit a new Git revision so you can always revert.
- **What is excluded from this repository.** Subscription URLs (`profiles.yaml`), downloaded subscription YAML files with server/UUID credentials, and generated `clash-verge.yaml` runtime files are ignored via `.gitignore` and never committed.
- **Adapting for other environments.** Replace `202.117.80.11/32`, `2001:250:1004:805:202:117:80:11/128`, `+.nwpu.edu.cn`, and `vpn.nwpu.edu.cn` with your own VPN gateway IP and intranet domains. If your provider uses a different selector group name than `IPEqual`, update `profile-script-equal.js` accordingly.
