"""Independent depth check by exact rational interpolation and Sturm counts."""
from collections import Counter
from copy import deepcopy
from fractions import Fraction as F
from math import gcd, lcm, isfinite
import json
from pathlib import Path
from random import Random
import subprocess

SEED = 60139
TOL = 1e-7
G = F(981, 100)


# Coefficients are in ascending order. All rescaling in the Sturm chain
# preserves signs. The test does not use the engine's root search.
def trim(p):
    while p and p[-1] == 0:
        p.pop()
    return p


def add(*polys):
    p = [0] * max(map(len, polys))
    for poly in polys:
        for i, c in enumerate(poly):
            p[i] += c
    return trim(p)


def mul(p, q):
    out = [0] * (len(p) + len(q) - 1)
    for i, a in enumerate(p):
        for j, b in enumerate(q):
            out[i + j] += a * b
    return trim(out)


def derivative(p):
    return [i * c for i, c in enumerate(p) if i]


def divide(p, q):
    r = p.copy()
    quot = [0] * max(0, len(p) - len(q) + 1)
    while len(r) >= len(q):
        i = len(r) - len(q)
        c = F(r[-1], q[-1])
        quot[i] = c
        for j, b in enumerate(q):
            r[i + j] -= c * b
        trim(r)
    return quot, r


