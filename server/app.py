"""Server of the imaging simulator: web files, sign-in and learning records. Data is kept in one SQLite file.

Environment variables
  DATA_DIR        folder for the database and backups; must be persistent. Default ./data
  WEB_DIR         folder with the web files. Default ../web
  SETUP_TOKEN     one-time token for creating the first administrator, at least 20 characters. Without it no administrator can be created
  COOKIE_SECURE   default 1. Set to 0 only for local tests over http
"""
import hashlib, hmac, json, os, re, secrets, sqlite3, threading, time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from starlette.middleware.gzip import GZipMiddleware

HERE = Path(__file__).resolve().parent
DATA = Path(os.environ.get('DATA_DIR', HERE.parent / 'data'))
WEB = Path(os.environ.get('WEB_DIR', HERE.parent / 'web'))
SETUP_TOKEN = os.environ.get('SETUP_TOKEN', '')
SECURE = os.environ.get('COOKIE_SECURE', '1') != '0'
COOKIE = '__Host-mri' if SECURE else 'mri'
SESSION_S = 12 * 3600          # department computers are shared, so sessions end after half a day
LINK_S = 7 * 86400
GRACE_S = 60                   # allowance for network delay when submitting an exam
ITEM_MAX = {'decide': (70,), 'screen': (20, 30), 'setup': (15,), 'geo': (20, 25), 'image': (20,), 'judge': (10,), 'time': (10,), 'dose': (15,)}
USERNAME = re.compile(r'[a-z0-9._-]{3,32}')

SCHEMA = """
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE, role TEXT NOT NULL CHECK(role IN('trainee','teacher','admin')),
  teacher_id INTEGER REFERENCES users(id), pw TEXT, active INTEGER NOT NULL DEFAULT 1, created REAL NOT NULL);
CREATE TABLE IF NOT EXISTS links(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires REAL NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires REAL NOT NULL);
CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, mode TEXT NOT NULL, vendor TEXT NOT NULL, region TEXT NOT NULL, case_id TEXT NOT NULL,
  limit_s INTEGER, started REAL NOT NULL, finished REAL, closed INTEGER NOT NULL DEFAULT 0, used_s INTEGER, scan_s INTEGER, items TEXT NOT NULL DEFAULT '[]', errors TEXT NOT NULL DEFAULT '[]', late INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS attempts_user ON attempts(user_id, started DESC);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT NOT NULL);
"""


@contextmanager
def db():
    con = sqlite3.connect(DATA / 'mri.db', timeout=10, isolation_level=None)
    con.row_factory = sqlite3.Row
    con.execute('PRAGMA foreign_keys=ON')
    try:
        con.execute('BEGIN IMMEDIATE')
        yield con
        con.execute('COMMIT')
    except BaseException:
        if con.in_transaction:
            con.execute('ROLLBACK')
        raise
    finally:
        con.close()


class Fail(Exception):
    def __init__(self, status, code):
        self.status, self.code = status, code


# ---------------------------------------------------------------- Passwords, sessions, rate limits
def sha(t):
    return hashlib.sha256(t.encode()).hexdigest()


def hash_pw(pw, salt=None):
    salt = salt or secrets.token_bytes(16)
    return salt.hex() + ':' + hashlib.scrypt(pw.encode(), salt=salt, n=2 ** 15, r=8, p=3, maxmem=2 ** 26).hex()


DUMMY = hash_pw(secrets.token_hex(8))


def check_pw(pw, stored):
    """Hash once even if the account does not exist or has no password, so that response time does not reveal it."""
    salt = bytes.fromhex((stored or DUMMY).split(':')[0])
    return hmac.compare_digest(hash_pw(pw, salt), stored or DUMMY) and bool(stored)


class Limiter:
    def __init__(self):
        self.hits, self.lock = {}, threading.Lock()

    def add(self, key, most, span=900):
        now = time.time()
        with self.lock:
            if len(self.hits) > 5000:
                self.hits = {k: v for k, v in self.hits.items() if v and v[-1] > now - span}
            h = self.hits[key] = [t for t in self.hits.get(key, []) if t > now - span]
            if len(h) >= most:
                raise Fail(429, 'rate')
            h.append(now)

    def clear(self, key):
        with self.lock:
            self.hits.pop(key, None)


limit = Limiter()
ip = lambda r: r.client.host if r.client else '?'


def current(request: Request):
    tok = request.cookies.get(COOKIE)
    if not tok:
        raise Fail(401, 'auth')
    with db() as c:
        u = c.execute('SELECT u.*, t.name AS teacher FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN users t ON t.id=u.teacher_id WHERE s.hash=? AND s.expires>? AND u.active=1', (sha(tok), time.time())).fetchone()
    if not u:
        raise Fail(401, 'auth')
    return dict(u)


