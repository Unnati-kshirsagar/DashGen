import time, secrets, smtplib, pyotp
from email.message import EmailMessage
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from accounts import db, digest, valid_password, hasher, throttle, cookie

router=APIRouter()

class Change(BaseModel):
    value:str=Field(default='',max_length=2000)
    code:str=Field(default='',max_length=128)

@router.post('/security/{action}')
def security(req:Request,action:str,data:Change):
    throttle(req.client.host)
    uid=req.state.user['id'] if req.state.user else None
    with db() as c:
        if action in ('forgot','verify'):
            user=c.execute('SELECT * FROM users WHERE email=?',(data.value.strip().lower(),)).fetchone()
            if user and (action=='forgot' or uid==user['id']):
                token=secrets.token_urlsafe(32)
                c.execute('DELETE FROM codes WHERE owner=? AND kind=?',(user['id'],action))
                c.execute('INSERT INTO codes VALUES(?,?,?,?)',(digest(token),user['id'],action,time.time()+900))
                msg=EmailMessage()
                msg['From']='account@dashgen.local'
                msg['To']=user['email']
                msg['Subject']='DashGen '+action
                msg.set_content('One-time code valid for 15 minutes: '+token)
                try:
                    with smtplib.SMTP('127.0.0.1',1025,timeout=4) as smtp:smtp.send_message(msg)
                except OSError:
                    raise HTTPException(503,'Start a local SMTP inbox on port 1025.')
            return {'message':'Check your local email inbox for a code.'}
        if action in ('reset','confirm'):
            row=c.execute('DELETE FROM codes WHERE hash=? AND expires>? AND kind=? RETURNING owner',
                          (digest(data.code),time.time(),'forgot' if action=='reset' else 'verify')).fetchone()
            if not row:raise HTTPException(400,'Invalid or expired code.')
            if action=='reset':
                if not 12<=len(data.value)<=128:raise HTTPException(400,'Use 12 to 128 characters.')
                c.execute('UPDATE users SET password=? WHERE id=?',(hasher.hash(data.value),row[0]))
                c.execute('DELETE FROM sessions WHERE owner=?',(row[0],))
            elif uid==row[0]:c.execute('UPDATE users SET verified=1 WHERE id=?',(uid,))
            else:raise HTTPException(403)
            return {'message':'Account updated.'}
        user=c.execute('SELECT * FROM users WHERE id=?',(uid,)).fetchone()
        if not valid_password(user['password'],data.value):raise HTTPException(403,'Check your password.')
        if user['otp'] and not pyotp.TOTP(user['otp']).verify(data.code):raise HTTPException(403,'MFA code required.')
        if action=='setup' and not user['otp']:
            secret=pyotp.random_base32()
            c.execute('UPDATE users SET pending=? WHERE id=?',(secret,uid))
            return {'message':'Enter this key in your authenticator, then confirm: '+secret}
        if action=='enable' and user['pending'] and pyotp.TOTP(user['pending']).verify(data.code):
            c.execute('UPDATE users SET otp=pending,pending=NULL WHERE id=?',(uid,))
        elif action=='disable' and user['otp']:
            c.execute('UPDATE users SET otp=NULL WHERE id=?',(uid,))
        elif action=='delete' and not user['admin']:
            if c.execute('SELECT 1 FROM orgs WHERE creator=?',(uid,)).fetchone():raise HTTPException(409,'Delete owned organizations first.')
            c.execute('DELETE FROM members WHERE user=?',(uid,))
            for table in ('published','sessions','events','orders','favorites','tickets','projects','reviews','codes','templates'):
                c.execute('DELETE FROM '+table+' WHERE owner=?',(uid,))
            c.execute('DELETE FROM users WHERE id=?',(uid,))
        else:raise HTTPException(400,'Check action and authenticator code.')
        c.execute('DELETE FROM sessions WHERE owner=? AND hash!=?',(uid,digest(req.cookies.get(cookie,''))))
    return {'message':'Security settings updated.'}

