import duckdb,json,sys,urllib.request,concurrent.futures as cf
B='https://huggingface.co/datasets/Lichess/standard-chess-games/resolve/main/'
def ls(ym):
    r=urllib.request.urlopen(f'https://huggingface.co/api/datasets/Lichess/standard-chess-games/tree/main/data/year={ym[0]}/month={ym[1]:02d}?limit=1000',timeout=20)
    return [x['path'] for x in json.load(r) if x['type']=='file']
def q(p):
    try:
        c=duckdb.connect();c.execute("install httpfs;load httpfs;set threads=2;")
        return c.execute(f"""select Opening,case when a<1300 then 0 when a<1600 then 1 when a<1900 then 2 when a<2200 then 3 else 4 end b,count(*) n,sum(case Result when '1-0' then 1 when '0-1' then 0 else .5 end) s
        from (select Opening,Result,(WhiteElo+BlackElo)/2 a from read_parquet('{B+p}',file_row_number=true) where abs(WhiteElo-BlackElo)<=100 and (Event ilike '%rapid%' or Event ilike '%blitz%') and Opening is not null and file_row_number<250000) group by 1,2""").fetchall()
    except Exception as e: print('ERR',p,str(e)[:200],file=sys.stderr); return []
fs=[]
for ym in [(2025,3),(2025,9)]:
    try: l=ls(ym);print(ym,len(l));fs+=[l[len(l)*k//5] for k in range(5)]
    except Exception as e: print(ym,e)
T={}
with cf.ThreadPoolExecutor(5) as ex:
    for i,r in enumerate(ex.map(q,fs)):
        print(fs[i],sum(x[2] for x in r))
        for o,b,n,s in r:
            t=T.setdefault(f'{o}|{b}',[0,0]);t[0]+=n;t[1]+=float(s)
json.dump(T,open('tools/data/pop.json','w'));print(len(T),sum(v[0] for v in T.values()))
