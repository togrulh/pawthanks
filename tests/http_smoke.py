import base64,json,sys,uuid,concurrent.futures
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
base=sys.argv[1].rstrip('/')
def call(path,data=None,expected=200):
 request=Request(base+path,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'})
 try:
  with urlopen(request,timeout=40) as r:status,body=r.status,r.read()
 except HTTPError as e:status,body=e.code,e.read()
 assert status==expected,(path,status,body[:300])
 try:return json.loads(body)
 except ValueError:return body
def token():return uuid.uuid4().hex
p={'request_key':token(),'title':'Public smoke test','beneficiary':'Fictional shelter','animal':'Pambiq','need':'Food','story':'Fictional demonstration. No real donations.','goal_azn':500,'photo_base64':base64.b64encode((Path(__file__).parents[1]/'public/sample.jpg').read_bytes()).decode()}
assert call('/health')['payments'] is False
c=call('/api/campaigns',p,201);cid=c['id'];assert c['supported_qepik']==0
assert call('/api/campaigns',p,201)['id']==cid
assert call('/api/campaign-operations/'+p['request_key'])['campaign']['id']==cid
call('/api/campaigns',{**p,'goal_azn':501},409)
assert call('/api/campaigns/'+cid+'/photo')[:2]==b'\xff\xd8'
failed={'request_key':token(),'donor':'Test nickname','amount_azn':37,'outcome':'failure'}
f=call('/api/campaigns/'+cid+'/support',failed)
call('/api/receipts/'+f['receipt_id'],expected=409)
assert call('/api/campaigns/'+cid)['supported_qepik']==0
success={**failed,'request_key':token(),'outcome':'success'}
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
 rows=list(pool.map(lambda _:call('/api/campaigns/'+cid+'/support',success),range(8)))
assert len({r['receipt_id'] for r in rows})==1
assert call('/api/campaigns/'+cid)['supported_qepik']==3700
assert call('/api/campaigns/'+cid)['support_count']==1
call('/api/campaigns/'+cid+'/support',{**success,'amount_azn':38},409)
r=call('/api/campaigns/'+cid+'/attempts/'+success['request_key']);assert r['id']==rows[0]['receipt_id'] and r['request_key']==success['request_key']
assert call('/api/receipts/'+r['id'])['amount_qepik']==3700
call('/api/campaigns/'+cid+'/support',{**success,'request_key':token(),'donor':'\ud800'},422)
call('/api/campaigns/'+cid+'/support',{**success,'request_key':token(),'amount_azn':1.5},422)
call('/api/campaigns',{**p,'request_key':token(),'photo_base64':'eA=='},422)
for path in ['/','/create','/c/'+cid,'/thanks/'+r['id']]:assert b'PawThanks' in call(path)
call('/local/campaigns.sqlite3',expected=404)
print(json.dumps({'status':'PASS','api_checks':21,'campaign_id':cid,'supported_qepik':3700,'support_count':1,'concurrent_replays':8}))
