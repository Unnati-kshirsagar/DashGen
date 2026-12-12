import io,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from openpyxl import load_workbook
import accounts,main,projects

class Portal(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        switch=patch.object(accounts,'db_path',Path(folder.name)/'test.db')
        switch.start()
        self.addCleanup(switch.stop)
        accounts.init()
        accounts.attempts.clear()
        self.a=self.client('one')
        self.b=self.client('two')
        self.design=dict(title='Sales',theme='light',chart='bar',fields=['Region','Sales Amount'])
        self.form={'design':json.dumps(self.design)}
        self.files={'file':('data.csv',b'Region,Revenue\nA,5\nB,10')}
        self.key=self.a.post('/upload',data=self.form,files=self.files).json()['id']

    def client(self,name):
        c=TestClient(main.app,headers={'X-Dashgen':'1'})
        result=c.post('/register',json=dict(email=name+'@test.local',password='a safe test phrase'))
        self.assertEqual(result.status_code,200,result.text)
        return c

    def test_isolation(self):
        self.assertEqual(self.b.get('/admin').status_code,403)
        for prefix in ('/projects/','/export/','/values/'):
            self.assertEqual(self.b.get(prefix+self.key+'?column=Region').status_code,404)
        self.assertEqual(self.b.delete('/projects/'+self.key).status_code,404)
        self.assertEqual(self.a.get('/me',headers={'Origin':'https://example.org'}).status_code,403)
        self.a.post('/logout')
        self.assertEqual(self.a.get('/me').status_code,401)

    def test_purchase(self):
        path='/export/'+self.key
        self.assertEqual(self.a.get(path).status_code,402)
        for action in ('failed','cancelled','success'):
            order=self.a.post('/orders/'+self.key).json()
            payment='/simulate/'+order['id']+'/'+action
            self.assertEqual(self.b.post(payment).status_code,404)
            self.assertEqual(self.a.post(payment).status_code,200)
            self.assertEqual(self.a.post(payment).status_code,200)
            if action!='success':self.assertEqual(self.a.get(path).status_code,402)
        book=load_workbook(io.BytesIO(self.a.get(path).content))
        self.assertEqual(book['Overview']['B2'].value,15)
        self.assertEqual(len(book['Breakdown']._charts),1)
        with patch.dict('os.environ',PAYMENT_PROVIDER='disabled'):
            self.assertEqual(self.a.get(path).status_code,402)

    def test_mapping(self):
        r=self.a.post('/inspect',files=self.files,data=self.form)
        self.assertEqual(r.json()['matches'][1]['score'],100,r.text)
        data=self.a.get('/projects/'+self.key).json()
        self.assertEqual(data['result']['rows'],2)
        self.assertEqual(self.a.post('/save/'+self.key,json=data).status_code,200)
        self.assertEqual(self.a.post('/templates',json={**self.design,'script':'x'}).status_code,422)
        sample=self.a.post('/example',json=self.design)
        self.assertEqual(len(projects.parse('data.xlsx',sample.content)),6)

    def test_admin(self):
        with accounts.db() as c:c.execute("UPDATE users SET admin=1,role='super' WHERE id=1")
        self.assertEqual(self.a.post('/admin/2/true').status_code,200)
        self.assertEqual(self.b.get('/me').status_code,401)


    def test_organization(self):
        self.assertEqual(self.a.post('/organizations/create',json={'value':'Acme'}).status_code,200)
        h={'X-Organization':'1'}
        self.assertEqual(self.b.get('/projects',headers=h).status_code,403)
        self.assertEqual(self.a.get('/projects/'+self.key,headers=h).status_code,404)
        with accounts.db() as c:c.execute('UPDATE users SET verified=1 WHERE id=2')
        self.assertEqual(self.a.post('/organizations/add',json={'code':'1','value':'two@test.local'}).status_code,200)
        key=self.a.post('/upload',headers=h,data=self.form,files=self.files).json()['id']
        self.assertEqual(self.b.get('/projects/'+key,headers=h).status_code,200)
        self.assertEqual(self.b.get('/projects/'+key).status_code,404)
        self.a.post('/organizations/remove',json={'code':'1','value':'2'})
        self.assertEqual(self.b.get('/projects/'+key,headers=h).status_code,403)

    def test_publish(self):
        self.assertEqual(self.a.post('/publish',json=self.design).status_code,403)
        with accounts.db() as c:c.execute("UPDATE users SET role='creator' WHERE id=1")
        self.assertEqual(self.a.post('/publish',json=self.design).status_code,200)
        self.assertEqual(self.b.get('/published').json()[0]['title'],'Sales')


    def test_security(self):
        import pyotp
        import re
        pw='a safe test phrase'
        with patch('smtplib.SMTP') as smtp:
            for action,complete in [('verify','confirm'),('forgot','reset')]:
                self.a.post('/security/'+action,json={'value':'one@test.local'})
                msg=smtp.return_value.__enter__.return_value.send_message.call_args.args[0]
                token=msg.get_content().strip().split()[-1]
                payload={'value':pw,'code':token}
                self.assertEqual(self.a.post('/security/'+complete,json=payload).status_code,200)
                self.assertNotEqual(self.a.post('/security/'+complete,json=payload).status_code,200)
        self.assertEqual(self.a.get('/me').status_code,401)
        creds={'email':'one@test.local','password':pw}
        self.a.post('/login',json=creds)
        self.assertEqual(self.a.get('/me').json()['verified'],1)
        secret=self.a.post('/security/setup',json={'value':pw}).json()['message'].split()[-1]
        self.assertEqual(self.a.post('/security/enable',json={'value':pw,'code':pyotp.TOTP(secret).now()}).status_code,200)
        self.a.post('/logout')
        accounts.attempts.clear()
        self.assertEqual(self.a.post('/login',json=creds).status_code,401)
        self.assertEqual(self.a.post('/login',json={**creds,'code':pyotp.TOTP(secret).now()}).status_code,200)

    def test_pages_and_data(self):
        import duckdb,sqlite3,connectors
        item=self.a.get('/projects/'+self.key).json()
        page={**self.design,'plan':item['plan']}
        del page['fields']
        item['design']['pages']=[page]
        self.assertEqual(self.a.post('/save/'+self.key,json=item).status_code,200)
        self.assertEqual(len(self.a.get('/projects/'+self.key).json()['design']['pages']),1)
        with tempfile.TemporaryDirectory() as tmp:
            parquet=Path(tmp)/'report.parquet'
            duckdb.sql('select 4 as Sales').write_parquet(str(parquet))
            self.assertEqual(projects.parse('sample.parquet',parquet.read_bytes()).iloc[0,0],4)
            for kind,driver in [('sqlite',sqlite3),('duckdb',duckdb)]:
                path=str(Path(tmp)/kind)
                con=driver.connect(path)
                con.execute('CREATE TABLE test AS SELECT 5 AS value')
                con.commit()
                con.close()
                raw=connectors.database_snapshot(dict(path=path,type=kind,table='test'))
                self.assertEqual(projects.parse('data.json',raw).iloc[0,0],5)

    def test_malware_scan_fails_closed(self):
        with patch.dict('os.environ',CLAMSCAN='absent-scanner-executable'):
            self.assertEqual(self.a.post('/upload',data=self.form,files=self.files).status_code,400)

