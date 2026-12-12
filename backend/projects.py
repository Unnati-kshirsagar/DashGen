import io, json, os, time, uuid, zipfile
from pathlib import Path
from typing import Literal

import re, subprocess
from rapidfuzz import fuzz
import pandas as pd
from fastapi import APIRouter, Request, HTTPException, UploadFile, Form
from pydantic import BaseModel, Field, ValidationError

from accounts import db
import payments

router = APIRouter()
price = int(os.getenv('PRICE_INR', '499')) * 100
if price <= 0:
    raise RuntimeError('PRICE_INR must be positive')


class Box(BaseModel,extra='forbid'):
    id:str=Field(pattern=r'^(chart|table|k[0-7])$')
    x:int=Field(ge=0,le=11)
    y:int=Field(ge=0,le=60)
    w:int=Field(ge=1,le=12)
    h:int=Field(ge=1,le=20)


from schemas import Plan
class Style(BaseModel,extra='forbid'):
    title: str = Field(min_length=1, max_length=80)
    theme: Literal['light','dark','emerald']
    schemaVersion:Literal[1]=1
    chart: Literal['bar','column','area','pie','line','donut','scatter','funnel','treemap','gauge','heatmap','waterfall','table']
    color:str=Field(default='#087f75',pattern='^#[a-fA-F0-9]{6}$')
    font:Literal['Arial','Georgia','Verdana']='Arial'
    description:str=Field(default='',max_length=300)
    layout:list['Box']=Field(default_factory=list,max_length=12)
class Page(Style):
    plan:Plan

class Design(Style):
    pages:list[Page]=Field(default_factory=list,max_length=5)
    calculation:Plan|None=None
    sheet:str=Field(default='',max_length=80)
    header:int=Field(default=0,ge=0,le=50)
    trim:bool=False
    deduplicate:bool=False
    category:str=Field(default='Custom',max_length=80)
    fields:list[str]=Field(default_factory=list,max_length=4)
    
    group: str = Field(default='', max_length=200)
    metrics: list[str] = Field(default_factory=list, max_length=3)

    def model_post_init(self, context):
        for plan in [self.calculation]+[p.plan for p in self.pages]:
            if plan and any(m.op not in ('sum','mean','count','distinct','min','max','median','difference','ratio','margin') for m in plan.metrics):
                raise ValueError('Unsupported template operation.')


def project(req, key):
    with db() as c:
        row = c.execute('SELECT * FROM projects WHERE owner=? AND id=?',
                        (req.state.owner, key)).fetchone()
    if not row:
        raise HTTPException(404,'Project not found.')
    return row


def parse(name, raw, design=None):
    header=design.header if design else 0
    sheets=[]
    if os.getenv('CLAMSCAN'):
        try:
            subprocess.run([os.environ['CLAMSCAN'],'--no-summary','-'],input=raw,timeout=30,check=True,capture_output=True)
        except (OSError,subprocess.SubprocessError):
            raise HTTPException(400,'Malware scan failed or unsafe file detected.')
    try:
        if name.lower().endswith('.csv'):
            df = pd.read_csv(io.BytesIO(raw), header=header,nrows=200001)
        elif name.lower().endswith('.xlsx'):
            with zipfile.ZipFile(io.BytesIO(raw)) as z:
                if len(z.infolist())>2000 or sum(i.file_size for i in z.infolist())>80000000:
                    raise ValueError()
                if any(n.lower().endswith(('.bin','.exe','.vbs')) for n in z.namelist()):raise ValueError()
            with pd.ExcelFile(io.BytesIO(raw),engine='openpyxl') as book:
                sheets=book.sheet_names
                df=book.parse((design.sheet if design else '') or 0,header=header,nrows=200001)
        elif name.lower().endswith('.json'):
            records=json.loads(raw)
            if not isinstance(records,list) or any(not isinstance(r,dict) or any(isinstance(v,(list,dict)) for v in r.values()) for r in records):raise ValueError()
            df=pd.DataFrame(records)
        elif name.lower().endswith('.parquet'):
            import duckdb
            import tempfile
            with tempfile.TemporaryDirectory() as tmp, duckdb.connect(config={'threads':1,'memory_limit':'256MB'}) as con:
                path=Path(tmp)/'source.parquet'
                path.write_bytes(raw)
                con.execute('SET allowed_paths = ?',[[str(path)]])
                con.execute('SET enable_external_access = false')
                df=con.read_parquet(str(path)).limit(200001).df()
        else:
            raise ValueError()
    except Exception:
        raise HTTPException(400,'Cannot parse file. Check format, header, sheet and expanded size.')
    df.columns = [str(c) for c in df.columns]
    if df.empty or len(df)>200000 or len(df.columns)>100 or not df.columns.is_unique:
        raise HTTPException(400,'Use 1 to 200,000 rows and up to 100 distinct columns.')
    df.attrs['sheets']=sheets
    if design and design.trim:
        for k in df.select_dtypes(include=['object']):
            df[k]=df[k].map(lambda v:v.strip() if isinstance(v,str) else v)
    if design and design.deduplicate:df=df.drop_duplicates()
    return df


