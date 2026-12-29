"""Audit flow windows against independent fixed-flow Sturm solves."""
from oracle import fixtures, generated, reference, json, subprocess, Path, Counter

if not __debug__:
    raise RuntimeError('Assertions required')
designs = list(fixtures()) + list(generated())
raw = subprocess.check_output(['node','cli.mjs','--batch'],cwd=Path(__file__).resolve().parents[1],
                              input=json.dumps(designs).encode())
checks = Counter()
for data, result in zip(designs,json.loads(raw),strict=True):
    def audit(windows):
        probes = {1, 100_000_000, round(data['q']*1000)}
        edges = []
        end = 0
        for item in windows:
            a, b = (round(item[k]*1000) for k in ('lo','hi'))
            assert end < a <= b <= 100_000_000 and item['count'] >= 2
            probes.update((a-1,a,(a+b)//2,b,b+1,(a+end)//2))
            edges.append((a,b,item['count']))
            end = b
        for i in probes:
            if not 1 <= i <= 100_000_000:
                continue
            v = sum(k for a,b,k in edges if a<=i<=b)
            n = sum(row[2]=='min' for row in reference(dict(data,q=i/1000))[0])
            assert v == (n if n>=2 else 0), (data,i,n,v,edges)
            yield n
    checks.update(audit(result['windows']))
    if data['q']==20 and data['energy']==1.785:
        bad = [dict(result['windows'][0],lo=14.283)]
        try:
            list(audit(bad))
        except AssertionError:
            rejected=True
        else:
            raise AssertionError('Accepted wrong flow endpoint')
print(json.dumps(dict(designs=len(designs),probes=sum(checks.values()),histogram=checks,
                      shiftedBoundaryRejected=rejected),sort_keys=True))
