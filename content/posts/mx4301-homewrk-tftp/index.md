+++
title = "领势 MX4301 HomeWRK 免 U 盘刷 OpenWrt 教程"
date = 2026-12-16
lastmod = 2026-12-18
draft = false
slug = "linksys-mx4301-openwrt-tftp"
description = "给 Linksys MX4301 HomeWRK 接上 PH2.0 串口，在 U-Boot 里通过 TFTP 从电脑加载 OpenWrt 临时系统，确认机型和分区后再刷入闪存。"
summary = "MX4301 认不出 U 盘，接连换了两个也没用。最后用网线连上电脑，在原厂 U-Boot 里通过 TFTP 启动 OpenWrt，再把完整固件写进闪存。"
categories = ["网络与路由"]
tags = ["OpenWrt", "刷机", "家庭网络"]
showTableOfContents = true
showHero = true
heroStyle = "background"

[[resources]]
name = "feature"
src = "feature-mx4301.webp"
+++

我在闲鱼花 175 元淘了台全新的领势 MX4301。买完才发现，拼多多上的全新机才 174 元（2026 年 12 月），血亏一块，倒是闲鱼上很多二手的标价比新机还贵。

<figure><img class="my-0 rounded-md" loading="lazy" decoding="async" width="1920" height="1215" src="homewrk-box-preview.webp" data-zoom-src="homewrk-box.webp" alt="闲鱼上 175 元买来的领势 MX4301 和原包装"></figure>

插上电，手机搜不到它的 Wi-Fi。按盒子里那张卡片的说明，这机器应该是接网线连上外网，用 App 配置的，可领势和飞塔的合作已经黄了，扫说明书的二维码连个跳转都没有，最后刷了 OpenWrt 才搜到 Wi-Fi。

<figure><img class="my-0 rounded-md" loading="lazy" decoding="async" width="1800" height="1771" src="homewrk-setup-preview.webp" data-zoom-src="homewrk-setup.webp" alt="Linksys HomeWRK 配置卡和完整宣传页，右下角标明型号 MX4301"></figure>

