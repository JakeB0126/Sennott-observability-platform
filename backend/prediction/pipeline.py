"""Frozen combined-season ridge inference, using the Pittsburgh hour being estimated."""
import math


def predict(model, local_hour, peers, weather=None):
    """Peers map full registry names to (temperature, humidity) hourly observations."""
    if local_hour.month not in (6, 7, 8, 12, 1, 2):
        return None, 'outside_supported_seasons'
    winter = int(local_hour.month in (12, 1, 2))
    phase = math.tau * local_hour.hour / 24
    features = [math.sin(phase), math.cos(phase), math.sin(2*phase), math.cos(2*phase),
                int(local_hour.weekday() >= 5), winter]
    temperatures = []
    raw = []
    for name, allowed in zip(model['peers'], model['gates'][winter]):
        temp, humidity = peers.get(name, (None, None)) if allowed else (None, None)
        temperatures.append(temp)
        raw.append(temp)
        if model['config'].get('cross'):
            raw.append(humidity)
    if all(v is None for v in temperatures):
        return None, 'no_qualified_peer_hour'
    features.extend(fill if v is None else v for v, fill in zip(raw, model['fills']))
    features.extend(int(v is None) for v in raw)
    if model['config'].get('physical'):
        order = model['order'][len(features):len(features)+9]
        if not weather or any(weather.get(key) is None for key in order):
            return None, 'weather_or_radiation_unavailable'
        features.extend(weather[key] for key in order)
        for group in model['physical_groups'].values():
            present = [temperatures[i] for i in group['indices'] if temperatures[i] is not None]
            features.extend([sum(present)/len(present) if present else group['fill'], int(not present)])
        solar = weather['shortwave_radiation_lag0']
        bearing = model['bearing_deg']
        angle = math.radians(bearing or 0)
        features.extend([solar*features[0]*math.sin(angle) if bearing is not None else 0,
                         solar*features[1]*math.cos(angle) if bearing is not None else 0])
    score = sum((x-m)/s*b for x,m,s,b in
                zip(features, model['mean'], model['scale'], model['coefficients'], strict=True))
    return model['intercept'] + score, None