def staff(u=Depends(current)):
    if u['role'] == 'trainee':
        raise Fail(403, 'forbidden')
    return u


def admin(u=Depends(current)):
    if u['role'] != 'admin':
        raise Fail(403, 'forbidden')
    return u


def visibility(c):
    r = c.execute("SELECT v FROM settings WHERE k='visibility'").fetchone()
    return r['v'] if r else 'private'


def me(c, u):
    n = c.execute("SELECT count(*) FROM users WHERE role='admin'").fetchone()[0]
    return {'user': u and {k: u[k] for k in ('id', 'name', 'username', 'role', 'teacher')}, 'visibility': visibility(c), 'setup': n == 0 and len(SETUP_TOKEN) >= 20}


def good_pw(pw, username):
    if len(pw) < 10 or pw.lower() == username:
        raise Fail(400, 'weak')


def new_link(c, uid):
    tok = secrets.token_urlsafe(24)
    c.execute('DELETE FROM links WHERE user_id=? OR expires<?', (uid, time.time()))
    c.execute('INSERT INTO links VALUES(?,?,?)', (sha(tok), uid, time.time() + LINK_S))
    return tok


# ---------------------------------------------------------------- Request bodies
class Body(BaseModel):
    model_config = ConfigDict(extra='forbid', str_max_length=200)


class Login(Body):
    username: str
    password: str


class Token(Body):
    token: str


class Activate(Token):
    password: str


class Setup(Activate):
    name: str = Field(min_length=1, max_length=40)
    username: str


class Password(Body):
    old: str
    password: str


class Item(Body):
    k: str
    got: int
    max: int


Vendor = Literal['ge', 'siemens', 'philips', 'uih']
Region = Literal['head', 'lspine', 'cspine', 'knee', 'shoulder', 'abdomen', 'pelvis', 'hvessel',
                 'ct-head', 'ct-neck', 'ct-chest', 'ct-pe', 'ct-abd', 'ct-lsp',
                 'xr-chest', 'xr-abd', 'xr-pelvis', 'xr-lsp', 'xr-csp', 'xr-knee', 'xr-ankle']
Case = Field(pattern=r'^[a-z][0-9]{1,2}$')


class Start(Body):
    vendor: Vendor
    region: Region
    case_id: str = Case
    limit_s: int = Field(ge=60, le=7200)


class Finish(Body):
    mode: Literal['exam', 'practice', 'teach']
    vendor: Vendor
    region: Region
    case_id: str = Case
    used_s: int = Field(ge=0, le=864000)
    scan_s: int = Field(ge=0, le=864000)
    items: list[Item] = Field(min_length=2, max_length=7)
    errors: list[str] = Field(max_length=60)

    def packed(self):
        seen = {i.k for i in self.items}
        if len(seen) != len(self.items) or any(i.max not in ITEM_MAX.get(i.k, ()) or not 0 <= i.got <= i.max for i in self.items) or sum(i.max for i in self.items) != 100 or not all(re.fullmatch(r'[a-z:]{2,30}', e) for e in self.errors):
            raise Fail(400, 'invalid')
        return json.dumps([i.model_dump() for i in self.items]), json.dumps(self.errors)


class NewUser(Body):
    name: str = Field(min_length=1, max_length=40)
    username: str
    role: Literal['trainee', 'teacher', 'admin'] = 'trainee'
    teacher_id: int | None = None


class EditUser(Body):
    active: bool | None = None
    teacher_id: int | None = None


class Settings(Body):
    visibility: Literal['private', 'department']


# ---------------------------------------------------------------- App
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(GZipMiddleware, minimum_size=1000)
CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"


