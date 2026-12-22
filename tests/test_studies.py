import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from build import ROOT,build
from ice_studies import STUDIES, EDITION, study


class Studies(unittest.TestCase):
    def test_selection_and_evidence(self):
        build()
        dist=ROOT/'dist'
        raw=json.loads((dist/f'editions/{EDITION}.json').read_text())
        by_id={s['id']:s for s in raw['sites']}
        for slug,(_,ids,first,focus) in STUDIES.items():
            route='records/'+slug+'/'
            text=(dist/route/'index.html').read_text()
            self.assertIn(f'./{route}',(dist/'index.html').read_text())
            self.assertIn(f'rel="canonical" href="https://coolcode.ca/glacierledger/{route}"',text)
            self.assertIn(raw['doi'],text)
            self.assertEqual(text.count('<th scope="row">'),2026-first)
            for y in range(first,2026):
                self.assertIn(f'year={y}&amp;',text)
            self.assertIn(f'from={first}#evidence',text)
            if len(ids)>1:
                self.assertIn(f'compare={ids[1]}',text)
        self.assertIn('3 of 49',study('helm-and-place',by_id)[5])
        self.assertEqual(study('athabasca-glacier',by_id)[7],'2014 and 2020')
        self.assertIn('25 annual balances',study('peyto-glacier',by_id)[5])
        self.assertEqual(study('meighen-and-devon',by_id)[7],'0.627 m w.e.')
        by_id['57']['records'].pop('2014')
        with self.assertRaises(ValueError):
            study('peyto-glacier',by_id)
