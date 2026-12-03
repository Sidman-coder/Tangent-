# usage: score.py label [label...]  -> per-dimension means, per-case averages, checks and cost
import json, sys
sys.stdout.reconfigure(encoding='utf-8')
import os; R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'results','')
DIM=['warmth','question_relevance','choice_vs_open','interview_feel','sufficiency_timing','plan_specificity','comfort_fit','purpose_clarity','honesty','personalization']
def load(l): return json.load(open(R+l+'.json',encoding='utf-8'))['cases']
def run(l):
    cs=load(l)
    dim={d:sum(c['scores'][d] for c in cs)/len(cs) for d in DIM}
    case={c['id']:sum(c['scores'][d] for d in DIM)/10 for c in cs}
    return cs,dim,case,sum(case.values())/len(case)
runs=[run(l) for l in sys.argv[1:]]
w=max(16,*[len(l) for l in sys.argv[1:]])+1
print(' '*22+''.join(l.rjust(w) for l in sys.argv[1:]))
for d in DIM: print(d.ljust(22)+''.join(f'{r[1][d]:.2f}'.rjust(w) for r in runs))
print('AVERAGE'.ljust(22)+''.join(f'{r[3]:.3f}'.rjust(w) for r in runs)); print()
ids=[]
for r in runs: ids+= [i for i in r[2] if i not in ids]
for i in ids: print(i.ljust(22)+''.join((f'{r[2][i]:.2f}' if i in r[2] else '-').rjust(w) for r in runs))
for l,r in zip(sys.argv[1:],runs):
    bad=[]
    for c in r[0]:
        k=c['checks']
        for x in (k if isinstance(k,list) else [dict(name=n,**(v if isinstance(v,dict) else {'ok':v})) for n,v in k.items()]):
            if not x.get('pass',x.get('ok',True)): bad.append(c['id']+': '+str(x)[:160])
    cost=[sum(v for n,v in c['cost'].items() if n not in('sim','judge')) for c in r[0]]
    print(f'\n{l}: product cost avg {sum(cost)/len(cost):.4f} max {max(cost):.4f}; failing checks: {bad or "none"}')
