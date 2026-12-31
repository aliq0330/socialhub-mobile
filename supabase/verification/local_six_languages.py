# Phones in French, Russian, Arabic, Hindi, Vietnamese and Thai: 20270316000000_six_languages.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every other migration applied.
# Not for production. Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 ml && python3 local_six_languages.py ml
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "ml"
PG = ["psql", "-X", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NAME = "20270316000000_six_languages"
passed = failed = 0


def run(sql, user=None, file=None, role=None):
    pre = ""
    if user:
        pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);"
    elif role:
        pre = f"set role {role};"
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    if pre:
        out = out[2:] if user else out[1:]
    return (out[-1] if out else ""), p.stderr.strip()


def js(sql, user=None, role=None):
    v, err = run(sql, user, role=role)
    try:
        return (json.loads(v) if v else None), err
    except json.JSONDecodeError:
        return None, err or v


def check(name, cond, info=""):
    global passed, failed
    passed, failed = passed + bool(cond), failed + (not cond)
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:600])


def apply(f, folder="migrations"):
    return run("", file=ROOT / folder / f)[1]


for f in ("shim.sql", "shim_realtime.sql", "shim_chat.sql", "shim_net.sql"):
    apply(f, "verification")
run("alter table storage.objects add column if not exists created_at timestamptz default now(); alter table auth.users add column if not exists last_sign_in_at timestamptz")
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$; grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    e = apply(m)
    assert "ERROR" not in e, (m, e)
check("applies again without an error", "ERROR" not in apply(NAME + ".sql"))

ana = str(uuid.uuid4())
run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{ana}', 'ana@t.local', '{{\"username\": \"ana_x\", \"display_name\": \"Ana\"}}')")
TOKEN = "ExponentPushToken[ana1]"
phone = lambda lang: run(f"select public.register_push_device('{TOKEN}', 'ios', '{lang}')", ana)[1]
kept = lambda: run("select language from public.push_tokens")[0]
n = 0


def told():
    """The language of the next notification."""
    global n
    n += 1
    run(f"insert into public.notification_events (user_id, type, dedupe_key) values ('{ana}', 'level_up', 'k{n}')")
    c = js("select public.push_claim()", role="service_role")[0]
    return c[0]["phones"][0]["language"] if c else c


for lang in ("tr", "en", "es", "pt", "fr", "ru", "ar", "hi", "id", "vi", "th"):
    check(f"a phone registers in {lang} and is told in it", phone(lang) == "" and kept() == lang and told() == lang, kept())
check("a strange language is still refused", "invalid_input" in phone("xx") and "invalid_input" in phone("in"))
check("a visitor still cannot register", "permission denied" in run(f"select public.register_push_device('{TOKEN}', 'ios', 'es')", role="anon")[1])
check("people still cannot claim", "permission denied" in run("select public.push_claim()", ana)[1])
for lang in ("fr", "ru", "ar", "hi", "vi", "th"):
    run(f"update public.user_settings set language = '{lang}', language_chosen_at = now() where user_id = '{ana}'")
    phone("tr")
    check(f"{lang} chosen in the app wins over the phone's language", told() == lang)
run(f"update public.user_settings set language = 'de' where user_id = '{ana}'")
check("a chosen language the app does not have: the phone's counts", told() == "tr")

phone("ru")
e = apply(NAME + ".down.sql", "rollback")
check("rolls back; a Russian phone is told in English", "ERROR" not in e and kept() == "en" and told() == "en", e)
check("and the old rule holds again", "invalid_input" in phone("ar") and phone("es") == "")
check("and forward again", "ERROR" not in apply(NAME + ".sql") and phone("ar") == "")
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
