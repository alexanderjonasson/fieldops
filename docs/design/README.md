# Wireframes

Lo-fi wireframes: layout, content and states only. Visual design comes from the design system (FO-020).

| Screen                              | File                                     | Owner     | Used by                        |
| ----------------------------------- | ---------------------------------------- | --------- | ------------------------------ |
| Work order list (dispatcher, admin) | [order-list.svg](order-list.svg)         | Alexander | FO-018                         |
| Work order detail                   | [order-detail.svg](order-detail.svg)     | Alexander | FO-033, FO-041, FO-042, FO-044 |
| My orders (technician, mobile)      | [my-orders.svg](my-orders.svg)           | Alexander | FO-043                         |
| Landing and demo role picker        | [landing.svg](landing.svg)               | Basse     | FO-050, FO-051, FO-052         |
| Customers list and edit panel       | [customers.svg](customers.svg)           | Basse     | FO-016, FO-038                 |
| Machine detail with service history | [machine-detail.svg](machine-detail.svg) | Basse     | FO-035, FO-038                 |
| Customer portal and service request | [portal.svg](portal.svg)                 | Basse     | FO-046, FO-047                 |
| Members and invitations             | [members.svg](members.svg)               | Basse     | FO-036, FO-057                 |

![Work order list](order-list.svg)
![Work order detail](order-detail.svg)
![My orders](my-orders.svg)
![Landing](landing.svg)
![Customers](customers.svg)
![Machine detail](machine-detail.svg)
![Customer portal](portal.svg)
![Members](members.svg)

## Open questions for refinement

- The data model has `priority` and `scheduledFor` on work orders and `address` on customers, but the wireframes do not show priority or planned date yet. Add them to the list and detail before FO-018 and FO-033.
- Should the list show "assigned to me" as the default filter for dispatchers who also do field work?
- Machine fields in the machine detail (model, serial number, location, installed date, notes) are a proposal. Decide them in the machine contract (FO-030).
- The portal shows customer-friendly status names (NEW → Received, ASSIGNED → Scheduled). Decide the exact mapping, and whether customers see INVOICED and CANCELLED, in FO-040.
- Invitations are shared as a copied link in v1 (no email). Is that enough for the demo, or do we want email later (stretch)?