按 [OpenWrt 的安装说明](https://github.com/openwrt/openwrt/commit/07f8319d2d9166a41c2fd94ec1422bcd80ada991)，是用 U 盘启动临时系统，偏偏 U-Boot 认不出我的 U 盘，接连换了两个也没用。

后来我翻到[博主勇爱设计](https://www.getpicion.com/archives/8826)用网线代替 U 盘刷机成功，才知道 U-Boot 能通过 TFTP 直接从电脑下载固件，原文没有完整的刷机步骤，我把这几步写在了[第 4 节](#tftp)。

[下载固件和准备工具](#prepare) · [拆机接线](#ph20) · [故障排查](#trouble)

## 1. 区分 MX4300 和 MX4301

这两张标签来自同一台机器。包装上写着 MX4301，机身底下却印着 MX4300。

<figure><img class="my-0 rounded-md" loading="lazy" decoding="async" width="1632" height="636" src="homewrk-model-preview.webp" data-zoom-src="homewrk-model.webp" alt="左边是包装侧标 MX4301，右边是同一台机器的底标 MX4300"></figure>

- [普通 MX4300（LN1301）](https://lists.infradead.org/pipermail/lede-commits/2024-December/023826.html) 可以在原厂后台选“手动升级”，刷入对应的 `factory.bin`，不用拆机。
- **MX4301 HomeWRK** 运行的是 `TanazaOS`，没有上传固件入口。按[固件作者的教程](https://github.com/yahuisme/mx4200-immortalwrt/blob/main/linksys-first-flash.md)，要先拆机接上串口，再用原厂 U-Boot 启动临时系统。

[HomeWRK](https://www.fortinet.com/content/dam/fortinet/assets/solution-guides/sb-optimize-employee-productivity-with-the-linksys-homewrk.pdf) 是疫情期间领势和飞塔为远程办公做的定制机。员工在家接上网，公司 IT 通过[领势的云端控制台](https://community.fortinet.com/fortigate-3/technical-tip-configuring-fortigate-to-linksys-homewrk-router-ipsec-vpn-143390)管理办公网络。

### 硬件配置

MX4300 和 MX4301 的硬件规格基本相同，均为高通 IPQ8174、2 GiB DDR3L 内存和 1 GiB NAND 闪存。

| 部件 | 配置 |
| --- | --- |
| 处理器 | 高通 IPQ8174，四核 |
| 内存和闪存 | 2 GiB DDR3L 内存，1 GiB NAND 闪存 |
| 有线接口 | 1 个千兆 WAN 口，3 个千兆 LAN 口 |
| 2.4 GHz | Wi-Fi 6，2×2，QCN5024 |
| 5 GHz 低频段 | Wi-Fi 6，2×2，QCN5054 |
| 5 GHz 高频段 | Wi-Fi 6，4×4，QCN5054 |

在 [WireGuard 测试](https://github.com/cyyself/wg-bench/blob/master/README.md)里，MX4300 跑了 443 Mbps，斐讯 N1 跑了 537 Mbps，不是千兆网基本够用了。

## 2. 下载固件，备齐刷机工具 {#prepare}

打开 [GitHub 下载页](https://github.com/yahuisme/mx4200-immortalwrt/releases)，找到最新一条以 `MX4300-ImmortalWrt-` 开头的 Release，下载以下两个文件。

**临时固件**的文件名以 `linksys_homewrk-initramfs-uImage.itb` 结尾，保存到 `C:\TFTP\`，重命名为 `homewrk.itb`。

**完整固件**的文件名以 `linksys_homewrk-squashfs-sysupgrade.bin` 结尾，重命名为 `homewrk.bin`。

{{< alert "lightbulb" >}}
**Tips**

- 重命名前先显示文件扩展名。
- 同组的 `linksys_mx4300` 是普通版固件，不要下载。
- 刷 HomeWRK 用不到 `factory.ubi`，不用下载。
{{< /alert >}}

### 所需工具

- 带网口的 Windows 电脑、网线 1 根
- 3.3 V USB 转 TTL 模块、双母头杜邦线 4 根
- 十字螺丝刀、塑料撬片

电脑装好 TTL 模块驱动，下载 [PuTTY](https://www.chiark.greenend.org.uk/~sgtatham/putty/latest.html) 和 [Tftpd64](https://pjo2.github.io/tftpd64/)，分别负责操作串口和传输临时固件。

## 3. 拆机并连接串口 {#ph20}

### 从顶部开盖，从底部取出机身

先拔掉路由器的电源和网线，从远离 LED 的一侧插入塑料撬片，沿红线逐个松开卡扣，灯旁边的接缝尽量别撬，容易撬坏导光柱。

<figure><img class="my-0 rounded-md" loading="lazy" decoding="async" width="1800" height="1038" src="homewrk-top-preview.webp" data-zoom-src="homewrk-top.webp" alt="沿红线从左侧撬开顶盖，避开 LED 灯"></figure>

<figure><img class="my-0 rounded-md" loading="lazy" decoding="async" width="1685" height="912" src="homewrk-clips-preview.webp" data-zoom-src="homewrk-clips.webp" alt="左图是顶盖刚撬开时的缝隙，右图可以看到顶盖内侧的一排卡扣"></figure>

<figure><img class="my-0 rounded-md" loading="lazy" decoding="async" width="1610" height="1260" src="homewrk-screws-preview.webp" data-zoom-src="homewrk-screws.webp" alt="从顶部俯视，四个红圈分别标出需要拧下的十字螺丝"></figure>

**拧下红圈里的 4 颗十字螺丝，托住机身主体，就能从外壳底部把它取出来。** 这时主板上的白色六针串口座（JST PH 2.0 mm）就露出来了，不需要接着拆了。

*拆机照片引自[勇爱设计](https://www.getpicion.com/archives/8826)，红圈是我加的。*

### 找准串口旁边的螺丝

把网口转到上方，白色的 J2 串口座就在主板右下角。

<figure><img class="my-0 rounded-md" loading="lazy" decoding="async" width="1400" height="691" src="homewrk-board-preview.webp" data-zoom-src="homewrk-board.webp" alt="网口朝上，右下角黄框内是 J2 白座和紧挨着它的十字螺丝"></figure>

**从靠近螺丝的那一端往上数，依次是 1 到 6 脚**。

<figure><img class="my-0 rounded-md" loading="lazy" decoding="async" width="1050" height="688" src="homewrk-j2-preview.webp" data-zoom-src="homewrk-j2.webp" alt="J2 局部，螺丝在白座下方，最靠近螺丝的是第 1 脚 GND，往上第 2 脚 TX、第 4 脚 RX"></figure>

*上面两张图引自 [Nix Sanctuary 的拆机文章](https://nixsanctuary.com/linksys-ln1303-mx400-battletest-from-woot-new-life-for-shooting-star-thanks-to-foss-community/)。*

### 接好 GND、TX 和 RX

串口用三根线就够了，可第 4 脚的 RX 线单独插着容易松。我在旁边的第 5 脚补了一根，两根线的胶壳挨在一起，刚好把 RX 那根卡住。这样敲命令就不用一直用手扶着了。

四根线分两对，插 **1、2 脚和 4、5 脚**，3、6 脚留空，第 5 脚这根只用来固定，另一头悬空就行。

<figure><img class="my-0 rounded-md" loading="lazy" decoding="async" width="1440" height="1180" src="uart-preview.webp" data-zoom-src="uart.png" alt="左边是路由器 J2 串口座，右边是 USB 转 TTL 模块。靠螺丝的一端为第 1 脚，第 5 脚不接模块"></figure>

普通杜邦胶壳间距 2.54 mm，白座是 PH 2.0 规格，针距只有 2 mm。杜邦线实在固定不牢就换 PH2.0 6P 带线插头，硬挤容易顶弯针脚。

{{< alert "triangle-exclamation" >}}
**模块上的 VCC、5V、3V3 全部留空**，路由器有自己的电源。
{{< /alert >}}

## 4. 用 TFTP 传入临时固件，从内存启动 {#tftp}

### 设置电脑 IP，进入 U-Boot

<figure><img class="my-0 rounded-md" loading="lazy" decoding="async" width="1200" height="526" src="network-preview.webp" data-zoom-src="network.png" alt="电脑通过 USB 转 TTL 操作 U-Boot，通过网线传送临时系统和完整固件"></figure>

电脑用网线直连路由器黄色的 LAN 口，WAN 口留空。断开电脑的 Wi-Fi，按 `Win + R`，输入 `ncpa.cpl`。右键点这根网线对应的“以太网”，打开“属性”，双击“Internet 协议版本 4 (TCP/IPv4)”。

选“使用下面的 IP 地址”，填 `192.168.1.2`，子网掩码填 `255.255.255.0`，网关和 DNS 留空。点“确定”保存。

插上 USB 转 TTL，在设备管理器的“端口”里找到新增的 COM 号。在 PuTTY 里选 Serial，填入这个 COM 号。波特率 **115200**，数据位 8，停止位 1，校验和流控都选 None。

打开串口窗口，给路由器通电，看到这行字时连按几下空格。

```text
Hit any key to stop autoboot:
```

停在 `IPQ807x#` 后，敲两次回车。若每次都能看到新的提示符，串口收发就通了，接着查启动命令和分区表。

```text
help tftpboot
help bootm
printenv bootcmd
smeminfo
```

前两条分别查 U-Boot 是否支持 `tftpboot` 和 `bootm`。[这份 HomeWRK 原厂串口日志](https://www.getpicion.com/archives/8826)里，`bootcmd` 是 `bootipq`。再往下看 `smeminfo`，找出这三行。起始位置和长度都是十六进制。

```text
名称          起始位置       长度
tzcfg         0x02a00000     0x02000000
rootfs        0x22500000     0x1db00000
rootfs_1      0x04a00000     0x1db00000
```

两个系统分区各占 475 MiB，`rootfs` 和 `rootfs_1` 的名字可能随启动槽互换。这张表用来比对分区。确认布局、容量一致，且 U-Boot 支持 `tftpboot` 和 `bootm` 后再继续。

### 检查 TFTP 目录里的文件名

电脑上的 **Tftpd64** 负责提供文件，**PuTTY** 里操作的是路由器。等会儿在 PuTTY 里敲下 `tftpboot`，路由器就会自己过来取文件，电脑这边不用点发送。

打开 PowerShell，检查第 2 节准备的目录。

```powershell
Get-ChildItem -File C:\TFTP | Select-Object Name, Length
```

确认列表里只有 `homewrk.itb`，记下它旁边的 `Length`。这是文件的字节数，传完要用它跟串口输出对照。

### 在 Tftpd64 里选目录和网卡

1. 打开 [Tftpd64](https://pjo2.github.io/tftpd64/)，点 **Settings**。在服务列表里只勾选 **TFTP Server**，把 DHCP Server 关掉，保留 IPv4。TFTP 的访问权限选 **Read Only**。保存设置，如果提示重启程序，重新打开后再往下操作。
2. 回到主窗口，点 **Browse**，选中 `C:\TFTP` 文件夹。看一眼 **Current Directory**，这里应该显示目录路径。再点 **Show Dir**，在列表里找到 `homewrk.itb`。
3. 在 **Server interfaces**（有些版本叫 **Server Address**）下拉框里选 `192.168.1.2`。如果列表里找不到这个地址，先检查网线和刚才的 IPv4 设置，等网卡连上再重新打开 Tftpd64。
4. Windows 防火墙弹窗时，只给这条直连网络放行 Tftpd64。切到 **Tftp Server** 页，等路由器来取文件。

### 回到 PuTTY，让路由器来取文件

确认窗口里还停在 `IPQ807x#`。一行一行敲，等提示符回来再敲下一行。

```text
setenv ipaddr 192.168.1.1
setenv serverip 192.168.1.2
printenv ipaddr serverip
```

最后一条会把两个地址打印出来。`ipaddr` 是路由器自己，`serverip` 是刚才开着 Tftpd64 的电脑。

```text
ipaddr=192.168.1.1
serverip=192.168.1.2
```

这两个地址临时用一次就够了，不用执行 `saveenv`。确认没填反，在同一个串口窗口输入下面这行。

```text
tftpboot 0x44000000 homewrk.itb
```

`0x44000000` 是临时系统在内存里的起始地址。后面只写文件名，电脑上的 `C:\TFTP` 已经由 Tftpd64 指定了。

### 从两个窗口看传输进度

电脑这边，Tftpd64 应该能看到来自 `192.168.1.1` 的读取请求，文件名是 `homewrk.itb`。传得快时进度条一闪就没了，可以回日志里找这次传输。

串口窗口里先看这三行，分别是电脑和路由器的地址、文件名、加载地址。

```text
TFTP from server 192.168.1.2; our IP address is 192.168.1.1
Filename 'homewrk.itb'.
Load address: 0x44000000
```

接着串口会刷出一串 `#`。等提示符回到 `IPQ807x#`，往上找 `Bytes transferred` 那一行。等号后面的十进制数字应当和 PowerShell 里的 `Length` 一样。若传输超时或长度对不上，先按[常见问题](#trouble)排查，重新传完再启动。

### 从内存启动临时系统

回到 PuTTY，输入下面这条命令。

```text
bootm 0x44000000
```

看到 Linux 开始打印启动日志，就可以关掉电脑上的 Tftpd64 了。串口提示激活控制台时按回车，就能进入临时系统的命令行。

{{< alert "circle-info" >}}
**OpenWrt 现在跑在内存里。** 这时重启还会回到原系统，下一步才把固件写进闪存。
{{< /alert >}}

## 5. 把完整固件刷进闪存

在临时系统的串口里运行这两条命令。

```sh
ubus call system board
cat /proc/mtd
```

第一条输出里的 `board_name` 应该是 `linksys,homewrk`。板名来自刚加载的设备树，还得看第二条输出，确认 `rootfs` 和 `rootfs_1` 的大小与原厂分区表一致。

翻[同一台机器的两份启动日志](https://www.getpicion.com/archives/8826)，有个细节挺有意思。原厂系统里的 `rootfs` 叫 `mtd23`，到了 OpenWrt 里就变成了 `mtd22`。所以我直接用系统自带的升级功能，让升级脚本按分区名找位置。

### 通过 LuCI 网页刷写

网线照旧插着，电脑仍用 `192.168.1.2`。浏览器打开 [http://192.168.1.1/](http://192.168.1.1/)，能进 LuCI 就在网页上刷。

1. 在“系统 → 备份 / 升级”里点“刷写新的固件”。
2. 选择第 2 节准备好的 `homewrk.bin`。
3. 取消勾选“保留配置”，核对文件名。若提示不兼容，停止操作，不要强制刷写。
4. 确认写入，等路由器自己重启。这一次让倒计时走完。

## 6. 重启测试，确认能独立启动并保存配置

关掉 Tftpd64，让路由器自己走完倒计时。看到串口日志显示从闪存启动，在串口里按回车，执行下面两条命令。

```sh
ubus call system board
df -h /overlay
```

核对系统版本，确认 `/overlay` 挂在可写的持久存储上。

这时再开浏览器，管理地址已经变了。临时系统用的是 `192.168.1.1`，这套完整固件默认用 **[192.168.10.1](http://192.168.10.1/)**。把电脑有线网卡的 IPv4 设为自动获取，等它拿到 `192.168.10.x` 的地址，再打开新后台，设好管理员密码。重启一次，用刚设的密码登录，看看配置有没有保留下来。

确认能登录后，给路由器断电，拔掉 USB 转 TTL，拆下接线，装回外壳。最后把电脑网卡改回原来的设置。

### 串口、TFTP 和重启故障排查 {#trouble}

**串口黑屏或乱码。** 先查 COM 号和串口参数（115200、8N1、无流控）。再断电检查白座方向，确认 1 脚共地，2 脚接模块 RXD。

**看得见日志，按空格却停不下来。** 日志走第 2 脚，空格走第 4 脚。断电看看第 4 脚那根线松了没有，第 5 脚有没有插稳。再核对另一头接的是模块 TXD，PuTTY 的流控已经关闭。

**TFTP 一直刷 T。** 先看 Tftpd64 的日志。

- 一条请求都没有，查网线、LAN 口、网卡地址、Tftpd64 绑定的接口和防火墙。串口里外接端口全是 Down，可以换个 LAN 口试试。
- 收到请求却找不到文件，核对目录和扩展名，尤其留意 `homewrk.itb.itb`。
- 传到一半卡住，查防火墙有没有拦住 TFTP 协商出来的 UDP 数据端口。

**重启又回到了原厂。** 只执行到 `bootm`，重启后就会回到原系统。如果已经在网页上确认写入，先保存完整启动日志，核对升级结果和启动分区，再决定要不要切换启动槽。

### 刷机后，我把顶灯改成了网络指示灯

刷好 OpenWrt 后，我给顶上的 RGB 灯加了几条规则。平时绿灯一明一暗，四秒一个来回。外网断了，亮红灯。要是外网好好的，只有连回家的 ZeroTier 断了，就亮黄灯。

每隔 30 秒查一次，连续三次遇到同一个问题才变色。网络恢复后，绿灯先常亮五秒，再慢慢呼吸。

晚上十一点到早上七点，灯和探测一起休息。

如果你也在家里用 OpenClash，可以接着看[用 Sub-Store 生成配置、用 Mihomo 做分流]({{< relref "/posts/subconverter-split-horizon-dns" >}})。里面也写了怎样区分订阅下载失败、节点不通和 DNS 问题。
