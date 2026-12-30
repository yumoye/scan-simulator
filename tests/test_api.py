"""Tests for permissions, sign-in and learning records. Run: pytest tests"""
import importlib, sqlite3, sys, time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'server'))
SETUP = 'setup-token-for-tests-only'
PW = 'a-long-test-password'
ITEMS = [{'k': 'screen', 'got': 15, 'max': 20}, {'k': 'setup', 'got': 15, 'max': 15}, {'k': 'geo', 'got': 20, 'max': 25}, {'k': 'image', 'got': 12, 'max': 20}, {'k': 'judge', 'got': 5, 'max': 10}, {'k': 'time', 'got': 10, 'max': 10}]
EXAM = {'vendor': 'ge', 'region': 'head', 'case_id': 'c1'}
REC = {**EXAM, 'mode': 'exam', 'used_s': 500, 'scan_s': 400, 'items': ITEMS, 'errors': ['img:fold', 'prep:ball']}


@pytest.fixture
def mod(tmp_path, monkeypatch):
    monkeypatch.setenv('DATA_DIR', str(tmp_path / 'd')); monkeypatch.setenv('SETUP_TOKEN', SETUP); monkeypatch.setenv('COOKIE_SECURE', '0')
    import app
    return importlib.reload(app)


def client(mod):
    return TestClient(mod.app, headers={'x-mri': '1'})


def login(mod, name, pw=PW):
    c = client(mod); r = c.post('/api/login', json={'username': name, 'password': pw}); assert r.status_code == 200, r.text; return c


def add(boss, name, role='trainee', teacher=None):
    r = boss.post('/api/users', json={'name': name.title(), 'username': name, 'role': role, 'teacher_id': teacher}); assert r.status_code == 200, r.text; return r.json()


@pytest.fixture
def team(mod):
    """An administrator and two teachers with one trainee each"""
    c = client(mod); assert c.get('/api/me').json()['setup'] is True
    assert c.post('/api/setup', json={'token': SETUP, 'name': 'Boss', 'username': 'boss', 'password': PW}).status_code == 200
    out = {'boss': login(mod, 'boss')}; ids = {}
    def make(n, role, t=None):
        r = add(out['boss'], n, role, t); ids[n] = r['id']; assert c.post('/api/activate', json={'token': r['token'], 'password': PW}).status_code == 200; out[n] = login(mod, n)
    make('tea', 'teacher'); make('teb', 'teacher'); make('sta', 'trainee', ids['tea']); make('stb', 'trainee', ids['teb'])
    return out, ids


def exam(c, rec=REC):
    aid = c.post('/api/attempts/start', json={**EXAM, 'limit_s': 1200}).json()['id']; return aid, c.put(f'/api/attempts/{aid}/finish', json=rec)


def test_setup_only_once(mod, team):
    c = client(mod); assert c.get('/api/me').json()['setup'] is False
    assert c.post('/api/setup', json={'token': SETUP, 'name': 'X', 'username': 'xxx', 'password': PW}).status_code == 403


def test_setup_needs_token(mod):
    assert client(mod).post('/api/setup', json={'token': 'wrong', 'name': 'X', 'username': 'xxx', 'password': PW}).status_code == 403


def test_only_self_and_own_teacher_see_results(team):
    c, ids = team; assert exam(c['sta'])[1].status_code == 200
    assert len(c['sta'].get('/api/attempts').json()['attempts']) == 1
    assert len(c['tea'].get(f'/api/attempts?user={ids["sta"]}').json()['attempts']) == 1
    for other in ('stb', 'teb', 'boss'):
        assert c[other].get(f'/api/attempts?user={ids["sta"]}').status_code == 403, other
    assert [p['username'] for p in c['tea'].get('/api/team').json()['people']] == ['sta']
    assert c['boss'].get('/api/team').json()['people'] == [] and c['stb'].get('/api/team').status_code == 403
    assert 'attempts' not in c['boss'].get('/api/users').text


def test_department_setting(team):
    c, ids = team; exam(c['sta'])
    for n in ('tea', 'sta'):
        assert c[n].put('/api/settings', json={'visibility': 'department'}).status_code == 403
    assert c['boss'].put('/api/settings', json={'visibility': 'department'}).status_code == 200
    assert c['stb'].get(f'/api/attempts?user={ids["sta"]}').status_code == 200 and len(c['stb'].get('/api/team').json()['people']) == 2
    c['boss'].put('/api/settings', json={'visibility': 'private'}); assert c['stb'].get(f'/api/attempts?user={ids["sta"]}').status_code == 403


def test_anonymous_gets_nothing(mod, team):
    c = client(mod)
    for m, p in [('get', 'attempts'), ('get', 'team'), ('get', 'users'), ('post', 'attempts/start'), ('put', 'settings'), ('delete', 'users/2')]:
        assert getattr(c, m)('/api/' + p).status_code in (400, 401), p
    assert c.get('/api/me').json()['user'] is None


def test_needs_custom_header(mod, team):
    c = TestClient(mod.app); assert c.post('/api/login', json={'username': 'boss', 'password': PW}).status_code == 403


