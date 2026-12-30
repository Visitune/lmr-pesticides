"""Accès réseau commun : reprises, limite de parallélisme, agent générique."""
import json, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

EU = "https://ec.europa.eu/food/plant/pesticides/eu-pesticides-database/backend/api"
UA = "Mozilla/5.0 (compatible; lmr-pesticides-updater)"

def get(url, data=None, headers=None, timeout=45, tries=4):
    h = {"User-Agent": UA, "Accept-Language": "fr,en;q=0.7", **(headers or {})}
    last = None
    for n in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h), timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (400, 401, 403, 404, 410):
                break
        except Exception as e:
            last = e
        time.sleep(1.5 * (n + 1))
    raise RuntimeError(f"{url} : {last}")

def get_json(url, **k):
    return json.loads(get(url, **k).decode("utf-8"))

def pmap(fn, items, workers=8):
    with ThreadPoolExecutor(workers) as ex:
        return list(ex.map(fn, items))
