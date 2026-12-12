"""Development payment boundary. No network calls or card collection."""
from dataclasses import dataclass
import os
from typing import Protocol
from fastapi import HTTPException
from accounts import origin, secure


@dataclass(frozen=True)
class Order:
    id: str
    workspace: int
    project: str
    amount: int
    currency: str = 'INR'


class PaymentProvider(Protocol):
    def available(self) -> bool: ...
    def checkout(self, order: Order) -> dict: ...
    def verify(self, order: Order, evidence: str) -> str: ...
    def entitled(self, status: str) -> bool: ...


class LocalSimulator:
    def available(self):
        return (not secure and origin in ('http://127.0.0.1:3000','http://localhost:3000')
                and os.getenv('PAYMENT_PROVIDER','simulator') == 'simulator')

    def checkout(self, order):
        if not self.available():
            raise HTTPException(503,'Checkout disabled.')
        return dict(id=order.id,amount=order.amount,currency=order.currency,provider='simulator')

    def verify(self, order, evidence):
        if not self.available():
            raise HTTPException(503,'Simulator disabled.')
        if evidence not in ('success','failed','cancelled'):
            raise HTTPException(400,'Invalid simulation outcome.')
        return 'simulated' if evidence=='success' else evidence

    def entitled(self, status):
        return self.available() and status=='simulated'


provider: PaymentProvider = LocalSimulator()


def has_entitlement(connection, workspace, project):
    row=connection.execute(
        'SELECT status FROM orders WHERE owner=? AND project=? AND paid=1 ORDER BY rowid DESC LIMIT 1',
        (workspace,project)).fetchone()
    return bool(row and provider.entitled(row['status']))

