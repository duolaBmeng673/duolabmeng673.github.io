---
pubDate: "2026-10-29"
category: "Study Notes"
subcategory: "考研复习"
series: "HIT 837"
subject: "网络安全基础"
published: true
title: "数据链路层编程接口"
description: "Libpcap / WinPcap 的数据采集流程、过滤器与抓包 API。"
studySlug: "libpcap-winpcap"
syllabusChapter: "02"
chapterTitle: "网络数据获取"
syllabusSection: "2.c"
order: 203
tags: ["网络安全", "libpcap", "WinPcap", "BPF"]
---
# 数据链路层编程接口

## Libpcap / WinPcap 数据采集

### 一、基本概念

- `libpcap`（Linux）和 `winpcap`（Windows）都是**数据链路层编程接口**。
- 使用时需先设置**混杂模式**，并可通过 **BPF 语法**编译、设置过滤器，对数据包进行过滤。

### 二、应用编程流程

![alt text](libpcap_call_order.svg)
| 步骤 | 函数 | 作用 |
|---|---|---|
| 选设备 | `pcap_lookupdev()` | 查找并返回可用网卡 |
| 打开 | `pcap_open_live()` | 打开网卡，准备获取数据 |
| 过滤 | `pcap_compile()` | 把字符串形式的过滤规则编译成内核可执行的过滤程序 |
| 过滤 | `pcap_setfilter()` | 把编译好的过滤程序应用到网卡 |
| 抓包 + 处理 | `pcap_loop()` | 循环抓取数据包，**对每个报文调用回调函数** |
| 关闭 | `pcap_close()` | 关闭，释放资源 |

### 三、重点函数参数

- `pcap_open_live()`
  - `snaplen`：捕获的**最大字节数**
  - `promisc`：是否进入**混杂模式**（`true` / `false`）
- `pcap_loop()`：连续捕获 `cnt` 个数据包；**超时不返回**；`cnt < 0` 则持续抓包，直到出错。

### 四、其他 API

| 函数 | 作用 |
|---|---|
| `pcap_lookupnet()` | 获取网卡的 **IP 地址和子网掩码** |
| `pcap_datalink()` | 返回**链路层类型**（以太网、IEEE 802.11 等） |
| `pcap_open_offline()` | 打开存盘文件，**读取**离线数据包 |
| `pcap_dump_open()` | 打开存盘文件，准备**写入**捕获的数据包 |
| `pcap_dump()` | 将分组输出到已打开的存盘文件 |
| `pcap_dispatch()` | 处理最多 `cnt` 个包；`cnt=0` 处理所有，`cnt=-1` 一次读一个缓冲区 |
| `pcap_next()` | 获取 **1 个**数据包后立即返回 |

### 五、抓包函数对比

| 函数 | 抓多少 | 读取方式 | 超时时 | 处理方式 |
|---|---|---|---|---|
| `pcap_loop()` | 抓满 cnt 个才返回；cnt < 0（-1）则一直抓 | 反复读缓冲区 | **不返回**，继续等 | 回调函数 |
| `pcap_dispatch()` | **最多** cnt 个；cnt = 0 或 -1 处理当前缓冲区内全部包 | **只读一次缓冲区**，处理这一批后返回 | **返回** | 回调函数 |
| `pcap_next()` | 1 个 | 取一个包 | 超时返回 NULL | **无回调**，直接返回指向包数据的指针（下次调用会被覆盖） |

**按缓冲区读取：** 内核先把收到的包存入缓冲区，`pcap_dispatch` 一次读出当前缓冲区里已有的所有包（最多处理 cnt 个）就返回，不会一直等；`pcap_loop` 则反复读，直到抓够 cnt 个。

**怎么选：**
- 一直抓、用回调处理 → `pcap_loop`
- 需要定期回到主循环做别的事（可超时返回）→ `pcap_dispatch`
- 只想取一个包，不用回调 → `pcap_next`