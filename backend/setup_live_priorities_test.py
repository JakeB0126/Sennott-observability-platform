"""Create an empty, explicitly disposable local database without touching trial rows."""
import os
from pathlib import Path
import psycopg
from psycopg import sql

ROOT=Path(__file__).resolve().parents[1]
name=os.environ['POSTGRES_DB']
if not name.startswith('sennott_step2_test'):
    raise SystemExit('Expected isolated sennott_step2_test* database')
kwargs=dict(host=os.environ['POSTGRES_HOST'],port=os.environ['POSTGRES_PORT'],user=os.environ['POSTGRES_USER'],password=os.getenv('POSTGRES_PASSWORD',''))
with psycopg.connect(dbname='postgres',autocommit=True,**kwargs) as c:
    if not c.execute('SELECT 1 FROM pg_database WHERE datname=%s',(name,)).fetchone():
        c.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier(name)))
with psycopg.connect(dbname=name,**kwargs) as c:
    if not c.execute("SELECT to_regnamespace('platform_db')").fetchone()[0]:
        c.execute((ROOT/'database/schema.sql').read_text())
    c.execute((ROOT/'database/migrations/005_live_priorities.sql').read_text())
print('Isolated PostgreSQL database ready:',name)
