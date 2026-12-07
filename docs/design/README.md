# Wireframes

Lo-fi wireframes: layout, content and states only. Visual design comes from the design system (FO-020).

| Screen                                       | File                                 | Owner     | Used by                        |
| -------------------------------------------- | ------------------------------------ | --------- | ------------------------------ |
| Work order list (dispatcher, admin)          | [order-list.svg](order-list.svg)     | Alexander | FO-018                         |
| Work order detail                            | [order-detail.svg](order-detail.svg) | Alexander | FO-033, FO-041, FO-042, FO-044 |
| My orders (technician, mobile)               | [my-orders.svg](my-orders.svg)       | Alexander | FO-043                         |
| Landing, customers, machine, portal, members | –                                    | Basse     | FO-006b                        |

![Work order list](order-list.svg)
![Work order detail](order-detail.svg)
![My orders](my-orders.svg)

## Open questions for refinement

- Do work orders need a priority or a planned date? Neither is in the agreed data model, so they are left out.
- Does the customer record have a site address? "My orders" shows one, but it is not in the data model yet.
- Should the list show "assigned to me" as the default filter for dispatchers who also do field work?
