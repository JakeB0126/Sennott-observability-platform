"""Offline export from the frozen Step 4 checkout. Run with its research dependencies."""
import hashlib
import json
from pathlib import Path
import sys
from unittest.mock import patch

import numpy as np
import pandas as pd

root = Path(sys.argv[1]).resolve()
folder = root / 'analyses/phase-2/focused-validation-2026-11-18'
sys.path.insert(0, str(folder))
import models

read = lambda path: json.loads((folder / path).read_text())
ix, y, season, train, catalog = models.load()
weather = pd.read_csv(folder / 'prepared/weather_features.csv', index_col=0)
meta = pd.read_csv(folder / 'results/physical_metadata.csv', keep_default_na=False).set_index('sensor_name')
engine = models.Engine(ix, y, season, weather.to_numpy(), catalog, train, read('prepared/anchor_clusters.json')['labels'], meta)
room = sys.argv[2] if len(sys.argv) > 2 else '6105'
if room not in ('6105', '6107'):
    raise ValueError('Unsupported export room')
target, = [i for i,c in enumerate(catalog) if c['room_number']==room]
units = next(c['units'] for c in read('results/step4_choices_frozen.json')['configs'] if c['name']=='unchanged36')
selected = sorted({i for u in read('prepared/installation_units.json') if u['unit_id'] in units for i in u['histories']})
protocol = read('search_protocol.json')
positions = np.flatnonzero(~train)
expected = np.load(folder / 'results/comparison_predictions/unchanged36__normal.npz')['prediction'][positions,target,0]
artifact = {'room':room,'target':catalog[target]['sensor_name'],'version':f'phase2-{room}-peerT-q4-v1'}
for key, config in [('research',protocol['methods'][protocol['room_model']['temperature_f']]),('pilot',dict(kind='ridge',alpha=100))]:
    with patch.object(models, 'fit', wraps=models.fit) as fits, patch.object(models, 'apply', wraps=models.apply) as applications:
        candidates = selected if key=='research' else [i for i in selected if catalog[i]['room_number'] and catalog[i]['room_number'].startswith('6')]
        pred, mode = engine.predict_one(target,0,candidates,config,positions)
    pars, matrix = applications.call_args_list[1].args
    mean, scale, intercept, coef = pars
    peers = engine.trace[-1]['used_histories'].split('|')
    channels = ['temperature','humidity'] if config.get('cross') else ['temperature']
    indices = [next(i for i,c in enumerate(catalog) if c['sensor_name']==n) for n in peers]
    assert not set(indices) & engine.groups[target]
    raw = np.stack([np.where(engine.gate[season,i,None],y[:,i,:len(channels)],np.nan) for i in indices],axis=1)
    values = raw.reshape(len(ix),-1)
    first = next(i for i,m in enumerate(mode) if m==2 and np.isfinite(expected[i]) and (room=='6105' or season[positions[i]]==1))
    cols = [n+'/'+v for n in peers for v in channels]
    order = ['sin1','cos1','sin2','cos2','weekend','winter']+cols+['missing/'+c for c in cols]
    model = dict(peers=peers, rooms=[catalog[i]['room_number'] for i in indices], gates=engine.gate[:,indices].tolist(),
                 fills=np.nanmean(values[train],axis=0).tolist(),mean=mean.tolist(),scale=scale.tolist(),
                 intercept=float(intercept),coefficients=coef.tolist(),config=config)
    if key=='research':
        np.testing.assert_allclose(pred,expected,atol=1e-5,equal_nan=True)
        order += list(weather.columns[[0,1,3,4,6,7,2,5,8]])
        for group in ['adjacency','facade','nearest','room_type','exposure']:
            order += [group,'missing/'+group]
        order += ['solar_sin_bearing','solar_cos_bearing']
        # Freeze the original physical preprocessor as well as the fitted head.
        groups = {}
        for group in ['adjacency','facade','nearest','room_type','exposure']:
            members = engine.restrict(target,indices,group)
            columns = [indices.index(i) for i in members]
            block = raw[:,columns,0]
            count = np.isfinite(block).sum(axis=1)
            averages = np.divide(np.nansum(block,axis=1),count,out=np.full(len(ix),np.nan),where=count>0)
            groups[group] = dict(indices=columns,fill=float(np.nanmean(averages[train])) if np.isfinite(averages[train]).any() else 0)
        model['physical_groups'] = groups
        bearing = pd.to_numeric(meta.loc[catalog[target]['sensor_name'],'facade_bearing_deg'],errors='coerce')
        model['bearing_deg'] = float(bearing) if np.isfinite(bearing) else None
        model['reference'] = dict(hour=str(ix[positions[first]]), vector=matrix[positions[first]].tolist(),expected=float(expected[first]))
    else:
        for s in (0,1):
            keep=(season[positions]==s)&(mode==2)&np.isfinite(y[positions,target,0])
            if not keep.any():
                continue
            print('Dense held-out',models.SEASONS[s],keep.sum(),np.abs(pred[keep]-y[positions[keep],target,0]).mean())
    assert len(order)==len(coef)
    if key == 'research':
        pos = positions[first]
        model['reference']['peer_values'] = {
            name:[float(v) if np.isfinite(v) else None for v in y[pos,i,:]]
            for name,i in zip(peers,indices)}
        model['reference']['weather'] = weather.iloc[pos].to_dict()
    model['order']=order
    artifact[key]=model
files=['models.py','core.py','search_protocol.json','results/step4_choices_frozen.json','prepared/catalog.json','prepared/hourly.npz','prepared/weather_features.csv','results/physical_metadata.csv','results/comparison_predictions/unchanged36__normal.npz','prepared/installation_units.json','results/adjacency.csv','prepared/anchor_clusters.json','../../../1-minute-interval-data/master/current_phase2_dataset.json','../../../1-minute-interval-data/master/phase2_corrected_20261118_manifest.json','../../../metadata/phase2_sensor_registry_20261118.csv']
artifact['inputs']={p:hashlib.sha256((folder/p).read_bytes()).hexdigest() for p in files}
Path(__file__).with_name('model.json' if room=='6105' else f'model-{room}.json').write_text(json.dumps(artifact,indent=1,allow_nan=False)+'\n')
