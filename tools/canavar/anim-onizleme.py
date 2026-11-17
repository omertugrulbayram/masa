import sys, glob, base64, json, os
d, out = sys.argv[1], sys.argv[2]
data = {}
for m in ("m04","m10"):
    data[m] = {}
    for a in ("idle","jump","wave","sleep"):
        fs = sorted(glob.glob(f"{d}/{m}_{a}_[0-9]*.png"), key=lambda p:int(p.rsplit('_',1)[1][:-4]))
        if fs: data[m][a] = ["data:image/png;base64,"+base64.b64encode(open(f,'rb').read()).decode() for f in fs]
tpl = open(f"{os.path.dirname(out)}/tpl.html", encoding="utf-8").read()
open(out,"w",encoding="utf-8").write(tpl.replace("/*DATA*/{}", json.dumps(data)))
print({m:{a:len(v) for a,v in x.items()} for m,x in data.items()})
