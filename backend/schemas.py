from pydantic import BaseModel, Field
from typing import Literal

class Metric(BaseModel, extra='forbid'):
    label:str=Field(max_length=100)
    op:str=Field(max_length=24)
    column:str=Field(default='',max_length=300)
    other:str=Field(default='',max_length=300)

class Plan(BaseModel, extra='forbid'):
    title:str=Field(default='Business overview',max_length=100)
    date:str=Field(default='',max_length=300)
    start:str=Field(default='',max_length=10)
    end:str=Field(default='',max_length=10)
    period:Literal['','D','M','Y']=''
    analysis:Literal['','rank','running','growth','yoy']=''
    metrics:list[Metric]=Field(max_length=8)
    group:str=Field(default='',max_length=300)
    filter_column:str=Field(default='',max_length=300)
    filter_value:str=Field(default='',max_length=2000)

