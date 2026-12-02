"""Fit the room 6107 residual threshold on earlier winter development folds only."""
import hashlib
import json
import math
from pathlib import Path
import sys

import numpy as np
import pandas as pd

folder = Path(sys.argv[1]).resolve() / 'analyses/phase-2/focused-validation-2026-11-18'
sys.path.insert(0, str(folder))
import models

model_file = Path(__file__).with_name('model-6107.json')
artifact = json.loads(model_file.read_bytes())
ix, y, season, dev, catalog = models.load()
target, = [i for i,c in enumerate(catalog) if c['room_number']=='6107']
units = json.loads((folder/'prepared/installation_units.json').read_text())
configs = json.loads((folder/'results/step4_choices_frozen.json').read_text())['configs']
keep = next(c['units'] for c in configs if c['name']=='unchanged36')
candidates = sorted({i for unit in units if unit['unit_id'] in keep for i in unit['histories']
                     if (catalog[i]['room_number'] or '').startswith('6')})
# Three walk-forward folds; only the earlier days of each development season fit each head.
errors = []
folds = []
for left, right in [(0.4,0.6),(0.6,0.8),(0.8,1.0)]:
    train = np.zeros(len(ix), dtype=bool)
    evaluate = np.zeros(len(ix), dtype=bool)
    for s in (0,1):
        dates = ix[dev & (season==s)].normalize().unique().sort_values()
        cut = dates[int(len(dates)*left)]
        stop = dates[int(len(dates)*right)] if right < 1 else dates[-1]+pd.Timedelta(days=1)
        train |= dev & (season==s) & (ix<cut)
        if s==1:
            evaluate = dev & (season==s) & (ix>=cut) & (ix<stop)
    positions = np.flatnonzero(evaluate)
    engine = models.Engine(ix,y,season,np.empty((len(ix),0)),catalog,train,{},pd.DataFrame())
    pred, mode = engine.predict_one(target,0,candidates,artifact['pilot']['config'],positions)
    eligible = (mode==2) & np.isfinite(y[positions,target,0])
    errors.extend(np.abs(pred[eligible]-y[positions[eligible],target,0]).tolist())
    folds.append({'first_hour_local':str(ix[positions[0]]),'last_hour_local':str(ix[positions[-1]]),
                  'matched':int(eligible.sum())})
if not errors:
    raise RuntimeError('No matched winter out-of-fold residuals')
rule = dict(room_id='6107',model_version=artifact['version'],model_sha256=hashlib.sha256(model_file.read_bytes()).hexdigest(),
            rule_version='6107-winter-dev-p95-streak2-v1',method='nearest-rank 95th percentile absolute error',
            threshold_f=sorted(errors)[math.ceil(.95*len(errors))-1],development_matches=len(errors),folds=folds)
Path(__file__).with_name('anomaly-6107.json').write_text(json.dumps(rule,indent=2)+'\n')
print(json.dumps(rule,indent=2))