def primitive(p):
    denom = lcm(*(x.denominator for x in p))
    a = [int(x * denom) for x in p]
    d = gcd(*a)
    return [x // d for x in a]


def chain(p):
    seq = [p, derivative(p)]
    while True:
        _, rem = divide(seq[-2], seq[-1])
        if not rem:
            return seq
        seq.append(primitive([-x for x in rem]))


def value(p, x):
    result = 0
    for c in reversed(p):
        result = result * x + c
    return result


def sign(p, x):
    # Evaluate the sign of an integer polynomial at a fraction, clearing
    # denominators to avoid repeated rational reductions during bisection.
    top, bottom = x.numerator, x.denominator
    scale, s = 1, 0
    for c in reversed(p):
        s = top * s + scale * c
        scale *= bottom
    return (s > 0) - (s < 0)


def roots(p, a, b):
    """Distinct roots strictly inside (a,b), including multiple roots."""
    assert p
    for endpoint in (a, b):
        while value(p, endpoint) == 0:
            p, rem = divide(p, [-endpoint, 1])
            assert not rem
    if len(p) <= 1:
        return []
    seq = chain(primitive(p))
    if len(seq[-1]) > 1:
        # Exact square-free reduction makes variation at a root right-sided.
        reduced, rem = divide(p, seq[-1])
        assert not rem
        seq = chain(primitive(reduced))

    def changes(x):
        signs = [s for q in seq if (s := sign(q, x))]
        return sum(u != v for u, v in zip(signs, signs[1:]))

    def visit(lo, hi, left, right):
        if left == right:
            return []
        assert left > right
        mid = (lo + hi) / 2
        if left - right == 1 and hi - lo < F(1, 10**15):
            return [mid]
        center = changes(mid)
        return visit(lo, mid, left, center) + visit(mid, hi, center, right)

    return visit(a, b, changes(a), changes(b))


def wetted(points, h):
    total = 0
    for (a, u), (b, v) in zip(points, points[1:]):
        low, high = sorted((u, v))
        if h > low:
            if h >= high:
                total += (b - a) * (2*h - high - low) / 2
            else:
                total += (b - a) * (h - low)**2 / (2 * (high - low))
    return total


def reference(data):
    points = [(F(str(x)), F(str(z))) for x, z in data['points']]
    q2 = F(str(data['q']))**2
    target = F(str(data['energy']))
    limit = min(points[0][1], points[-1][1])
    knots = sorted({z for x, z in points if z <= limit})
    alt, turns = [], []
    prev = None
    pooled = False
    for lo, hi in zip(knots, knots[1:]):
        # Connected components of the sublevel set only change at knots.
        mid = (lo+hi)/2
        pooled |= sum(u >= mid > v for (_,u),(_,v) in zip(points, points[1:])) > 1
        # Interpolate A(h) from three direct, independent integrations.
        a, b, c = (wetted(points, h) for h in (lo, (lo+hi)/2, hi))
        x = [-lo/(hi-lo), 1/(hi-lo)]
        area = add([a], mul([4*b-c-3*a], x), mul([2*a+2*c-4*b], mul(x, x)))
        width = derivative(area)
        area2 = mul(area, area)
        f = add(mul([G], mul(area2, area)), mul([-q2], width))
        energy_poly = add(mul([-2*G*target, 2*G], area2), [q2])
        alt.extend(roots(energy_poly, lo, hi))
        if value(energy_poly, hi) == 0:
            alt.append(hi)

        def record(h, left, right, corner):
            kind = 'flat' if left == right else 'min' if left < right else 'max'
            head = h + q2/(2*G*value(area, h)**2)
            turns.append((float(h), float(head), kind, corner))

        places = [lo, *roots(f, lo, hi), hi]
        signs = [sign(primitive(f), (a+b)/2) for a, b in zip(places, places[1:])]
        assert 0 not in signs
        if prev:
            left, slope, top = prev
            if left != signs[0] or not slope or not value(f, lo):
                record(lo, left, signs[0], top != value(width, lo))
        for i, h in enumerate(places[1:-1]):
            record(h, signs[i], signs[i+1], False)
        prev = signs[-1], value(f, hi), value(width, hi)
    bank = float(limit + q2/(2*G*wetted(points, limit)**2))
    candidates = [(e, h) for h, e, kind, _ in turns if kind == 'min'] + [(bank, float(limit))]
    lowest = min(candidates)[0]
    best = [h for e, h in candidates if e == lowest]
    return turns, list(map(float, alt)), float(limit), best, pooled, len(knots)-1


def fixtures():
    def case(points, q, energy):
        return dict(points=points, q=q, energy=energy)
    for cap in (4, 1.09, 1):
        for e in (1.634, 1.635, 1.636):
            yield case([[0,cap],[0,0],[10,0],[10,cap]], 35.643, e)
    # Interior double root of E' and triple root of E - 94.83 at 75.21 m.
    profile = [[0,81.75],[10,68.67],[10,0],[15,0],[15,81.75]]
    for q in (7698.888, 7698.887, 7698.889):
        yield case(profile, q, 94.83)
    # Width jumps where exactly one derivative vanishes.
    for top, base in [(20,10),(80,20)]:
        yield case([[0,5],[0,1.09],[top-base,1.09],[top-base,0],[top,0],[top,5]],
                   35.643, 1.635)
    yield case([[0,1],[0,0],[10000,0],[10000,1]], 0.001, 0.5)
    yield case([[0,3],[5,0],[10,3]], 2.01, 2)
    yield case([[0,2],[0,0],[10,0],[10,1.09]], 35.643, 1.635)
    # Three minima, two corners, six alternate depths.
    yield case([[0,4],[0,1.624],[4900,1.624],[4900,1.261],[4990,1.261],
                [4990,0],[5000,0],[5000,4]], 35.643, 1.646)
    # Stationary at a continuous-width slope change.
    yield case([[0,4],[0,0],[10,0],[10,1.09],[14,4]], 35.643, 1.635)
    # Asymmetric terraces used in the browser demo.
    yield case([[0,4.25],[3,1.5],[12,1.5],[13.5,0],[17.5,0],[19,1.5],[30,1.5],[34,4.25]],
               20, 1.785)
    # A rectangle with r = 53.41, floodplain starts at 9r/7, upper width
    # 8 times the bottom. Two equal interior minima at the requested head.
    yield case([[0,90],[0,68.67],[70,68.67],[70,0],[80,0],[80,90]], 12225.549, 80.115)
    # Here one interior minimum ties the limiting bank.
    yield case([[0,5.995],[0,5.886],[250,5.886],[250,0],[260,0],[260,6]], 285.144, 6.54)
    # Documented geometry with ideal walls and illustrative hydraulic inputs.
    yield case([[0,.35],[0,.15],[4.1,.15],[4.25,0],[5.75,0],[5.9,.15],[10,.15],[10,.35]],
               .2, .18)
    yield case([[0,3],[2,1.2],[5,1.2],[6,0],[8,0],[10,1.5],[13,.85],[15,.85],[18,3]],
               8, 1.7)


def generated():
    rng = Random(SEED)
    for t in range(240):
        # Stepped sides, irregular beds, isolated basins, shoulders and walls.
        bank = rng.randint(4, 20)
        count = rng.randint(3, 10)
        if t % 4 == 0:
            z = [bank, 2, 2, 0, 0, 1, 1, 2, 2, bank]
        else:
            z = [bank, 0, *[rng.randint(0, bank*2)/2 for _ in range(count)], bank+1]
            if t % 4 == 1:
                z[1:-1] = sorted(z[1:-1])
            elif t % 4 == 2:
                rng.shuffle(z)
                z[0], z[-1], z[2] = bank, bank-1, 0
        x, points = 0, [[0,z[0]]]
        for i, (a,b) in enumerate(zip(z, z[1:])):
            if a == b or (t % 4 and i % 3 != 0):
                x += rng.randint(1, 100)/10
            points.append([round(x, 1), b])
        yield dict(points=points, q=rng.randint(1, 100000)/100,
                   energy=rng.randint(10, bank*1600)/1000)

    # Cases deliberately chosen near the transition to a wide floodplain.
    for _ in range(60):
        width = rng.randint(1, 20)
        ratio = rng.randint(8, 20)
        depth = rng.randint(60, 250) / 100
        shelf = round(depth * rng.uniform(1.15, 1.20), 3)
        points = [[0, 6], [0, shelf], [width*(ratio-1), shelf],
                  [width*(ratio-1), 0], [width*ratio, 0], [width*ratio, 6]]
        yield dict(points=points, q=round(width * (9.81*depth**3)**0.5, 3),
                   energy=round(depth*1.51, 3))


def check(data, report, expected):
    turns, alt, limit, best, pooled, bands = expected
    assert report['input'] == data
    assert report['limit'] == limit
    assert report['pooled'] is pooled and report['bands'] == bands
    assert len(turns) == len(report['turns'])
    errors = [0.]
    for actual, (depth, energy, kind, corner) in zip(report['turns'], turns, strict=True):
        assert actual['kind'] == kind and actual['corner'] is corner
        assert isfinite(actual['energy'])
        assert abs(actual['energy'] - energy) <= 1e-10 * max(1, energy)
        errors.append(abs(depth - actual['h']))
    for name, target in [('alternates', alt), ('best', best)]:
        assert len(report[name]) == len(target)
        errors.extend(abs(x-y) for x,y in zip(report[name],target,strict=True))
    assert all(isfinite(e) and e <= TOL for e in errors)
    return max(errors)


def main():
    if not __debug__:
        raise RuntimeError('Assertions required')
    fixed = list(fixtures())
    designs = fixed + list(generated())
    raw = subprocess.check_output(['node', 'cli.mjs', '--batch'],
                                  cwd=Path(__file__).resolve().parents[1],
                                  input=json.dumps(designs).encode())
    reports = json.loads(raw)
    maxerr, kinds, counts = 0, Counter(), Counter()
    for i, (data, report) in enumerate(zip(designs, reports, strict=True)):
        ref = reference(data)
        if i == 1:
            assert len(ref[1]) == 1 and abs(ref[1][0]-1.09) < 1e-12
        if i == 9:
            assert ref[0][-1][2] == 'flat' and abs(ref[1][-1]-75.21) < 1e-12
        if i == 17:
            assert len(ref[1]) == 6
        if i in (20,21):
            assert len(ref[3]) == 2
        try:
            maxerr = max(maxerr, check(data, report, ref))
        except AssertionError as e:
            raise AssertionError(f'case {i}: {data}, reference {ref}, output {report}') from e
        kinds.update(row[2] for row in ref[0])
        counts[len(ref[1])] += 1
    defects = [(1,'alternates'), (9,'turns'), (20,'best'), (21,'alternates')]
    for index, field in defects:
        bad = deepcopy(reports[index])
        bad[field].pop()
        try:
            check(designs[index], bad, reference(designs[index]))
        except AssertionError:
            continue
        raise AssertionError(f'Case {index} accepted after removing last {field} entry')
    print(json.dumps(dict(seed=SEED, fixed=len(fixed), generated=len(designs)-len(fixed),
                          turnCounts=kinds, alternateCountHistogram=counts,
                          maxDepthErrorM=maxerr, omissionsRejected=len(defects)),sort_keys=True))


if __name__ == '__main__':
    main()