@router.get('/activity')
def activity(req:Request):
    with db() as c:
        return {table:[dict(r) for r in c.execute('SELECT * FROM '+table+' WHERE owner=? ORDER BY rowid DESC',(req.state.owner if table in ('orders','events') else req.state.user['id'],))]
                for table in ('events','favorites','orders','tickets','templates')}

@router.get('/reviews')
def reviews():
    with db() as c:
        return [dict(r) for r in c.execute('SELECT title,rating,body FROM reviews ORDER BY rowid DESC')]

@router.post('/portal/{action}')
def change(req:Request,action:str,data:Change):
    user=req.state.user
    uid=user['id']
    with db() as c:
        if action=='favorite':
            if not c.execute('DELETE FROM favorites WHERE owner=? AND title=?',(uid,data.value)).rowcount:
                c.execute('INSERT INTO favorites VALUES(?,?)',(uid,data.value))
        elif action=='ticket':
            c.execute('INSERT INTO tickets(owner,body) VALUES(?,?)',(uid,data.value))
        elif action=='review' and data.code[:1] in list('12345'):
            c.execute('INSERT OR REPLACE INTO reviews VALUES(?,?,?,?)',(uid,data.code[1:],int(data.code[0]),data.value))
        elif action=='reply' and (user['admin'] or user['role']=='support'):
            c.execute('UPDATE tickets SET reply=? WHERE id=?',(data.value,data.code))
        elif action=='role' and user['role']=='super' and data.value in ('admin','customer','creator','support','finance'):
            c.execute("UPDATE users SET role=?,admin=? WHERE id=? AND role!='super'",(data.value,data.value=='admin',data.code))
        else:raise HTTPException(403)
    return {}

@router.get('/staff')
def staff(req:Request):
    user=req.state.user
    if not user['admin'] and user['role'] not in ('support','finance'):raise HTTPException(403)
    with db() as c:
        return {'tickets':[dict(r) for r in c.execute('SELECT * FROM tickets')] if user['role']!='finance' else [],
                'orders':[dict(r) for r in c.execute('SELECT * FROM orders')] if user['role']!='support' else []}

@router.get('/organizations')
def organizations(req:Request):
    uid=req.state.user['id']
    with db() as c:
        rows=c.execute('SELECT id,name,creator FROM orgs JOIN members ON id=org WHERE user=?',(uid,)).fetchall()
        return [dict(r,members=[dict(m) for m in c.execute('SELECT id,email FROM members JOIN users ON user=id WHERE org=?',(r['id'],))] if r['creator']==uid else []) for r in rows]

@router.post('/organizations/{action}')
def manage(req:Request,action:str,data:Change):
    uid=req.state.user['id']
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        if action=='create' and 1<=len(data.value.strip())<=80:
            oid=c.execute('INSERT INTO orgs(name,creator) VALUES(?,?)',(data.value,uid)).lastrowid
            c.execute('INSERT INTO members VALUES(?,?)',(oid,uid))
        else:
            row=c.execute('SELECT * FROM orgs WHERE id=? AND creator=?',(data.code,uid)).fetchone()
            if not row:raise HTTPException(403)
            oid=row['id']
            if action=='delete':
                for table in ('orders','projects','events'):
                    c.execute('DELETE FROM '+table+' WHERE owner=?',(-oid,))
                c.execute('DELETE FROM members WHERE org=?',(oid,))
                c.execute('DELETE FROM orgs WHERE id=?',(oid,))
            elif action=='add':
                member=c.execute('SELECT id FROM users WHERE email=? AND verified=1 AND disabled=0',(data.value.lower().strip(),)).fetchone()
                if not member:raise HTTPException(400,'Use an existing verified account.')
                c.execute('INSERT OR IGNORE INTO members VALUES(?,?)',(oid,member['id']))
            elif action=='remove':
                c.execute('DELETE FROM members WHERE org=? AND user=? AND user!=?',(oid,data.value,uid))
            else:raise HTTPException(400)
    return {}

