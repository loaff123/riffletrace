# Competing minima in a compound channel

## Motivation and model

The US Army Corps of Engineers [critical depth reference](https://www.hec.usace.army.mil/confluence/rasdocs/ras1dtechref/latest/theoretical-basis-for-one-dimensional-and-two-dimensional-hydrodynamic-calculations/1d-steady-flow-water-surface-profiles/critical-depth-determination) describes multiple minima over wide floodplains and the risk of stopping at the first one. The practical teaching question is which other depths a search might miss, and how sensitive the answer is to discharge. RiffleTrace works on a single idealised section. Its comparison is an independent coarse search. No HEC-RAS executable or model was benchmarked.

The cross section is piecewise linear. At depth h above its lowest point integrate positive water thickness to obtain area A. Away from shelves its derivative T is the total surface width. With uniform velocity Q/A, hydrostatic pressure and g = 9.81 m/s²,

    E(h) = h + Q²/(2gA²)
    E'(h) = 1 − Q² T/(gA³) = 1 − Fr²

An energy minimum can occur where the slope crosses from negative to positive. A horizontal shelf can abruptly increase T and create a maximum without a stationary point. All wet pockets share the same stage and velocity in this model. Disconnected pools are flagged. Neither observed stages nor subchannel conveyances are inferred. The [USGS illustration of cross-section properties, figure 12](https://pubs.usgs.gov/twri/twri3-a15/pdf/twri_3-A15_a.pdf#page=20) shows why assuming a constant velocity-distribution coefficient deserves care.

**Flume.** The UK Flood Channel Facility Series 01 geometry is reconstructed from [Zeng, Wang and Huai, §3](https://pubs-en.cstam.org.cn/data/article/amm/preview/pdf/yysxhlx-e201008002.pdf#page=5) and the [FCF series comparison in §3.2](https://doi.org/10.1515/heem-2020-0004). The bed spans 1.5 m, the banks rise 0.15 m at 1:1 and the floodplains span 4.1 m each. The overall width is 10 m. Only these dimensions are used. The outer vertical walls to 0.35 m, flow 0.2 m³/s and target 0.18 m are modelling choices. Below the shelf, A = h(1.5+h). Above it, A = 0.2475 + 10(h−0.15). Tests check both expressions. Calculated depths at the chosen energy are 0.099487, 0.143153, 0.152456 and 0.169665 m. These are computations on a documented geometry, with no experimental validation of the uniform velocity assumption.

## Architecture

The browser and CLI import the same engine. The drawing uses direct segment integration with floating point coordinates. The solver sweeps sorted vertex elevations, accumulating exact width changes and width slopes using integer millimetres, mm³/s and a common denominator. Within each band transform depth to x in [0,1]. A is quadratic at most and T affine. Two separate polynomial searches isolate

    gA³ − Q²T = 0                        (degree ≤ 6)
    2g(h − target)A² + Q² = 0            (degree ≤ 5).

Bernstein coefficient sign variations bound the number of open-interval roots, counting multiplicity, with even excess. This follows by substituting x = u/(1+u), clearing the denominator and applying Descartes' rule. De Casteljau subdivision uses scaled integers. Exact midpoint hits are emitted once. A band endpoint belongs to the lower band for target hits. Turning points at knots use the signs immediately to the left and right, including cases with a one-sided zero. A non-reversing zero is labelled flat. No dry endpoint is admitted. The lower bank is a separate candidate only if approached downhill.

After 60 bisections, one variation isolates one simple root. For k greater than one, the interval must also isolate a root of the (k−1)-fold iterated polynomial gcd with the derivative. This proves a root of multiplicity at least k and exhausts the variation bound. If unresolved, or two depths in a result list cannot be distinguished, the calculation fails explicitly. Reported depths and energies are binary64 approximations. Lowest-energy candidates within 1e−12 times max(1, lowest energy in metres) are shown together. Strict JSON replay compares recomputed values and assumes compatible floating point behaviour. Zoom, probe depth and language are view settings, excluded from the report.

### Flow windows

One fixed section can be analysed over 100 million allowed flow values without repeating that search. In a band let m = T' ≥ 0 and W = gA³/T. The derivative of W has the sign of B = 3T² − mA. Since B' = 5mT ≥ 0, there is at most one increasing branch per band. A negative-to-positive energy slope crossing requires Q² to lie on that branch. If it starts inside the band, set C = 2mA₀ − T₀² using the lower-end values. At B = 0 we have T² = C/5 and A = 3C/(5m). Squaring W yields a rational threshold for Q⁴.

Integer comparisons and binary search give the first and last flow index for each branch. A rising crossing exactly at a continuous shared endpoint counts once when the next band starts rising. Jumps, tangencies without reversal and the limiting bank cannot add a minimum there. Sweep the index changes and keep intervals of multiplicity two or more. Only the 0.001 m³/s grid from 0.001 through 100000 is covered. Adjacent entries may have different counts.

Sorting costs O(n log n). Degrees, subdivision depth and flow-search bits are bounded. Big integer cost depends on the common denominator. Floating point evaluation of all reported events can take quadratic work in the vertex count. The browser computes synchronously. The 513-segment limit bounds the workload but provides no latency guarantee for other machines.

## Verification

[Independent tests](tests/oracle.py) clip each segment using Python fractions, recover area polynomials by three-point interpolation and count distinct roots using square-free Sturm chains. The reference bisects to less than 10⁻¹⁵ m. Depth comparisons require 10⁻⁷ m. On 24 fixed and 300 generated profiles (seed 60139) counts and classifications agreed, maximum depth discrepancy 1.43 × 10⁻¹⁴ m or less. These included a triple target root, two exactly tied minima, an interior minimum tied with the bank, one-sided zeros and six equal-energy depths. A separate [flow check](tests/windows.py) compared 2,679 probes, including window edges and neighbours, with fresh Sturm solutions. This is sampled verification of the interval derivation.

The checker rejects four omissions and a shifted flow endpoint. CLI replay rejects [a flume report missing one depth](tests/damaged.json) and six further mutations. Review found two corner cases, now regression tested. In a 1 mm slot nearly 10 km from the origin, subtracting floating point stations perturbed the area. Widths now subtract integral millimetres first. A rising curve ending just after a minimum could report the bank as tied by tolerance. Its incoming slope now disqualifies it.

### What the scan missed

The baseline samples 31 levels, treats dry energy as infinite and refines each strict interior sampled low by 76 ternary iterations between its neighbours. It assumes local unimodality and reports candidates. The full solver includes this comparison, the target roots and the flow windows. Both get identical inputs, one CPU process and the same heap cap. Neither time nor output content is equalised.

| Geometry | Interior minima | Scan candidates | Full ms | Scan ms |
|---|---:|---:|---:|---:|
| Default, 4.25 m banks | 2 | 1 | 2.6674 | 0.0954 |
| Same, 4 m banks | 2 | 2 | 1.6653 | 0.3517 |
| Flume | 2 | 2 | 1.1494 | 0.4431 |
| Shoal | 1 | 1 | 0.9186 | 0.2428 |
| High banks | 2 | 1 | 0.4608 | 0.0727 |
| 500 segments | 1 | 1 | 280.3603 | 6.1135 |
| 513 segments | 1 | 1 | 247.3258 | 5.9239 |

Seven timed runs after warm-up in alternating order, median milliseconds, peak process RSS 123.09 MiB. See [raw timings and failure inputs](evidence/performance.json) and [generators](tests/bench.mjs). Linux x64, AMD EPYC 9V74, Node 24.22.3 with 128 MiB old space. The full calculation was slower throughout.

The default example was selected to expose a miss. At flows from 0.1 to 60 in 0.1 m³/s steps, 138 of 600 runs had multiple minima. With 30, 60 and 120 intervals the scans failed to reproduce the full list within 10⁻⁶ m in 110, 45 and 39 runs respectively. All three found a lowest-energy depth in every run in this sweep. In a separate [constructed stress case](tests/high-banks.json), raising the banks to 10 m with Q = 21.9 m³/s yielded a different outcome. The scan reported 1.814897 m at depth 1.294730 m. The lower minimum is 1.803717 m at depth 1.600990 m. These frequencies describe these inputs alone.

Chromium 156.0.8078.79 ran the UI at widths 1280, 390 and 320 under /riffletrace/. The suite checks both languages, keyboard, reload, errors, downloads, reimport and resource bytes. Six axe scans per width found no violations. Mobile emulation and automated checks do not cover physical devices or screen-reader usability. Python 3.12.14 runs the reference tests. Playwright and playwright-core 1.62.1 (Apache-2.0), axe-core 4.11.0 (MPL-2.0) and optional macOS fsevents 2.3.2 (MIT) are development dependencies only. No third-party scripts, imagery or fonts are distributed with the static site.
