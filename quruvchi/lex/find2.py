from find import *
Q=[('nomsiz koʻcha','query'),('tor koʻcha berk koʻcha geografik obyekt','query'),('koʻchalarni toifalarga ajratish','query'),('koʻchalarni toifalash','query'),('geografik obyektlarni nomlash','query'),('nomsiz koʻchalarni nomlash','query'),('koʻchalarning nomlarini oʻzgartirish','query'),('geografik obyektlarning nomlari toʻgʻrisida','searchtitle'),('geografik obyekt','searchtitle'),('koʻchalar','searchtitle'),('kóshelerge at beriw','query'),('geografiyalıq obyektlerge','query'),('кўчаларга ном бериш','query'),('географик объектларга ном бериш','query')]
A=json.load(open('list.json'));n0=len(A)
with ThreadPoolExecutor(3) as p:
    for (q,k),r in zip(Q,p.map(lambda a:crawl(*a),Q)):
        for i,t in r.items():A.setdefault(i,[t,[]])[1].append(q)
json.dump(A,open('list2.json','w'),ensure_ascii=False);print('eski',n0,'yangi',len(A))