def frame(req,key):
    row = project(req,key)
    return parse(row['name'],row['source'],Design.model_validate_json(row['design']))


@router.post('/upload')
def upload(req:Request, design:str=Form(...), file:UploadFile|None=None):
    try:
        template = Design.model_validate_json(design)
    except ValidationError:
        raise HTTPException(400,'Invalid template. Use the example JSON format.')
    name = file.filename if file else 'sample.csv'
    raw = file.file.read(15000001) if file else Path(__file__).with_name(name).read_bytes()
    if len(raw)>15000000:
        raise HTTPException(413,'File exceeds 15 MB.')
    df = parse(name,raw,template)
    numbers = [k for k in df if pd.api.types.is_numeric_dtype(df[k])]
    if any(k not in numbers for k in template.metrics) or (template.group and template.group not in df):
        raise HTTPException(400,'Template fields must match the file. Metrics need numeric columns.')
    groups = [k for k in df if k not in numbers and df[k].nunique()<=500]
    group = template.group or next((k for k in groups if k.lower() in
        (('date','month','year') if template.chart=='line' else ('region','category','product'))),next(iter(groups),''))
    metrics = [{'label':('Total '+k)[:100],'column':k,'op':'sum'} for k in template.metrics or numbers[:3]]
    plan = dict(title=template.title,group=group,metrics=metrics or [dict(label='Records',op='count')])
    if template.calculation or template.pages:
        from main import execute
        if template.calculation:
            plan=template.calculation.model_dump()
            execute(df,template.calculation)
        for page in template.pages:
            execute(df,page.plan)
    if plan.get('group') and df[plan['group']].nunique()>2000:
        raise HTTPException(400,'Choose a grouping field with fewer distinct values.')
    key = uuid.uuid4().hex
    uid = req.state.owner
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        if c.execute('SELECT count(*) FROM projects WHERE owner=?',(uid,)).fetchone()[0]>=30:
            raise HTTPException(409,'30 project limit reached. Delete an unused project.')
        c.execute('INSERT INTO projects VALUES(?,?,?,?,?,?,?,0)',
                  (key,uid,name,raw,template.model_dump_json(),json.dumps(plan),int(time.time())))
    return {'id':key}


@router.get('/projects')
def projects(req:Request):
    with db() as c:
        rows=c.execute('SELECT id,name,design,plan,created,paid FROM projects WHERE owner=? ORDER BY rowid DESC',
                       (req.state.owner,)).fetchall()
        return {'price':price//100,'configured':payments.provider.available(),
                'items':[dict(id=r['id'],name=r['name'],design=json.loads(r['design']),
                              title=json.loads(r['plan'])['title'],created=r['created'],paid=r['paid']) for r in rows]}


@router.delete('/projects/{key}')
def remove(req:Request,key:str):
    project(req,key)
    with db() as c:
        c.execute('DELETE FROM projects WHERE owner=? AND id=?',(req.state.owner,key))
    return {}


