import unittest
import pandas as pd
from main import execute,Plan,Metric
from fastapi import HTTPException
class Tests(unittest.TestCase):
 def setUp(self): self.df=pd.DataFrame({'Revenue':[100,200,0],'Cost':[60,100,0],'Region':['A','B','C']})
 def test_profit(self):
  p=Plan(metrics=[Metric(label='Profit',op='difference',column='Revenue',other='Cost')],group='Region')
  self.assertEqual(execute(self.df,p)['metrics'][0]['value'],140)
 def test_margin(self):
  p=Plan(metrics=[Metric(label='Margin',op='margin',column='Revenue',other='Cost')],filter_column='Region',filter_value='C')
  self.assertIsNone(execute(self.df,p)['metrics'][0]['value'])
 def test_filter(self):
  p=Plan(metrics=[Metric(label='Revenue',op='sum',column='Revenue')],filter_column='Region',filter_value='B')
  self.assertEqual(execute(self.df,p)['metrics'][0]['value'],200)
 def test_invalid(self):
  with self.assertRaises(HTTPException): execute(self.df,Plan(metrics=[Metric(label='Bad',op='sum',column='Region')]))
 def test_unknown_op(self):
  with self.assertRaises(HTTPException): execute(self.df,Plan(metrics=[Metric(label='Bad',op='exec',column='Revenue')]))
if __name__=='__main__': unittest.main()
