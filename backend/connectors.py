"""Administrator-provisioned snapshots. Clients may only choose an opaque ID."""
import json
import os
import re
import sqlite3
import time
from pathlib import Path
from threading import Timer

import duckdb
from fastapi import APIRouter, HTTPException, Request, Response

router = APIRouter()


def catalog(owner):
    path = os.getenv('DASHGEN_SOURCES')
    if not path:
        return {}
    entries = json.loads(Path(path).read_text(encoding='utf-8-sig'))
    return {key: spec for key, spec in entries.items() if spec['workspace'] == owner}


def database_snapshot(spec):
    path = Path(spec['path']).resolve(strict=True)
    table = spec['table']
    if not re.fullmatch('[a-zA-Z_][a-zA-Z_0-9]*',table):
        raise ValueError()
    query = f'SELECT * FROM "{table}" LIMIT 200001'
    if spec['type']=='sqlite':
        con=sqlite3.connect(path.as_uri()+'?mode=ro',uri=True,timeout=3)
        con.execute('PRAGMA trusted_schema=OFF')
        con.execute('PRAGMA query_only=ON')
        deadline=time.monotonic()+8
        con.set_progress_handler(lambda: time.monotonic()>deadline,10000)
    elif spec['type']=='duckdb':
        con=duckdb.connect(str(path),read_only=True,config={'threads':1,'memory_limit':'256MB','enable_external_access':False})
    else:
        raise ValueError()
    timer=Timer(8,con.interrupt)
    timer.start()
    try:
        cursor=con.execute(query)
        keys=[field[0] for field in cursor.description]
        if len(keys)>100 or len(set(keys))!=len(keys):
            raise ValueError()
        out=bytearray(b'[')
        for index,row in enumerate(cursor.fetchall()):
            if index>=200000:raise ValueError()
            if index:out.extend(b',')
            out.extend(json.dumps(dict(zip(keys,row)),default=str,allow_nan=False).encode())
            if len(out)>14999999:raise ValueError()
        return bytes(out+b']')
    finally:
        timer.cancel()
        con.close()


@router.get('/sources')
def sources(req:Request):
    return [{'id':k,'type':v['type']} for k,v in catalog(req.state.owner).items()]


@router.get('/sources/{key}')
def source(req:Request,key:str):
    spec=catalog(req.state.owner).get(key)
    if not spec:raise HTTPException(404)
    try:
        return Response(database_snapshot(spec),media_type='application/json')
    except Exception:
        raise HTTPException(400,'Source unavailable or exceeds snapshot limits.')