@router.post('/orders/{key}')
def create_order(req:Request,key:str):
    if not payments.provider.available():raise HTTPException(503,'Checkout disabled.')
    uid=req.state.owner
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        row=c.execute('SELECT paid FROM projects WHERE id=? AND owner=?',(key,uid)).fetchone()
        if not row:raise HTTPException(404)
        if row['paid']:raise HTTPException(409,'Already unlocked.')
        order=c.execute("SELECT * FROM orders WHERE project=? AND status='pending'",(key,)).fetchone()
        if order:return payments.provider.checkout(payments.Order(order['id'],uid,key,order['amount']))
        oid=uuid.uuid4().hex
        c.execute("INSERT INTO orders VALUES(?,?,?,?,'pending',?,0)",(oid,uid,key,price,time.time()))
        return payments.provider.checkout(payments.Order(oid,uid,key,price))


@router.post('/simulate/{oid}/{outcome}')
def pay(req:Request,oid:str,outcome:str):
    if not isinstance(payments.provider,payments.LocalSimulator):raise HTTPException(404)
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        row=c.execute('SELECT * FROM orders WHERE id=? AND owner=?',(oid,req.state.owner)).fetchone()
        if not row:raise HTTPException(404)
        status=payments.provider.verify(payments.Order(oid,row['owner'],row['project'],row['amount']),outcome)
        if row['status']!='pending':
            if row['status']==status:return {'status':status}
            raise HTTPException(409)
        paid=payments.provider.entitled(status)
        c.execute('UPDATE orders SET status=?,paid=? WHERE id=?',(status,paid,oid))
        if paid and not c.execute('UPDATE projects SET paid=1 WHERE id=? AND owner=?',(row['project'],row['owner'])).rowcount:
            raise HTTPException(404)
    return {'status':status}


@router.post('/templates')
def save_template(req:Request,design:Design):
    uid=req.state.user['id']
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        version=c.execute('SELECT count(*)+1 FROM templates WHERE title=? AND owner=?',(design.title,uid)).fetchone()[0]
        c.execute('INSERT INTO templates VALUES(?,?,?,?)',(uid,design.title,version,design.model_dump_json()))
    return {'version':version}


def norm(s):return re.sub('[^a-z0-9]','',s.lower())


@router.post('/inspect')
def inspect(design:str=Form(...),file:UploadFile=...):
    try:template=Design.model_validate_json(design)
    except ValidationError:raise HTTPException(400,'Invalid template.')
    raw=file.file.read(15000001)
    if len(raw)>15000000:raise HTTPException(413)
    df=parse(file.filename,raw,template)
    aliases=[{'revenue','sales','salesamount'},{'customer','customername'},{'date','invoicedate'},{'netprofit','profit'}]
    matches=[]
    for i,field in enumerate(template.fields):
        names=next((a for a in aliases if norm(field) in a),{norm(field)})
        candidates=[(max(fuzz.ratio(norm(k),n) for n in names),k) for k in df if i==0 or pd.api.types.is_numeric_dtype(df[k])]
        score,k=max(candidates,default=(0,''))
        matches.append(dict(field=field,column=k,score=round(score)))
    duplicates=int(df.duplicated().sum())
    missing=int(df.isna().sum().sum())
    return dict(rows=len(df),duplicates=duplicates,missing=missing,score=round(100*(1-missing/df.size)*(1-duplicates/len(df))),
                columns=[dict(name=k,numeric=bool(pd.api.types.is_numeric_dtype(df[k]))) for k in df],
                sheets=df.attrs['sheets'],matches=matches)

@router.post('/publish')
def publish(req:Request,design:Design):
    user=req.state.user
    if not user['admin'] and user['role']!='creator':raise HTTPException(403)
    result=save_template(req,design)
    with db() as c:
        c.execute('INSERT OR REPLACE INTO published VALUES(?,?,?,?)',
                  (user['id'],design.title,result['version'],design.model_dump_json()))
    return result

@router.get('/published')
def published():
    with db() as c:
        return [dict(json.loads(r['design']),version=r['version']) for r in c.execute(
            'SELECT design,version FROM published JOIN users ON owner=users.id WHERE disabled=0 AND (admin=1 OR role="creator")')]