@app.middleware('http')
async def guard(request: Request, call_next):
    api = request.url.path.startswith('/api/')
    if api and request.method != 'GET' and request.headers.get('x-mri') != '1':
        r = JSONResponse({'error': 'forbidden'}, 403)          # forms on other sites cannot send this header
    elif api and int(request.headers.get('content-length') or 0) > 20000:
        r = JSONResponse({'error': 'invalid'}, 413)
    else:
        r = await call_next(request)
    r.headers['Content-Security-Policy'] = CSP
    r.headers['X-Content-Type-Options'] = 'nosniff'
    r.headers['Referrer-Policy'] = 'no-referrer'
    r.headers['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=()'
    if SECURE:
        r.headers['Strict-Transport-Security'] = 'max-age=31536000'
    r.headers['Cache-Control'] = 'no-store' if api else 'public, max-age=86400' if request.url.path.startswith(('/ph/', '/img/')) else 'no-cache'
    return r


@app.exception_handler(Fail)
async def on_fail(_, e):
    return JSONResponse({'error': e.code}, e.status)


@app.exception_handler(RequestValidationError)
async def on_invalid(_, e):
    return JSONResponse({'error': 'invalid'}, 400)


@app.get('/api/health')
def health():
    with db() as c:
        c.execute('SELECT 1 FROM users LIMIT 1')
    return {'ok': True}


@app.get('/api/me')
def get_me(request: Request):
    try:
        u = current(request)
    except Fail:
        u = None
    with db() as c:
        return me(c, u)


@app.post('/api/login')
def login(b: Login, request: Request, response: Response):
    name, key = b.username.strip().lower(), f'u:{b.username.strip().lower()}:{ip(request)}'
    limit.add('ip:' + ip(request), 60)
    limit.add(key, 8)
    with db() as c:
        u = c.execute('SELECT u.*, t.name AS teacher FROM users u LEFT JOIN users t ON t.id=u.teacher_id WHERE u.username=?', (name,)).fetchone()
    if not check_pw(b.password, u['pw'] if u and u['active'] else None):
        raise Fail(401, 'login')
    limit.clear(key)
    tok = secrets.token_urlsafe(32)
    with db() as c:
        c.execute('DELETE FROM sessions WHERE expires<?', (time.time(),))
        c.execute('INSERT INTO sessions VALUES(?,?,?)', (sha(tok), u['id'], time.time() + SESSION_S))
        out = me(c, u)
    response.set_cookie(COOKIE, tok, max_age=SESSION_S, path='/', secure=SECURE, httponly=True, samesite='strict')
    return out


@app.post('/api/logout')
def logout(request: Request, response: Response):
    with db() as c:
        c.execute('DELETE FROM sessions WHERE hash=?', (sha(request.cookies.get(COOKIE, '')),))
    response.delete_cookie(COOKIE, path='/', secure=SECURE, httponly=True, samesite='strict')
    return {'ok': True}


def link_user(c, token):
    u = c.execute('SELECT u.* FROM links l JOIN users u ON u.id=l.user_id WHERE l.hash=? AND l.expires>? AND u.active=1', (sha(token), time.time())).fetchone()
    if not u:
        raise Fail(400, 'token')
    return u


@app.post('/api/activate/check')
def activate_check(b: Token, request: Request):
    limit.add('link:' + ip(request), 60)
    with db() as c:
        u = link_user(c, b.token)
    return {'name': u['name'], 'username': u['username']}


@app.post('/api/activate')
def activate(b: Activate, request: Request):
    limit.add('link:' + ip(request), 60)
    with db() as c:
        good_pw(b.password, link_user(c, b.token)['username'])
    h = hash_pw(b.password)
    with db() as c:
        u = link_user(c, b.token)          # check again, a link works only once
        c.execute('UPDATE users SET pw=? WHERE id=?', (h, u['id']))
        c.execute('DELETE FROM links WHERE user_id=?', (u['id'],))
        c.execute('DELETE FROM sessions WHERE user_id=?', (u['id'],))
    return {'ok': True}


@app.post('/api/setup')
def setup(b: Setup, request: Request):
    limit.add('setup:' + ip(request), 10)
    if len(SETUP_TOKEN) < 20 or not hmac.compare_digest(b.token.encode(), SETUP_TOKEN.encode()):
        raise Fail(403, 'token')
    if not USERNAME.fullmatch(b.username):
        raise Fail(400, 'username')
    good_pw(b.password, b.username)
    h = hash_pw(b.password)
    with db() as c:
        if c.execute("SELECT 1 FROM users WHERE role='admin'").fetchone():
            raise Fail(403, 'forbidden')
        c.execute("INSERT INTO users(name,username,role,pw,created) VALUES(?,?,'admin',?,?)", (b.name, b.username, h, time.time()))
    return {'ok': True}


@app.post('/api/password')
def password(b: Password, request: Request, u=Depends(current)):
    limit.add(f'pw:{u["id"]}', 8)
    if not check_pw(b.old, u['pw']):
        raise Fail(400, 'oldpw')
    good_pw(b.password, u['username'])
    h = hash_pw(b.password)
    with db() as c:
        c.execute('UPDATE users SET pw=? WHERE id=?', (h, u['id']))
        c.execute('DELETE FROM sessions WHERE user_id=? AND hash<>?', (u['id'], sha(request.cookies[COOKIE])))
    return {'ok': True}


# ---------------------------------------------------------------- Learning records
iso = lambda t: datetime.fromtimestamp(t, timezone.utc).isoformat()


def row(a):
    return {'id': a['id'], 'mode': a['mode'], 'vendor': a['vendor'], 'region': a['region'], 'case_id': a['case_id'], 'at': iso(a['started']), 'done': a['finished'] is not None,
            'used_s': a['used_s'], 'scan_s': a['scan_s'], 'items': json.loads(a['items']), 'errors': json.loads(a['errors']), 'late': bool(a['late'])}


def attempts_of(c, uid):
    return [row(a) for a in c.execute('SELECT * FROM attempts WHERE user_id=? ORDER BY started DESC LIMIT 1000', (uid,))]


@app.post('/api/attempts/start')
def start(b: Start, u=Depends(current)):
    limit.add(f'att:{u["id"]}', 300, 86400)
    aid = secrets.token_hex(12)
    with db() as c:
        c.execute("INSERT INTO attempts(id,user_id,mode,vendor,region,case_id,limit_s,started) VALUES(?,?,'exam',?,?,?,?,?)", (aid, u['id'], b.vendor, b.region, b.case_id, b.limit_s, time.time()))
    return {'id': aid}


@app.put('/api/attempts/{aid}/finish')
def finish(aid: str, b: Finish, u=Depends(current)):
    items, errors = b.packed()
    with db() as c:
        a = c.execute('SELECT * FROM attempts WHERE id=? AND user_id=?', (aid, u['id'])).fetchone()
        if not a or a['closed'] or (b.mode, b.region, b.case_id) != ('exam', a['region'], a['case_id']):
            raise Fail(400, 'invalid')
        if a['finished'] is None:          # keep the first result when it is sent again
            now = time.time()
            c.execute('UPDATE attempts SET finished=?,used_s=?,scan_s=?,items=?,errors=?,late=? WHERE id=?', (now, b.used_s, b.scan_s, items, errors, now - a['started'] > a['limit_s'] + GRACE_S, aid))
    return {'ok': True}


@app.post('/api/attempts/{aid}/abandon')
def abandon(aid: str, u=Depends(current)):
    with db() as c:
        c.execute('UPDATE attempts SET closed=1 WHERE id=? AND user_id=? AND finished IS NULL', (aid, u['id']))
    return {'ok': True}


@app.post('/api/attempts')
def record(b: Finish, u=Depends(current)):
    if b.mode == 'exam':                   # an exam must register its start first
        raise Fail(400, 'invalid')
    limit.add(f'att:{u["id"]}', 300, 86400)
    items, errors = b.packed()
    now = time.time()
    with db() as c:
        c.execute('INSERT INTO attempts(id,user_id,mode,vendor,region,case_id,started,finished,used_s,scan_s,items,errors) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', (secrets.token_hex(12), u['id'], b.mode, b.vendor, b.region, b.case_id, now, now, b.used_s, b.scan_s, items, errors))
    return {'ok': True}


@app.get('/api/attempts')
def attempts(user: int | None = None, u=Depends(current)):
    with db() as c:
        if user is not None and user != u['id']:
            t = c.execute("SELECT * FROM users WHERE id=? AND role='trainee'", (user,)).fetchone()
            if not t or not (visibility(c) == 'department' or t['teacher_id'] == u['id']):
                raise Fail(403, 'forbidden')
        return {'attempts': attempts_of(c, user or u['id'])}


@app.get('/api/team')
def team(u=Depends(current)):
    with db() as c:
        if visibility(c) == 'department':
            q = c.execute("SELECT * FROM users WHERE role='trainee' AND active=1 ORDER BY name")
        elif u['role'] == 'trainee':
            raise Fail(403, 'forbidden')
        else:
            q = c.execute("SELECT * FROM users WHERE role='trainee' AND active=1 AND teacher_id=? ORDER BY name", (u['id'],))
        return {'people': [{'id': p['id'], 'name': p['name'], 'username': p['username'], 'attempts': attempts_of(c, p['id'])} for p in q.fetchall()]}


# ---------------------------------------------------------------- Accounts. Administrators manage all accounts but by default cannot see results of other teachers' trainees
def target(c, u, uid):
    t = c.execute('SELECT * FROM users WHERE id=?', (uid,)).fetchone()
    if not t or t['id'] == u['id'] or not (u['role'] == 'admin' or (t['role'] == 'trainee' and t['teacher_id'] == u['id'])):
        raise Fail(403, 'forbidden')
    return t


def is_teacher(c, tid):
    if not c.execute("SELECT 1 FROM users WHERE id=? AND role<>'trainee' AND active=1", (tid,)).fetchone():
        raise Fail(400, 'invalid')


def can_leave(c, t):
    if c.execute('SELECT 1 FROM users WHERE teacher_id=?', (t['id'],)).fetchone():
        raise Fail(400, 'busy')


@app.get('/api/users')
def users(u=Depends(staff)):
    with db() as c:
        q = c.execute('SELECT u.*, t.name AS teacher FROM users u LEFT JOIN users t ON t.id=u.teacher_id WHERE ?=1 OR u.id=? OR u.teacher_id=? ORDER BY u.role, u.name', (u['role'] == 'admin', u['id'], u['id']))
        return {'users': [{**{k: x[k] for k in ('id', 'name', 'username', 'role', 'teacher_id', 'teacher')}, 'active': bool(x['active']), 'ready': bool(x['pw'])} for x in q]}


@app.post('/api/users')
def add_user(b: NewUser, u=Depends(staff)):
    if not USERNAME.fullmatch(b.username):
        raise Fail(400, 'username')
    if u['role'] != 'admin' and (b.role != 'trainee' or b.teacher_id != u['id']):
        raise Fail(403, 'forbidden')
    with db() as c:
        if b.role == 'trainee':
            is_teacher(c, b.teacher_id)
        try:
            uid = c.execute('INSERT INTO users(name,username,role,teacher_id,created) VALUES(?,?,?,?,?)', (b.name, b.username, b.role, b.teacher_id if b.role == 'trainee' else None, time.time())).lastrowid
        except sqlite3.IntegrityError:
            raise Fail(400, 'taken')
        return {'id': uid, 'name': b.name, 'token': new_link(c, uid)}


@app.post('/api/users/{uid}/reset')
def reset(uid: int, u=Depends(staff)):
    with db() as c:
        t = target(c, u, uid)
        return {'id': uid, 'name': t['name'], 'token': new_link(c, uid)}


@app.patch('/api/users/{uid}')
def edit_user(uid: int, b: EditUser, u=Depends(staff)):
    with db() as c:
        t = target(c, u, uid)
        if b.teacher_id is not None:
            if u['role'] != 'admin' or t['role'] != 'trainee':
                raise Fail(403, 'forbidden')
            is_teacher(c, b.teacher_id)
            c.execute('UPDATE users SET teacher_id=? WHERE id=?', (b.teacher_id, uid))
        if b.active is not None:
            if not b.active:
                can_leave(c, t)
                c.execute('DELETE FROM sessions WHERE user_id=?', (uid,))
                c.execute('DELETE FROM links WHERE user_id=?', (uid,))
            c.execute('UPDATE users SET active=? WHERE id=?', (b.active, uid))
    return {'ok': True}


@app.delete('/api/users/{uid}')
def delete_user(uid: int, u=Depends(staff)):
    with db() as c:
        t = target(c, u, uid)              # nobody can delete themselves, so one administrator always remains
        can_leave(c, t)
        c.execute('DELETE FROM users WHERE id=?', (uid,))
    return {'ok': True}


@app.put('/api/settings')
def settings(b: Settings, u=Depends(admin)):
    with db() as c:
        c.execute("INSERT INTO settings VALUES('visibility',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", (b.visibility,))
    return {'ok': True}


@app.api_route('/api/{rest:path}', methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
def no_api(rest: str):
    raise Fail(404, 'invalid')


# ---------------------------------------------------------------- Start-up and daily backup
def backup():
    """SQLite online backup, kept for 14 days."""
    d = DATA / 'backups'
    d.mkdir(exist_ok=True)
    f = d / f'mri-{datetime.now(timezone.utc):%Y%m%d}.db'
    tmp = f.with_suffix('.tmp')
    src, dst = sqlite3.connect(DATA / 'mri.db'), sqlite3.connect(tmp)
    try:
        src.backup(dst)
    finally:
        src.close()
        dst.close()
    tmp.replace(f)
    for old in sorted(d.glob('mri-*.db'))[:-14]:
        old.unlink()


def backup_loop():
    while True:
        try:
            backup()
        except Exception as e:             # a failed backup must not stop the service, but must show in the log
            print('backup failed:', repr(e), flush=True)
        time.sleep(86400)


DATA.mkdir(parents=True, exist_ok=True)
_c = sqlite3.connect(DATA / 'mri.db')
_c.execute('PRAGMA journal_mode=WAL')
_c.executescript(SCHEMA)
_c.close()
threading.Thread(target=backup_loop, daemon=True).start()
app.mount('/', StaticFiles(directory=WEB, html=True), name='web')
