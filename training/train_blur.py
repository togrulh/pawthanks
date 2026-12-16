"""Fit on training rows, select a warning threshold on calibration rows, score test once.

Input data stays with authorized competition participants. No row-level output.
"""
import argparse,hashlib,json
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupShuffleSplit
from sklearn.metrics import roc_auc_score,average_precision_score,precision_recall_curve
from threadpoolctl import threadpool_limits

SEED=20261217
def sha(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def fit(train_csv,features,ids_csv,output):
 output=Path(output);output.mkdir(parents=True,exist_ok=True)
 frame=pd.read_csv(train_csv,usecols=['Id','Blur'])
 ids=pd.read_csv(ids_csv).iloc[:,0].astype(str)
 x=np.load(features,allow_pickle=False).astype(np.float64)
 assert x.shape==(9912,576) and np.isfinite(x).all()
 assert len(frame)==9912 and frame.Id.is_unique and frame[['Id','Blur']].notna().all().all()
 assert np.array_equal(ids,frame.Id.astype(str)) and set(frame.Blur.unique())=={0,1}
 y=frame.Blur.to_numpy(dtype=int)
 groups=np.array([hashlib.sha256(row.astype('<f2').tobytes()).hexdigest() for row in x])
 development,test=next(GroupShuffleSplit(n_splits=1,test_size=.2,random_state=SEED).split(x,y,groups))
 fit_sub,cal_sub=next(GroupShuffleSplit(n_splits=1,test_size=.25,random_state=SEED+1).split(x[development],y[development],groups[development]))
 train,calibration=development[fit_sub],development[cal_sub]
 assert len(set(train)&set(calibration))==len(set(train)&set(test))==len(set(calibration)&set(test))==0
 assert len(train)+len(calibration)+len(test)==len(y)
 assert not set(groups[train])&set(groups[test]) and not set(groups[calibration])&set(groups[test])
 estimator=make_pipeline(StandardScaler(),LogisticRegression(C=1,max_iter=1000,random_state=SEED))
 with threadpool_limits(limits=2):estimator.fit(x[train],y[train])
 calibration_scores=estimator.predict_proba(x[calibration])[:,1]
 precision,recall,thresholds=precision_recall_curve(y[calibration],calibration_scores)
 choices=[i for i,t in enumerate(thresholds) if precision[i]>=.5 and (calibration_scores>=t).sum()>=25]
 chosen=max(choices,key=lambda i:(recall[i],precision[i],thresholds[i])) if choices else None
 threshold=float(thresholds[chosen]) if chosen is not None else 1.000001
 # Freeze threshold before accessing the test prediction results.
 scaler,linear=estimator.steps[0][1],estimator.steps[1][1]
 w=linear.coef_[0]/scaler.scale_;bias=float(linear.intercept_[0]-w@scaler.mean_)
 head={'w':w.tolist(),'b':bias,'threshold':threshold,'calibrated':False,'task':'Experimental Blur flag prediction','fit_rows':len(train),'calibration_rows':len(calibration),'seed':SEED,'warning_threshold_qualified_on_calibration':bool(choices),'model':'Frozen MobileNetV3-small + StandardScaler/LogisticRegression C1','limitation':'Internal historical data validation; not independent human evaluation or fundraising prediction.'}
 (output/'blur_head.json').write_text(json.dumps(head,indent=2)+'\n',encoding='utf-8')
 def evaluate(rows):
  prob=estimator.predict_proba(x[rows])[:,1];export=1/(1+np.exp(-np.clip(x[rows]@w+bias,-40,40)))
  assert np.max(np.abs(prob-export))<1e-12
  warnings=prob>=threshold;labels=y[rows]
  tp=int((warnings&(labels==1)).sum());fp=int((warnings&(labels==0)).sum());fn=int((~warnings&(labels==1)).sum());tn=int((~warnings&(labels==0)).sum())
  n=tp+fp
  if n:
   z=1.959963984540054;p=tp/n;den=1+z*z/n;center=(p+z*z/(2*n))/den;half=z*np.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;interval=[float(center-half),float(center+half)]
  else:interval=None
  return {'rows':len(rows),'positives':int(labels.sum()),'prevalence':float(labels.mean()),'roc_auc':float(roc_auc_score(labels,prob)),'average_precision':float(average_precision_score(labels,prob)),'warnings':n,'true_positive':tp,'false_positive':fp,'false_negative':fn,'true_negative':tn,'precision':tp/n if n else None,'precision_wilson_95':interval,'recall':tp/(tp+fn),'constant_baseline_auc':.5,'constant_baseline_ap':float(labels.mean())}
 report={'status':'PASS','protocol':'60/20/20 exact-feature-group split; fit scaler/classifier on train only; precision>=0.5 and >=25 warnings criterion on calibration only; test scored after freezing threshold; no test-driven search','seed':SEED,'rows':len(y),'features':576,'train_rows':len(train),'calibration_rows':len(calibration),'test_rows':len(test),'threshold':threshold,'calibration_threshold_qualified':bool(choices),'calibration':evaluate(calibration),'test':evaluate(test),'source_hashes':{'train_csv':sha(train_csv),'features':sha(features),'ids':sha(ids_csv)},'row_id_alignment':'exact','finite_features':True,'exact_group_overlap':False,'head_export_parity':True,'limitations':['The dataset and earlier source-informed results were previously explored; this is not a pristine external benchmark.','Exact feature groups do not exclude nonidentical near duplicates or shared animals/rescuers.','No external human blur labels or measured donation uplift.','Photo choice remains with the human; no warning is not a quality guarantee.'],'paid_resources':False}
 (output/'validation.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
 return report
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--train-csv',required=True);p.add_argument('--features',required=True);p.add_argument('--ids',required=True);p.add_argument('--output',required=True);a=p.parse_args()
 r=fit(a.train_csv,a.features,a.ids,a.output);print(json.dumps({'status':r['status'],'split':[r['train_rows'],r['calibration_rows'],r['test_rows']],'threshold':r['threshold'],'calibration':r['calibration'],'test':r['test']}))
