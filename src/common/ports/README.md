# Ports

Contracts between feature modules that would otherwise import each other, or that are used
before the module that fulfils them exists. Each file holds a DI token and an interface.

The module that does the work provides the token (`{ provide: TOKEN, useExisting: ItsService }`),
exports it and is `@Global()`, so the modules that use the port never import it (no module cycle).
The module that needs it injects it with `@Optional() @Inject(TOKEN)` and copes when nothing
provides it yet.

| Port                      | Used by | Provided by   |
| ------------------------- | ------- | ------------- |
| `live-plan.port.ts`       | pricing | subscriptions |
| `payment-gateway.port.ts` | orders  | payments      |
| `credit-account.port.ts`  | orders  | credit        |
| `notifier.port.ts`        | orders  | notifications |
| `rider-directory.port.ts` | orders  | riders        |

## Ports inside a module

A port used by one module only (usually in front of an outside vendor) stays in that module,
in a folder named after what it does, with the role in the file name:

```
places/
  geocoding/
    geocoding.port.ts      ← the interface (abstract class)
    maptiler.adapter.ts    ← one implementation per vendor
    static.adapter.ts
  distance/
    distance.port.ts
    straight-line.adapter.ts
payments/
  paystack/
    paystack.port.ts       ← PaystackClient
    paystack.adapter.ts    ← the real API (PAYSTACK_SECRET_KEY set)
    fake.adapter.ts        ← development and tests
    paystack.mapping.ts    ← Paystack JSON → our types
```
