"""Single-writer ElevenLabs reservations. Offline, no credentials or network calls.

The working directory's sibling .cache is shared by the release and development
trees. A stalled generation intentionally holds the entire lane until reconciled.
Only the lead executes production calls and checks the provider receipt/balance.
"""
import argparse
import json
from pathlib import Path
import re
import sqlite3
from datetime import datetime, timezone
from contextlib import closing

CAP = 1_000_000
ROOT = Path(__file__).resolve().parents[2] / '.cache' / 'witlands-audio'
BOOK = ROOT / '2027-01-01.sqlite'
MODELS = {'eleven_text_to_sound_v2', 'eleven_music_v2', 'eleven_music_v2_5'}
SECTIONS = {'interface', 'foley', 'environment', 'companions', 'rewards',
            'cinematic', 'cosmetics', 'music', 'refinement'}


def require(ok, why):
    if not ok:
        raise ValueError(why)


def now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def count(n):
    return type(n) is int and n >= 0


def transact(path, op, **values):
    """At most one pending operation across processes. No auto-retries or reset."""
    if op == 'start':
        path.parent.mkdir(exist_ok=True, parents=True)
    else:
        require(path.is_file(), 'Ledger absent. Do not create a second ledger.')
    with closing(sqlite3.connect(path, timeout=10)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute('BEGIN IMMEDIATE')
        if op == 'start':
            balance = values['balance']
            require(count(balance), 'Expected the observed whole-credit balance')
            db.execute('CREATE TABLE IF NOT EXISTS account (id INTEGER PRIMARY KEY CHECK (id=1), started TEXT, initial INTEGER, balance INTEGER)')
            require(not db.execute('SELECT 1 FROM account').fetchone(), 'Already started')
            db.execute('INSERT INTO account VALUES (1, ?, ?, ?)', (now(), balance, balance))
            db.execute('''CREATE TABLE take (
                asset TEXT PRIMARY KEY, booked TEXT, section TEXT, model TEXT, purpose TEXT,
                requested INTEGER, quote INTEGER, reserved INTEGER, before INTEGER,
                actual INTEGER, after INTEGER, returned INTEGER, settled TEXT,
                selected TEXT, rejected TEXT, decision TEXT, reviewed TEXT
            )''')
        head = dict(db.execute('SELECT * FROM account').fetchone())
        spent, held = db.execute('SELECT coalesce(sum(actual),0), coalesce(sum(reserved),0) FROM take').fetchone()
        if op == 'reserve':
            asset, section, model, purpose = (values[k] for k in ('asset', 'section', 'model', 'purpose'))
            quote, n, balance = (values[k] for k in ('quote', 'requested', 'balance'))
            require(not held, 'Previous request must be reconciled, including any interruption')
            require(bool(re.fullmatch(r'[a-z][a-z0-9-]{2,55}', asset)), 'Use a unique public asset name')
            require(model in MODELS and section in SECTIONS, 'Unsupported model or section')
            require(5 <= len(purpose.strip()) <= 240 and '\n' not in purpose, 'Describe production purpose')
            require(count(quote) and quote > 0 and count(n) and n > 0, 'Positive quote and candidate count required')
            require(count(balance) and balance <= head['balance'], 'Verify the workspace and available credits')
            require(quote <= min(CAP-spent, balance), 'Authorization or workspace balance exceeded')
            require(not db.execute('SELECT 1 FROM take WHERE asset=?', (asset,)).fetchone(), 'Never resubmit a reservation')
            db.execute('''INSERT INTO take (asset,booked,section,model,purpose,requested,quote,reserved,before)
                          VALUES (?,?,?,?,?,?,?,?,?)''', (asset, now(), section, model, purpose, n, quote, quote, balance))
            db.execute('UPDATE account SET balance=?', (balance,))
        elif op == 'settle':
            asset, cost, balance, n = (values[k] for k in ('asset','actual','balance','returned'))
            item = db.execute('SELECT * FROM take WHERE asset=? AND reserved>0', (asset,)).fetchone()
            require(item and count(cost) and count(n) and count(balance), 'Open reservation and observed totals required')
            require(balance + cost == item['before'], 'Unexplained balance change. Hold the reservation.')
            require(cost <= item['reserved'] and n <= item['requested'], 'Quote mismatch. Stop and audit.')
            require(n or (values.get('reason') or '').strip(), 'No outputs. Document the provider outcome.')
            db.execute('''UPDATE take SET reserved=0,actual=?,after=?,returned=?,settled=?,decision=? WHERE asset=?''',
                       (cost, balance, n, now(), values.get('reason'), asset))
            db.execute('UPDATE account SET balance=?', (balance,))
        elif op == 'choose':
            asset, keep, reason = (values[k] for k in ('asset','keep','reason'))
            item = db.execute('SELECT * FROM take WHERE asset=? AND returned>0 AND reviewed IS NULL', (asset,)).fetchone()
            require(item and reason.strip(), 'Record one review on a settled generation')
            pool = set(range(1, item['returned']+1))
            require(all(count(i) for i in keep) and len(set(keep)) == len(keep) and set(keep) <= pool, 'Invalid take')
            db.execute("UPDATE take SET selected=?,rejected=?,decision=coalesce(decision||char(10),'')||?,reviewed=? WHERE asset=?",
                       (json.dumps(sorted(keep)),json.dumps(sorted(pool-set(keep))),reason,now(),asset))
        else:
            require(op in ('start','status'), 'Unknown operation')
        head = dict(db.execute('SELECT * FROM account').fetchone())
        rows = [dict(r) for r in db.execute('SELECT * FROM take ORDER BY rowid')]
        spent = sum(row['actual'] or 0 for row in rows)
        held = sum(row['reserved'] for row in rows)
        return dict(started=head['started'], starting_balance=head['initial'], actual_balance=head['balance'],
                    cap=CAP, spent=spent, reserved=held, authorization_remaining=CAP-spent-held,
                    available=min(head['balance'], CAP-spent)-held, generations=rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='op',required=True)
    commands.add_parser('start').add_argument('balance',type=int)
    commands.add_parser('status')
    plan = commands.add_parser('reserve')
    for key in ('asset','section','model','purpose'):
        plan.add_argument(key)
    for key in ('requested','quote','balance'):
        plan.add_argument(key,type=int)
    close = commands.add_parser('settle')
    close.add_argument('asset')
    for key in ('actual','balance','returned'):
        close.add_argument(key,type=int)
    close.add_argument('--reason')
    choose = commands.add_parser('choose')
    choose.add_argument('asset')
    choose.add_argument('reason')
    choose.add_argument('keep',nargs='*',type=int)
    try:
        print(json.dumps(transact(BOOK, **vars(parser.parse_args())), indent=2))
    except (ValueError, sqlite3.Error) as e:
        parser.error(str(e))


if __name__ == '__main__':
    main()
