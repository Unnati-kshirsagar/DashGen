import hashlib, os, secrets, sqlite3, time, re
from contextlib import contextmanager
from pathlib import Path
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
import pyotp
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
hasher=PasswordHasher()
from threading import Lock

router=APIRouter()
origin=os.getenv('APP_ORIGIN','http://127.0.0.1:3000').rstrip('/')
db_path=Path(__file__).with_name('dashgen.sqlite3')
secure=origin.startswith('https://')
cookie='__Host-dashgen' if secure else 'dashgen'
lock=Lock()
attempts={}

@contextmanager
def db():
    con=sqlite3.connect(db_path,timeout=10)
    con.row_factory=sqlite3.Row
    try:
        with con: yield con
    finally: con.close()

def init():
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT,email TEXT UNIQUE,password TEXT,role TEXT DEFAULT 'customer',otp TEXT,pending TEXT,verified INTEGER DEFAULT 0,admin INTEGER DEFAULT 0,disabled INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS orgs(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT,creator INTEGER);
        CREATE TABLE IF NOT EXISTS members(org INTEGER,user INTEGER,PRIMARY KEY(org,user));
        CREATE TABLE IF NOT EXISTS published(owner INTEGER,title TEXT,version INTEGER,design TEXT,PRIMARY KEY(owner,title));
        CREATE TABLE IF NOT EXISTS codes(hash TEXT PRIMARY KEY,owner INTEGER,kind TEXT,expires INTEGER);
        CREATE TABLE IF NOT EXISTS events(owner INTEGER,action TEXT,created INTEGER);
        CREATE TABLE IF NOT EXISTS favorites(owner INTEGER,title TEXT,PRIMARY KEY(owner,title));
        CREATE TABLE IF NOT EXISTS reviews(owner INTEGER,title TEXT,rating INTEGER,body TEXT,PRIMARY KEY(owner,title));
        CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY,owner INTEGER,body TEXT,reply TEXT DEFAULT '');
        CREATE TABLE IF NOT EXISTS templates(owner INTEGER,title TEXT,version INTEGER,design TEXT,PRIMARY KEY(owner,title,version));
        CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,owner INTEGER,expires INTEGER);
        CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,owner INTEGER,name TEXT,source BLOB,design TEXT,plan TEXT,created INTEGER,paid INTEGER DEFAULT 0);
        CREATE INDEX IF NOT EXISTS by_owner ON projects(owner);
        CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,owner INTEGER,project TEXT,amount INTEGER,status TEXT DEFAULT 'pending',created INTEGER,paid INTEGER DEFAULT 0);
        """)

def digest(token):return hashlib.sha256(token.encode()).hexdigest()

def valid_password(stored,password):
    try:
        return hasher.verify(stored,password)
    except VerificationError:
        return False

class Credentials(BaseModel):
    code:str=""
    email:str=Field(max_length=254)
    password:str=Field(min_length=12,max_length=128)

def authenticate(req):
    token=digest(req.cookies.get(cookie,''))
    with db() as c:
        row=c.execute('SELECT id,email,admin,role,verified,otp IS NOT NULL AS mfa FROM users JOIN sessions ON users.id=sessions.owner WHERE hash=? AND expires>? AND disabled=0',(token,time.time())).fetchone()
    if row:return dict(row)

def throttle(ip):
    with lock:
        now=time.monotonic()
        recent=[t for t in attempts.get(ip,[]) if t>now-60]
        if len(recent)>=12:raise HTTPException(429,'Too many attempts. Wait one minute.')
        attempts[ip]=recent+[now]

@router.post('/register')
def register_user(req:Request,form:Credentials):
    return enter(req,form,True)

@router.post('/login')
def login(req:Request,form:Credentials):
    return enter(req,form,False)

def enter(req,form,signup):
    from fastapi.responses import JSONResponse
    throttle(req.client.host)
    email=form.email.strip().lower()
    if not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',email):raise HTTPException(400,'Enter a valid email.')
    with db() as c:
        user=c.execute('SELECT * FROM users WHERE email=?',(email,)).fetchone()
        if signup:
            hashed=hasher.hash(form.password)
            try:c.execute('INSERT INTO users(email,password) VALUES(?,?)',(email,hashed))
            except sqlite3.IntegrityError:raise HTTPException(409,'Cannot create account. Try signing in.')
            user=c.execute('SELECT * FROM users WHERE email=?',(email,)).fetchone()
        elif not user or user['disabled'] or not valid_password(user['password'],form.password) or (user['otp'] and not pyotp.TOTP(user['otp']).verify(form.code)):
            raise HTTPException(401,'Invalid login or inactive account.')
        c.execute("INSERT INTO events VALUES(?,?,?)",(user["id"],"Registered" if signup else "Login",time.time()))
        token=secrets.token_urlsafe(32)
        c.execute('DELETE FROM sessions WHERE expires<=? OR hash=?',(time.time(),digest(req.cookies.get(cookie,''))))
        c.execute('INSERT INTO sessions VALUES(?,?,?)',(digest(token),user['id'],time.time()+28800))
    res=JSONResponse({'email':email,'admin':user['admin']})
    res.set_cookie(cookie,token,max_age=28800,secure=secure,httponly=True,samesite='strict')
    return res

@router.post('/logout')
def logout(req:Request):
    from fastapi.responses import JSONResponse
    with db() as c:c.execute('DELETE FROM sessions WHERE hash=?',(digest(req.cookies.get(cookie,'')),))
    res=JSONResponse({})
    res.delete_cookie(cookie,secure=secure,httponly=True,samesite='strict')
    return res

@router.get('/me')
def me(req:Request):return req.state.user

@router.get('/admin')
def admin(req:Request):
    if not req.state.user['admin']:raise HTTPException(403)
    with db() as c:
        return {'users':[dict(r) for r in c.execute('SELECT id,email,admin,role,disabled,(SELECT count(*) FROM projects WHERE owner=users.id) projects FROM users')],
        'orders':[dict(r) for r in c.execute('SELECT email,amount,paid,project FROM orders JOIN users ON owner=users.id ORDER BY orders.rowid DESC')]}

@router.post('/admin/{uid}/{disabled}')
def toggle(req:Request,uid:int,disabled:bool):
    if not req.state.user['admin']:raise HTTPException(403)
    with db() as c:
        if not c.execute('UPDATE users SET disabled=? WHERE id=? AND admin=0',(disabled,uid)).rowcount:raise HTTPException(400,'Only regular accounts can be changed.')
        if disabled:c.execute('DELETE FROM sessions WHERE owner=?',(uid,))
    return admin(req)

if __name__=='__main__':
    import getpass
    init()
    email=input('New admin email: ').strip().lower()
    pwd=getpass.getpass('Password (12-128 characters): ')
    form=Credentials(email=email,password=pwd)
    with db() as c:c.execute('INSERT INTO users(email,password,admin,role) VALUES(?,?,1,"super")',(email,hasher.hash(pwd)))
    print('Administrator created.')