def test_attempt_rules(team, mod, monkeypatch):
    c, ids = team; aid, r = exam(c['sta']); assert r.status_code == 200
    low = {**REC, 'items': [{**ITEMS[0], 'got': 0}, *ITEMS[1:]]}; assert c['sta'].put(f'/api/attempts/{aid}/finish', json=low).status_code == 200
    a = c['sta'].get('/api/attempts').json()['attempts'][0]; assert a['items'][0]['got'] == 15 and a['done'] and not a['late']     # sending again does not change the result
    assert c['stb'].put(f'/api/attempts/{aid}/finish', json=REC).status_code == 400
    assert c['sta'].post('/api/attempts', json=REC).status_code == 400                       # an exam cannot skip registration
    assert c['sta'].post('/api/attempts', json={**REC, 'mode': 'practice'}).status_code == 200
    for bad in ({'items': [{**ITEMS[0], 'got': 21}, *ITEMS[1:]]}, {'items': ITEMS[:3]}, {'items': ITEMS + [ITEMS[0]]}, {'errors': ['<b>']}, {'vendor': 'x'}, {'extra': 1}):
        assert c['sta'].post('/api/attempts', json={**REC, 'mode': 'practice', **bad}).status_code == 400, bad
    aid = c['sta'].post('/api/attempts/start', json={**EXAM, 'limit_s': 1200}).json()['id']; c['sta'].post(f'/api/attempts/{aid}/abandon', json={}); assert c['sta'].put(f'/api/attempts/{aid}/finish', json=REC).status_code == 400
    aid = c['sta'].post('/api/attempts/start', json={**EXAM, 'limit_s': 1200}).json()['id']; now = time.time(); monkeypatch.setattr(mod.time, 'time', lambda: now + 1400)
    c['sta'].put(f'/api/attempts/{aid}/finish', json=REC); assert c['sta'].get('/api/attempts').json()['attempts'][0]['late']


def test_teacher_limits(team):
    c, ids = team; t = c['tea']
    assert t.post('/api/users', json={'name': 'N', 'username': 'new', 'role': 'admin', 'teacher_id': None}).status_code == 403
    assert t.post('/api/users', json={'name': 'N', 'username': 'new', 'role': 'trainee', 'teacher_id': ids['teb']}).status_code == 403
    for m, p, b in [('post', f'/api/users/{ids["stb"]}/reset', {}), ('patch', f'/api/users/{ids["stb"]}', {'active': False}), ('patch', f'/api/users/{ids["sta"]}', {'teacher_id': ids['teb']})]:
        assert getattr(t, m)(p, json=b).status_code == 403, p
    assert t.delete(f'/api/users/{ids["teb"]}').status_code == 403 and c['sta'].get('/api/users').status_code == 403
    assert c['boss'].delete(f'/api/users/{ids["tea"]}').json()['error'] == 'busy'


def test_disable_and_delete(team, mod):
    c, ids = team; exam(c['sta'])
    assert c['tea'].patch(f'/api/users/{ids["sta"]}', json={'active': False}).status_code == 200 and c['sta'].get('/api/attempts').status_code == 401
    assert client(mod).post('/api/login', json={'username': 'sta', 'password': PW}).status_code == 401
    c['tea'].patch(f'/api/users/{ids["sta"]}', json={'active': True}); login(mod, 'sta')
    assert c['tea'].delete(f'/api/users/{ids["sta"]}').status_code == 200
    con = sqlite3.connect(mod.DATA / 'mri.db'); assert con.execute('SELECT count(*) FROM attempts').fetchone()[0] == 0


def test_links_and_passwords(team, mod):
    c, ids = team; a = client(mod); tok = c['tea'].post(f'/api/users/{ids["sta"]}/reset', json={}).json()['token']
    assert a.post('/api/activate/check', json={'token': tok}).json()['username'] == 'sta'
    assert a.post('/api/activate', json={'token': tok, 'password': 'short'}).json()['error'] == 'weak'
    assert a.post('/api/activate', json={'token': tok, 'password': PW + '2'}).status_code == 200 and a.post('/api/activate', json={'token': tok, 'password': PW}).status_code == 400
    assert c['sta'].get('/api/attempts').status_code == 401                                   # the old session has ended
    s, s2 = login(mod, 'sta', PW + '2'), login(mod, 'sta', PW + '2'); assert s.post('/api/password', json={'old': 'x', 'password': PW}).json()['error'] == 'oldpw'
    assert s.post('/api/password', json={'old': PW + '2', 'password': PW}).status_code == 200 and s.get('/api/attempts').status_code == 200 and s2.get('/api/attempts').status_code == 401
    raw = (mod.DATA / 'mri.db').read_bytes(); assert PW.encode() not in raw and tok.encode() not in raw


def test_login_rate_limit(team, mod):
    c = client(mod); codes = [c.post('/api/login', json={'username': 'sta', 'password': 'wrong-password'}).status_code for _ in range(9)]; assert codes == [401] * 8 + [429]


def test_backup_and_headers(mod, team):
    mod.backup(); f = list((mod.DATA / 'backups').glob('mri-*.db')); assert sqlite3.connect(f[0]).execute('SELECT count(*) FROM users').fetchone()[0] == 5
    r = client(mod).get('/'); assert r.status_code == 200 and "script-src 'self'" in r.headers['content-security-policy'] and client(mod).get('/api/nope').status_code == 404
    assert client(mod).get('/../server/app.py').status_code == 404


def test_ct_and_xray_records(team):
    c = team[0]['sta']; items = [{'k': k, 'got': m, 'max': m} for k, m in (('screen', 20), ('setup', 15), ('geo', 20), ('image', 20), ('judge', 10), ('dose', 15))]
    for region, case in (('ct-chest', 't9'), ('xr-knee', 'x21')):
        r = c.post('/api/attempts/start', json={'vendor': 'uih', 'region': region, 'case_id': case, 'limit_s': 900}); assert r.status_code == 200
        rec = {'vendor': 'uih', 'region': region, 'case_id': case, 'mode': 'exam', 'used_s': 60, 'scan_s': 5, 'items': items, 'errors': ['set:tab', 'dose:over']}
        assert c.put(f"/api/attempts/{r.json()['id']}/finish", json=rec).status_code == 200
    assert c.post('/api/attempts/start', json={'vendor': 'uih', 'region': 'ct-foot', 'case_id': 't9', 'limit_s': 900}).status_code == 400
