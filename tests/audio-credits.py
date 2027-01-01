"""Offline checks using a throwaway database, never the production book."""
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'audio'))
from credits import CAP, transact


class Reservations(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / 'test.sqlite'
        self.run_op('start', balance=2*CAP)

    def run_op(self, op, **kwargs):
        return transact(self.path, op, **kwargs)

    def hold(self, ident='key', price=220, balance=2*CAP):
        return self.run_op('reserve', asset=ident, section='interface', purpose='Test key press',
                           requested=4, quote=price, model='eleven_text_to_sound_v2', balance=balance)

    def test_concurrent(self):
        def race(i):
            try:
                self.hold('key-'+str(i))
                return 1
            except ValueError:
                return 0
        with ThreadPoolExecutor(8) as pool:
            self.assertEqual(sum(pool.map(race, range(16))), 1)
        self.assertEqual(self.run_op('status')['reserved'], 220)
        with self.assertRaises(ValueError):
            self.run_op('start', balance=500)

    def test_bounds(self):
        for price, balance in [(0,1), (-1,1), (1.1,2), (2,1), (1,3*CAP), (CAP+1,2*CAP)]:
            with self.assertRaises(ValueError):
                self.hold(price=price,balance=balance)
        self.hold(price=CAP-5)
        self.run_op('settle', asset='key', actual=CAP-6, returned=3, balance=CAP+6)
        with self.assertRaises(ValueError):
            self.hold('key-again', 7, CAP+6)
        self.assertEqual(self.hold('key-again', 6, CAP+6)['available'], 0)

    def test_reconcile(self):
        self.hold(balance=330)
        for cost, balance in [(220,109),(221,109),(-1,331)]:
            with self.assertRaises(ValueError):
                self.run_op('settle', asset='key', actual=cost, returned=4, balance=balance)
        self.assertEqual(self.run_op('status')['reserved'], 220)
        self.run_op('settle',asset='key',actual=216,returned=4,balance=114,reason='receipt 216')
        with self.assertRaises(ValueError):
            self.hold('key', 1, 114)
        with self.assertRaises(ValueError):
            self.run_op('choose', asset='key', keep=[5], reason='bad index')
        data = self.run_op('choose',asset='key',keep=[2,3],reason='soft tails')
        self.assertEqual(data['generations'][0]['decision'], 'receipt 216\nsoft tails')
        self.assertEqual(data['available'], 114)
        self.assertEqual(data['generations'][0]['rejected'],'[1, 4]')

    def test_interrupted(self):
        self.hold()
        with self.assertRaises(ValueError):
            self.run_op('settle',asset='key',actual=0,returned=0,balance=2*CAP)
        hold = self.run_op('settle',asset='key',actual=0,returned=0,balance=2*CAP,reason='Confirmed uncharged')
        self.assertEqual(hold['spent'], 0)
        self.assertEqual(hold['reserved'], 0)


if __name__ == '__main__':
    unittest.main()
