# RiffleTrace

[Open RiffleTrace · 在线体验](https://loaff123.github.io/riffletrace/)

At 20 m³/s the example channel has **four depths at a specific energy of 1.785 m**. A 30-interval search finds just one of its two energy minima. RiffleTrace finds the turning points on both sides of the floodplain, shows each matching water level, and calculates the range of flows with competing minima.

## Explore a section

Select **Floodplain bench** and click each of the four depths. At the 1.5 m bench the surface widens suddenly. Inspect that depth to see both one-sided Froude numbers. Try 14.283 and 14.284 m³/s to see the second minimum appear. Select **High banks** to see a case where the scan misses the lowest energy. Both are constructed examples.

**Flume** uses dimensions from the UK Flood Channel Facility, Series 01, with idealised outer walls and illustrative flow and energy. **Shoal** pools disconnected wet areas to expose a modelling limitation. [Methods, data sources and measured performance](REPORT.md).

Use **Edit JSON** to enter a profile. **Report** downloads the full calculation. Reopening it in the editor recalculates from the input. All processing is local to the tab. Reloading clears edits. The energy graph clips its vertical range to show detail. The lists and JSON retain all solutions, even when markers overlap.

## Run offline

Use Node 24.22.3. No runtime dependencies. Run the laboratory geometry in one command.

```sh
node cli.mjs --flume
```

The two interior minima occur at depths of about 0.11865033 and 0.15966890 m. For the default case, verification and local web interface, run

```sh
node cli.mjs bench.json > report.json
node cli.mjs --verify report.json
python3 -m http.server 8765 --bind 127.0.0.1
```

Open http://127.0.0.1:8765/ in a modern browser. For a tangent test, save this as rectangle.json and run `node cli.mjs rectangle.json`. Expect one equal-energy solution at 1.09 m.

```json
{"points":[[0,2],[0,0],[10,0],[10,2]],"q":35.643,"energy":1.635}
```

Use 3–514 points in increasing station order, each a pair of metres [station, elevation]. Vertical faces are allowed. Start at station zero with the lowest bed elevation set to zero. Both banks must be positive. No repeated neighbours or vertical reversals. Station ≤ 10,000 m, elevation ≤ 100 m, 0 < q ≤ 100,000 m³/s and 0 < energy ≤ 1,000 m. Inputs support up to three decimals. Flow windows include both ends on that grid. The depth probe is independent of input precision.

**Educational model only.** Hydrostatic pressure, one stage and uniform velocity across the entire section (α = 1). A lower bank truncates the domain. A mathematical energy minimum alone cannot establish the actual stage, flooding extent or safe capacity. Use appropriate field data and hydraulic modelling for engineering decisions.

## Reproduce

```sh
sh tests/run.sh
npm ci --ignore-scripts --no-audit --no-fund
BENCH=1 BROWSER=1 sh tests/run.sh
```

The first line uses Node and Python 3.12 standard libraries only. The full run adds the locked test tools and system Chromium (set CHROMIUM to override /usr/bin/chromium). Linux x64 was tested. See [acceptance criteria](ACCEPTANCE.md), [reference runs](evidence/) and [MIT licence](LICENSE).

## 简体中文

在默认的双侧滩地断面上，流量为 20 m³/s、比能为 1.785 米时，有 **4 个等能水深**。把水深范围等分成 30 段再细化，只找到两个比能极小值中的一个。RiffleTrace 按断面高程分段求解，显示每个解对应的水位，并计算出现多个极小值的流量区间。

点击“中文”，选择任一等能水深。查看水深 1.5 米处滩面上下的弗劳德数，再把流量从 14.283 改为 14.284 m³/s，观察第二个极小值出现。“高岸反例”展示粗扫漏掉全局最低点的情形。两者均为构造案例。“量水槽”采用英国 FCF 01 系列的断面尺寸，外墙为理想化设定，流量和比能是演示值。“浅滩”展示合并多个水池的模型局限。

运行 `node cli.mjs --flume` 可离线复现实验槽几何案例，极小值水深约为 0.11865033 和 0.15966890 米。网页启动和完整测试命令见上方。点击“编辑 JSON”可粘贴上面的矩形输入，唯一等能水深为 1.09 米。报告可下载并重导，导入只取输入参数重新计算。验证全部字段用 `node cli.mjs --verify report.json`。刷新前请保存报告。

断面为 3 至 514 个按横距非降序排列的 [横距, 高程] 米制点，允许竖壁。横距从 0 开始，上限 10000 米。最低高程为 0，最高不超过 100 米，两端岸顶为正。相邻点不能重复或沿竖壁折返。流量和目标比能均为正数，上限分别为 100000 m³/s 和 1000 米。输入最多三位小数。流量区间按 0.001 m³/s 步长计算，包含两端。比能图会截取纵轴显示细节，完整解见列表和报告。

**仅供教学。** 模型假定静水压力、统一水位与均匀流速，计算到较低岸顶为止。实际水位还受边界条件、糙率、能量损失及回水影响。计算结果不能直接用于防洪或工程安全判断。
